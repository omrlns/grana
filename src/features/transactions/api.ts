import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountsKey } from '@/features/accounts/api'
import type { ISODate } from '@/domain/calendar'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Transaction = Tables<'transactions'>
export type TransactionInput = Omit<TablesInsert<'transactions'>, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export const transactionsKey = ['transactions'] as const

export const transactionTypeLabels: Record<Transaction['type'], string> = {
  expense: 'Despesa',
  income: 'Receita',
  transfer: 'Transferência',
}

export const paymentMethodLabels: Record<NonNullable<Transaction['payment_method']>, string> = {
  pix: 'Pix',
  debit: 'Débito',
  cash: 'Dinheiro',
}

/** Transactions with date in [start, end], newest first. */
export function useTransactions(range: { start: ISODate; end: ISODate }) {
  return useQuery({
    queryKey: [...transactionsKey, range.start, range.end],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('transactions')
          .select('*')
          .gte('date', range.start)
          .lte('date', range.end)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ),
  })
}

function useInvalidateLedger() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: transactionsKey }),
      queryClient.invalidateQueries({ queryKey: accountsKey }),
    ])
}

export function useSaveTransaction() {
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: TransactionInput }) => {
      if (id) return unwrap(await supabase.from('transactions').update(values).eq('id', id).select().single())
      return unwrap(await supabase.from('transactions').insert(values).select().single())
    },
    onSuccess: invalidate,
  })
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('transactions').delete().eq('id', id)),
    onSuccess: invalidate,
  })
}
