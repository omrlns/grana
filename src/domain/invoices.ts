import { addMonths, type ISODate, type YearMonth } from './calendar'
import { closingDate, dueDate, invoiceMonthOf, invoicePeriod, type CardCycle } from './card-cycle'
import type { Cents } from './money'

export type InvoiceStatus = 'future' | 'open' | 'closed' | 'overdue' | 'paid'

export const invoiceStatusLabels: Record<InvoiceStatus, string> = {
  future: 'Futura',
  open: 'Aberta',
  closed: 'Fechada',
  overdue: 'Vencida',
  paid: 'Paga',
}

/**
 * - future: the purchase period hasn't started (only installments so far)
 * - open: still taking purchases (today ≤ closing date)
 * - closed: closed, waiting for payment; overdue: past the due date and not fully paid
 * - paid: payments cover the total (a closed invoice with nothing to pay is also "paid")
 */
export function invoiceStatus({
  periodStart,
  closingDate,
  dueDate,
  total,
  paid,
  today,
}: {
  periodStart: ISODate
  closingDate: ISODate
  dueDate: ISODate
  total: Cents
  paid: Cents
  today: ISODate
}): InvoiceStatus {
  if (total > 0 && paid >= total) return 'paid'
  if (today < periodStart) return 'future'
  if (today <= closingDate) return 'open'
  if (total <= paid) return 'paid'
  if (today > dueDate) return 'overdue'
  return 'closed'
}

/**
 * The invoice you would pay today: the first one, from the previous invoice on, whose due date
 * hasn't passed. Right after closing it is the invoice that just closed; after its due date, the
 * one currently open.
 */
export function invoiceToPay(cycles: CardCycle[], today: ISODate): YearMonth {
  let month = addMonths(invoiceMonthOf(today, cycles), -1)
  while (dueDate(cycles, month) < today) month = addMonths(month, 1)
  return month
}

export type InvoiceSummary = {
  month: YearMonth
  periodStart: ISODate
  closingDate: ISODate
  dueDate: ISODate
  total: Cents
  paid: Cents
  remaining: Cents
  status: InvoiceStatus
}

export function summarizeInvoice(
  cycles: CardCycle[],
  month: YearMonth,
  totals: { total: Cents; paid: Cents },
  today: ISODate,
): InvoiceSummary {
  const period = invoicePeriod(cycles, month)
  const dates = { periodStart: period.start, closingDate: closingDate(cycles, month), dueDate: dueDate(cycles, month) }
  return {
    month,
    ...dates,
    ...totals,
    remaining: remainingToPay(totals.total, totals.paid),
    status: invoiceStatus({ ...dates, ...totals, today }),
  }
}

export function remainingToPay(total: Cents, paid: Cents): Cents {
  return Math.max(total - paid, 0)
}

/**
 * Available credit (rule 9): limit − unpaid purchases, future installments included.
 * The card's balance is already −(purchases) + payments, so available = limit + balance.
 */
export function availableCredit(creditLimit: Cents, cardBalance: Cents): Cents {
  return creditLimit + cardBalance
}
