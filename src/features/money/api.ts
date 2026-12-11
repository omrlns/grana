import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SharedEntry, SharedKind, SharedShare } from '@/domain/shared-expenses'
import { accountsKey } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/auth-context'
import { categoriesKey } from '@/features/categories/api'
import { recurringKey } from '@/features/recurring/api'
import { useInvalidateLedger } from '@/features/transactions/api'
import type { Json, Tables } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type SpaceMember = Tables<'space_members'>
export type SpaceInvite = Tables<'space_invites'>

export const moneyKey = ['money'] as const

export type SpaceState = {
  me: SpaceMember | null
  partner: SpaceMember | null
  /** Pending invite sent from my space. */
  sentInvite: SpaceInvite | null
  /** Pending invites addressed to my e-mail (when I'm not in a space yet). */
  receivedInvites: SpaceInvite[]
}

/** My MÔNEY space: my membership, my partner's, and pending invites. */
export function useSpace() {
  const { user } = useAuth()
  return useQuery({
    queryKey: [...moneyKey, 'space', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<SpaceState> => {
      const [members, invites] = await Promise.all([
        supabase.from('space_members').select('*'),
        supabase.from('space_invites').select('*').is('accepted_at', null).order('created_at', { ascending: false }),
      ])
      const all = unwrap(members)
      const me = all.find((m) => m.user_id === user!.id) ?? null
      const partner = (me && all.find((m) => m.user_id !== user!.id)) ?? null
      const pending = unwrap(invites)
      return {
        me,
        partner,
        sentInvite: (me && pending.find((i) => i.space_id === me.space_id)) ?? null,
        receivedInvites: me ? [] : pending.filter((i) => i.email === user!.email?.toLowerCase()),
      }
    },
  })
}

function useInvalidateSpace() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: moneyKey }),
      // Joining creates the MÔNEY account.
      queryClient.invalidateQueries({ queryKey: accountsKey }),
    ])
}

export function useCreateSpace() {
  const invalidate = useInvalidateSpace()
  return useMutation({
    mutationFn: async (v: { displayName: string; defaultAccountId: string }) =>
      unwrap(await supabase.rpc('create_space', { p_display_name: v.displayName, p_default_account_id: v.defaultAccountId })),
    onSuccess: invalidate,
  })
}

export function useInvite() {
  const invalidate = useInvalidateSpace()
  return useMutation({
    mutationFn: async (email: string) => unwrap(await supabase.rpc('invite_to_space', { p_email: email })),
    onSuccess: invalidate,
  })
}

export function useCancelInvite() {
  const invalidate = useInvalidateSpace()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('space_invites').delete().eq('id', id)),
    onSuccess: invalidate,
  })
}

export function useAcceptInvite() {
  const invalidate = useInvalidateSpace()
  return useMutation({
    mutationFn: async (v: { inviteId: string; displayName: string; defaultAccountId: string }) =>
      unwrap(
        await supabase.rpc('accept_space_invite', {
          p_invite_id: v.inviteId,
          p_display_name: v.displayName,
          p_default_account_id: v.defaultAccountId,
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useUpdateMember() {
  const invalidate = useInvalidateSpace()
  return useMutation({
    mutationFn: async (v: { userId: string; displayName?: string; defaultAccountId?: string }) =>
      unwrap(
        await supabase
          .from('space_members')
          .update({ display_name: v.displayName, default_account_id: v.defaultAccountId })
          .eq('user_id', v.userId)
          .select()
          .single(),
      ),
    onSuccess: invalidate,
  })
}

export type SharedExpense = SharedEntry & {
  description: string
  categoryName: string | null
  createdBy: string
  recurringId: string | null
  /** Each member's own category for their share. */
  categoryByUser: Record<string, string | null>
}

/** All entries of the space (with shares), oldest first. */
export function useSharedExpenses(spaceId: string | undefined) {
  return useQuery({
    queryKey: [...moneyKey, 'entries', spaceId],
    enabled: !!spaceId,
    queryFn: async (): Promise<SharedExpense[]> => {
      const [entries, shares] = await Promise.all([
        supabase.from('shared_expenses').select('*').eq('space_id', spaceId!).order('date').order('created_at'),
        supabase.from('shared_expense_shares').select('*').eq('space_id', spaceId!),
      ])
      const byEntry = new Map<string, Tables<'shared_expense_shares'>[]>()
      for (const s of unwrap(shares)) byEntry.set(s.shared_expense_id, [...(byEntry.get(s.shared_expense_id) ?? []), s])
      return unwrap(entries).map((e) => {
        const own = byEntry.get(e.id) ?? []
        return {
          id: e.id,
          kind: e.kind,
          date: e.date,
          createdAt: e.created_at,
          total: e.total,
          paidBy: e.paid_by,
          shares: Object.fromEntries(own.map((s) => [s.user_id, s.amount])),
          categoryByUser: Object.fromEntries(own.map((s) => [s.user_id, s.category_id])),
          description: e.description,
          categoryName: e.category_name,
          createdBy: e.created_by,
          recurringId: e.recurring_id,
        }
      })
    },
  })
}

export type SaveSharedInput = {
  id?: string
  kind: SharedKind
  date: string
  description: string
  total: number
  paidBy: string
  shares?: SharedShare[]
  categoryId?: string
  /** My paying (or receiving) account; omit to keep the current one / use my default. */
  myAccountId?: string
  myInvoiceMonth?: string
  recurringId?: string
  recurringPeriod?: string
}

export async function saveSharedExpense(v: SaveSharedInput): Promise<string> {
  return unwrap(
    await supabase.rpc('save_shared_expense', {
      p_kind: v.kind,
      p_date: v.date,
      p_description: v.description,
      p_total: v.total,
      p_paid_by: v.paidBy,
      p_shares: v.shares?.map((s) => ({ user_id: s.userId, amount: s.amount })) as unknown as Json,
      p_category_id: v.categoryId,
      p_id: v.id,
      p_my_account_id: v.myAccountId,
      p_my_invoice_month: v.myInvoiceMonth,
      p_recurring_id: v.recurringId,
      p_recurring_period: v.recurringPeriod,
    }),
  )
}

/** Refreshes MÔNEY plus everything it writes: both ledgers, categories (created by name), recurring. */
export function useInvalidateMoney() {
  const queryClient = useQueryClient()
  const invalidateLedger = useInvalidateLedger()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: moneyKey }),
      queryClient.invalidateQueries({ queryKey: categoriesKey }),
      queryClient.invalidateQueries({ queryKey: recurringKey }),
      invalidateLedger(),
    ])
}

export function useSaveSharedExpense() {
  const invalidate = useInvalidateMoney()
  return useMutation({ mutationFn: saveSharedExpense, onSuccess: invalidate })
}

export function useDeleteSharedExpense() {
  const invalidate = useInvalidateMoney()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('delete_shared_expense', { p_id: id })),
    onSuccess: invalidate,
  })
}
