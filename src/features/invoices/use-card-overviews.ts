import { useMemo } from 'react'
import { todayInSaoPaulo } from '@/domain/calendar'
import { invoiceMonthOf, yearMonthToDate, type CardCycle } from '@/domain/card-cycle'
import { availableCredit, invoiceToPay, summarizeInvoice, type InvoiceSummary } from '@/domain/invoices'
import { useAccounts, useCardCycles, type AccountWithBalance } from '@/features/accounts/api'
import { useInvoiceTotals, type InvoiceTotal } from './api'

export type CardOverview = {
  card: AccountWithBalance
  cycles: CardCycle[]
  /** Credit used: purchases not paid yet, future installments included. */
  used: number
  available: number | null
  /** The invoice to pay now (just closed, or the open one). */
  toPay: InvoiceSummary
  /** The invoice currently taking purchases. */
  open: InvoiceSummary
}

export function totalsFor(totals: InvoiceTotal[] | undefined, cardId: string, invoiceMonth: string) {
  const t = totals?.find((x) => x.cardId === cardId && x.invoiceMonth === invoiceMonth)
  return { total: t?.total ?? 0, paid: t?.paid ?? 0 }
}

/** Active credit cards with limit usage and their current invoices. */
export function useCardOverviews(): { data: CardOverview[]; isLoading: boolean } {
  const accounts = useAccounts()
  const cycles = useCardCycles()
  const totals = useInvoiceTotals()

  const data = useMemo(() => {
    const today = todayInSaoPaulo()
    return (accounts.data ?? [])
      .filter((a) => a.type === 'credit_card' && !a.archived_at)
      .flatMap((card) => {
        const cardCycles = cycles.data?.get(card.id)
        if (!cardCycles?.length) return []
        const summary = (month: ReturnType<typeof invoiceMonthOf>) =>
          summarizeInvoice(cardCycles, month, totalsFor(totals.data, card.id, yearMonthToDate(month)), today)
        return [
          {
            card,
            cycles: cardCycles,
            used: Math.max(-card.balance, 0),
            available: card.credit_limit != null ? availableCredit(card.credit_limit, card.balance) : null,
            toPay: summary(invoiceToPay(cardCycles, today)),
            open: summary(invoiceMonthOf(today, cardCycles)),
          },
        ]
      })
  }, [accounts.data, cycles.data, totals.data])

  return { data, isLoading: accounts.isLoading || cycles.isLoading || totals.isLoading }
}
