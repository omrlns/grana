import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Account = Tables<'accounts'>
export type AccountWithBalance = Account & { balance: number }

export const accountsKey = ['accounts'] as const

export const accountTypeLabels: Record<Account['type'], string> = {
  checking: 'Conta corrente',
  wallet: 'Carteira (dinheiro)',
}

/** All accounts (archived included) with their current balance, ordered by name. */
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
