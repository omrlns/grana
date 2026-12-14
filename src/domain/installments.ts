import { addMonths, addMonthsToDate, type ISODate, type YearMonth } from './calendar'
import type { Cents } from './money'

export const MAX_INSTALLMENTS = 48

/** Splits a total into N installments in cents; the rounding remainder goes to the first (rule 4). */
export function splitInstallments(total: Cents, count: number): Cents[] {
  if (!Number.isInteger(total) || total <= 0) throw new Error(`Invalid total: ${total}`)
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) throw new Error(`Invalid count: ${count}`)
  const base = Math.floor(total / count)
  const amounts = Array<Cents>(count).fill(base)
  amounts[0] += total - base * count
  return amounts
}

export type Installment = {
  number: number
  amount: Cents
  /** Installment date: purchase date + (k−1) months. It counts in its invoice month (rule 2, see competenceDate). */
  date: ISODate
  invoiceMonth: YearMonth
}

/**
 * Installments of a credit purchase, one per consecutive invoice starting at the purchase's invoice.
 * `firstNumber` > 1 is for purchases that started before using GRANA (installments already paid are skipped).
 */
export function buildInstallments({
  purchaseDate,
  total,
  count,
  invoiceMonth,
  firstNumber = 1,
}: {
  purchaseDate: ISODate
  total: Cents
  count: number
  invoiceMonth: YearMonth
  firstNumber?: number
}): Installment[] {
  if (!Number.isInteger(firstNumber) || firstNumber < 1 || firstNumber > count) {
    throw new Error(`Invalid first installment: ${firstNumber}`)
  }
  return splitInstallments(total, count)
    .map((amount, i) => ({
      number: i + 1,
      amount,
      date: addMonthsToDate(purchaseDate, i),
      invoiceMonth: addMonths(invoiceMonth, i),
    }))
    .filter((inst) => inst.number >= firstNumber)
}
