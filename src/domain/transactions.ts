import type { ISODate } from './calendar'
import type { Cents } from './money'

export type TransactionType = 'income' | 'expense' | 'transfer'
export type PaymentMethod = 'cash' | 'debit' | 'pix' | 'credit' | 'shared'
/** 'shared' is the member's MÔNEY account, moved only by shared expenses. */
export type AccountType = 'checking' | 'wallet' | 'credit_card' | 'shared'

export type LedgerEntry = {
  type: TransactionType
  amount: Cents
  account_id: string
  to_account_id: string | null
}

/** Which payment methods make sense for each account type (PRD §4.1). */
export const paymentMethodsByAccountType: Record<AccountType, PaymentMethod[]> = {
  wallet: ['cash'],
  checking: ['pix', 'debit'],
  credit_card: ['credit'],
  shared: ['shared'],
}

export function isPaymentMethodAllowed(accountType: AccountType, method: PaymentMethod): boolean {
  return paymentMethodsByAccountType[accountType].includes(method)
}

/**
 * Income and expense totals for a set of transactions.
 * Transfers move money between own accounts and never count as income or expense (rule 7).
 */
export function summarize(entries: LedgerEntry[]): { income: Cents; expense: Cents; net: Cents } {
  let income = 0
  let expense = 0
  for (const e of entries) {
    if (e.type === 'income') income += e.amount
    else if (e.type === 'expense') expense += e.amount
  }
  return { income, expense, net: income - expense }
}

/**
 * Date a transaction counts on in monthly totals and budgets (PRD §6.2, rule 2). Card purchases
 * follow the card: each installment counts in its invoice's month (`invoiceMonth`, the 1st of the
 * month, which always falls inside the financial month of the same name). Everything else, invoice
 * payments included, counts on its own date. Mirrored by the generated column
 * `transactions.competence_date`.
 */
export function competenceDate(entry: { type: TransactionType; date: ISODate; invoice_month: ISODate | null }): ISODate {
  return entry.type === 'expense' && entry.invoice_month ? entry.invoice_month : entry.date
}

/** Effect of one transaction on one account's balance. */
export function balanceDelta(entry: LedgerEntry, accountId: string): Cents {
  switch (entry.type) {
    case 'income':
      return entry.account_id === accountId ? entry.amount : 0
    case 'expense':
      return entry.account_id === accountId ? -entry.amount : 0
    case 'transfer':
      if (entry.account_id === accountId) return -entry.amount
      if (entry.to_account_id === accountId) return entry.amount
      return 0
  }
}

/** Balance = initial balance + income − expenses ± transfers (PRD §4.5). */
export function accountBalance(initialBalance: Cents, accountId: string, entries: LedgerEntry[]): Cents {
  return entries.reduce((sum, e) => sum + balanceDelta(e, accountId), initialBalance)
}
