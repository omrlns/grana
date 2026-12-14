import { useCallback } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { accountsKey } from '@/features/accounts/api'
import { invoicesKey } from '@/features/invoices/api'
import type { ISODate } from '@/domain/calendar'
import type { Json, Tables, TablesInsert } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Transaction = Tables<'transactions'>
export type TransactionInput = Omit<TablesInsert<'transactions'>, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export const transactionsKey = ['transactions'] as const

/** A saved transaction as input again (the generated competence_date can't be written). */
export function asInput({ competence_date: _competence, ...tx }: Transaction): TransactionInput {
  return tx
}

export const transactionTypeLabels: Record<Transaction['type'], string> = {
  expense: 'Despesa',
  income: 'Receita',
  transfer: 'Transferência',
}

export const paymentMethodLabels: Record<NonNullable<Transaction['payment_method']>, string> = {
  pix: 'Pix',
  debit: 'Débito',
  cash: 'Dinheiro',
  credit: 'Crédito',
  shared: 'MÔNEY',
}

/** Transactions with date in [start, end], newest first. */
/** Transactions that count in the range: card purchases by their invoice month (competence_date, rule 2). */
export function useTransactions(range: { start: ISODate; end: ISODate }) {
  return useQuery({
    queryKey: [...transactionsKey, range.start, range.end],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('transactions')
          .select('*')
          .gte('competence_date', range.start)
          .lte('competence_date', range.end)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ),
  })
}

/** All installments of a credit purchase, in order. */
export function usePurchaseGroup(purchaseId: string | null | undefined) {
  return useQuery({
    queryKey: [...transactionsKey, 'purchase', purchaseId],
    enabled: !!purchaseId,
    queryFn: async () =>
      unwrap(
        await supabase.from('transactions').select('*').eq('purchase_id', purchaseId!).order('installment_number'),
      ),
  })
}

/** Refreshes everything derived from transactions: lists, balances, invoices, budgets. */
export function useInvalidateLedger() {
  const queryClient = useQueryClient()
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: transactionsKey }),
        queryClient.invalidateQueries({ queryKey: accountsKey }),
        queryClient.invalidateQueries({ queryKey: invoicesKey }),
      ]),
    [queryClient],
  )
}

/**
 * Saves the rows produced by the form. Credit purchases (one row per installment) and edits that
 * switch to or from credit go through `replace_transactions`, which swaps old and new rows atomically.
 */
export function useSaveTransaction() {
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async ({ original, rows }: { original?: Transaction; rows: TransactionInput[] }) => {
      const grouped = !!original?.purchase_id || rows.length !== 1 || rows.some((r) => r.purchase_id)
      if (grouped) {
        return unwrap(
          await supabase.rpc('replace_transactions', {
            p_rows: rows as unknown as Json,
            p_delete_purchase_id: original?.purchase_id ?? undefined,
            p_delete_id: original && !original.purchase_id ? original.id : undefined,
          }),
        )
      }
      if (original) return [unwrap(await supabase.from('transactions').update(rows[0]).eq('id', original.id).select().single())]
      return [unwrap(await supabase.from('transactions').insert(rows[0]).select().single())]
    },
    onSuccess: invalidate,
  })
}

/** Deletes a transaction; for a credit purchase, all of its installments. */
export function useDeleteTransaction() {
  const invalidate = useInvalidateLedger()
  return useMutation({
    mutationFn: async (tx: Transaction) => {
      const query = supabase.from('transactions').delete()
      return unwrap(await (tx.purchase_id ? query.eq('purchase_id', tx.purchase_id) : query.eq('id', tx.id)))
    },
    onSuccess: invalidate,
  })
}
