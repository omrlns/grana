import { useQuery } from '@tanstack/react-query'
import { yearMonthToDate } from '@/domain/card-cycle'
import type { YearMonth } from '@/domain/calendar'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export const invoicesKey = ['invoices'] as const

export type InvoiceTotal = { cardId: string; invoiceMonth: string; total: number; paid: number }

/** Purchases and payments per card and invoice month (all cards). */
export function useInvoiceTotals() {
  return useQuery({
    queryKey: [...invoicesKey, 'totals'],
    queryFn: async (): Promise<InvoiceTotal[]> =>
      unwrap(await supabase.from('invoice_totals').select('card_id, invoice_month, total, paid')).map((r) => ({
        cardId: r.card_id!,
        invoiceMonth: r.invoice_month!,
        total: r.total ?? 0,
        paid: r.paid ?? 0,
      })),
  })
}

/** Purchases on the invoice and payments made to it. */
export function useInvoiceTransactions(cardId: string | undefined, month: YearMonth) {
  const invoiceMonth = yearMonthToDate(month)
  return useQuery({
    queryKey: [...invoicesKey, 'transactions', cardId, invoiceMonth],
    enabled: !!cardId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('transactions')
          .select('*')
          .eq('invoice_month', invoiceMonth)
          .or(`account_id.eq.${cardId},to_account_id.eq.${cardId}`)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ),
  })
}
