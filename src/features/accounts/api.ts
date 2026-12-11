import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CardCycle } from '@/domain/card-cycle'
import { dateToYearMonth } from '@/domain/card-cycle'
import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Account = Tables<'accounts'>
export type AccountWithBalance = Account & { balance: number }

export const accountsKey = ['accounts'] as const
export const cardCyclesKey = ['card-cycles'] as const

export const accountTypeLabels: Record<Account['type'], string> = {
  checking: 'Conta corrente',
  wallet: 'Carteira (dinheiro)',
  credit_card: 'Cartão de crédito',
  shared: 'MÔNEY',
}

export const isCard = (a: Pick<Account, 'type'>) => a.type === 'credit_card'
/** The MÔNEY account: moved only by shared expenses, never picked in forms. */
export const isShared = (a: Pick<Account, 'type'>) => a.type === 'shared'

/** All accounts and cards (archived included) with their current balance, ordered by name. */
export function useAccounts() {
  return useQuery({
    queryKey: accountsKey,
    queryFn: async (): Promise<AccountWithBalance[]> => {
      const [accounts, balances] = await Promise.all([
        supabase.from('accounts').select('*').order('name'),
        supabase.from('account_balances').select('account_id, balance'),
      ])
      const balanceById = new Map(unwrap(balances).map((b) => [b.account_id, b.balance]))
      return unwrap(accounts).map((a) => ({ ...a, balance: balanceById.get(a.id) ?? a.initial_balance }))
    },
  })
}

export function useActiveAccounts() {
  const query = useAccounts()
  return { ...query, data: query.data?.filter((a) => !a.archived_at) }
}

/** Closing/due day history per card, in the domain format. */
export function useCardCycles() {
  return useQuery({
    queryKey: cardCyclesKey,
    queryFn: async (): Promise<Map<string, CardCycle[]>> => {
      const rows = unwrap(await supabase.from('card_cycles').select('card_id, closing_day, due_day, starts_at'))
      const byCard = new Map<string, CardCycle[]>()
      for (const r of rows) {
        const cycle = { closingDay: r.closing_day, dueDay: r.due_day, startsAt: dateToYearMonth(r.starts_at) }
        byCard.set(r.card_id, [...(byCard.get(r.card_id) ?? []), cycle])
      }
      return byCard
    },
  })
}

export function useSaveAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'accounts'> | (TablesUpdate<'accounts'> & { id: string })) => {
      if (id) return unwrap(await supabase.from('accounts').update(values).eq('id', id).select().single())
      return unwrap(await supabase.from('accounts').insert(values as TablesInsert<'accounts'>).select().single())
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountsKey }),
  })
}

export type SaveCardInput = {
  id?: string
  name: string
  color: string
  creditLimit: number | null
  defaultPaymentAccountId: string | null
  /** Only when creating the card or changing its days. */
  cycle?: { closingDay: number; dueDay: number; startsAt: string }
}

export function useSaveCard() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: SaveCardInput) =>
      unwrap(
        await supabase.rpc('save_card', {
          p_id: input.id,
          p_name: input.name,
          p_color: input.color,
          p_credit_limit: input.creditLimit ?? undefined,
          p_default_payment_account_id: input.defaultPaymentAccountId ?? undefined,
          p_closing_day: input.cycle?.closingDay,
          p_due_day: input.cycle?.dueDay,
          p_cycle_starts_at: input.cycle?.startsAt,
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: accountsKey }),
        queryClient.invalidateQueries({ queryKey: cardCyclesKey }),
      ]),
  })
}

export function useSetAccountArchived() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) =>
      unwrap(
        await supabase
          .from('accounts')
          .update({ archived_at: archived ? new Date().toISOString() : null })
          .eq('id', id)
          .select()
          .single(),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountsKey }),
  })
}
