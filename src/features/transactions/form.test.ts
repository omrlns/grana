import { describe, expect, it } from 'vitest'
import type { Transaction } from './api'
import {
  defaultPaymentMethod,
  makeTransactionFormSchema,
  toFormValues,
  toTransactionInputs,
  type TransactionFormValues,
} from './form'

const CARD = 'card'
const isCard = (id: string) => id === CARD
const schema = makeTransactionFormSchema(isCard)
const ctx = { isCard, purchaseId: () => 'p1' }

const base: TransactionFormValues = {
  type: 'expense',
  amount: '123,45',
  date: '2026-12-09',
  description: '  Mercado do mês  ',
  accountId: 'nubank',
  toAccountId: 'itau',
  categoryId: 'mercado',
  paymentMethod: 'pix',
  installments: '1',
  firstInstallment: '1',
  invoiceMonth: '',
}

const credit: TransactionFormValues = {
  ...base,
  amount: '1.000,00',
  date: '2026-12-20',
  accountId: CARD,
  paymentMethod: 'credit',
  installments: '3',
  invoiceMonth: '2027-01-01',
}

const issues = (values: TransactionFormValues) => {
  const result = schema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'))
}

const row = (o: Partial<Transaction>): Transaction => ({
  id: 'x',
  user_id: 'u',
  type: 'expense',
  amount: 0,
  date: '2026-12-09',
  description: '',
  account_id: 'nubank',
  to_account_id: null,
  category_id: 'mercado',
  payment_method: 'pix',
  invoice_month: null,
  competence_date: '2026-12-09',
  purchase_id: null,
  recurring_id: null,
  recurring_period: null,
  shared_expense_id: null,
  installment_number: null,
  installment_count: null,
  created_at: '',
  updated_at: '',
  ...o,
})

describe('schema', () => {
  it('accepts a valid expense', () => {
    expect(issues(base)).toEqual([])
  })

  it('requires a positive amount', () => {
    expect(issues({ ...base, amount: '0' })).toContain('amount')
    expect(issues({ ...base, amount: 'abc' })).toContain('amount')
  })

  it('requires a category for income and expense, but not for transfers', () => {
    expect(issues({ ...base, categoryId: '' })).toContain('categoryId')
    expect(issues({ ...base, type: 'income', categoryId: '' })).toContain('categoryId')
    expect(issues({ ...base, type: 'transfer', categoryId: '' })).toEqual([])
  })

  it('requires a payment method only for expenses', () => {
    expect(issues({ ...base, paymentMethod: '' })).toContain('paymentMethod')
    expect(issues({ ...base, type: 'income', paymentMethod: '' })).toEqual([])
  })

  it('requires a different destination account for transfers', () => {
    expect(issues({ ...base, type: 'transfer', toAccountId: '' })).toContain('toAccountId')
    expect(issues({ ...base, type: 'transfer', toAccountId: 'nubank' })).toContain('toAccountId')
  })

  it('credit purchases need an invoice and valid installments', () => {
    expect(issues(credit)).toEqual([])
    expect(issues({ ...credit, invoiceMonth: '' })).toContain('invoiceMonth')
    expect(issues({ ...credit, installments: '0' })).toContain('installments')
    expect(issues({ ...credit, installments: '49' })).toContain('installments')
    expect(issues({ ...credit, firstInstallment: '4' })).toContain('firstInstallment')
  })

  it('paying a card requires choosing the invoice', () => {
    const payment = { ...base, type: 'transfer' as const, toAccountId: CARD }
    expect(issues({ ...payment, invoiceMonth: '' })).toContain('invoiceMonth')
    expect(issues({ ...payment, invoiceMonth: '2026-12-01' })).toEqual([])
  })

  it('cards cannot receive income or send transfers', () => {
    expect(issues({ ...base, type: 'income', accountId: CARD })).toContain('accountId')
    expect(issues({ ...base, type: 'transfer', accountId: CARD })).toContain('accountId')
  })
})

describe('toTransactionInputs', () => {
  it('maps an expense in cents and trims the description', () => {
    expect(toTransactionInputs(base, ctx)).toEqual([
      {
        type: 'expense',
        amount: 12345,
        date: '2026-12-09',
        description: 'Mercado do mês',
        account_id: 'nubank',
        to_account_id: null,
        category_id: 'mercado',
        payment_method: 'pix',
        invoice_month: null,
        purchase_id: null,
        installment_number: null,
        installment_count: null,
      },
    ])
  })

  it('drops the payment method and destination for income', () => {
    const [input] = toTransactionInputs({ ...base, type: 'income', categoryId: 'salario' }, ctx)
    expect(input).toMatchObject({ type: 'income', category_id: 'salario', payment_method: null, to_account_id: null })
  })

  it('drops category and payment method for transfers between accounts', () => {
    const [input] = toTransactionInputs({ ...base, type: 'transfer', invoiceMonth: '2026-12-01' }, ctx)
    expect(input).toMatchObject({ type: 'transfer', to_account_id: 'itau', category_id: null, payment_method: null, invoice_month: null })
  })

  it('an invoice payment is a transfer to the card tagged with the invoice (rule 1)', () => {
    const [input] = toTransactionInputs({ ...base, type: 'transfer', toAccountId: CARD, invoiceMonth: '2026-12-01' }, ctx)
    expect(input).toMatchObject({ type: 'transfer', to_account_id: CARD, invoice_month: '2026-12-01', category_id: null })
  })

  it('a credit purchase becomes one row per installment in consecutive invoices', () => {
    const rows = toTransactionInputs(credit, ctx)
    expect(rows.map((r) => [r.amount, r.date, r.invoice_month, r.installment_number])).toEqual([
      [33334, '2026-12-20', '2027-01-01', 1],
      [33333, '2027-01-20', '2027-02-01', 2],
      [33333, '2027-02-20', '2027-03-01', 3],
    ])
    expect(rows.every((r) => r.purchase_id === 'p1' && r.installment_count === 3 && r.payment_method === 'credit')).toBe(true)
    expect(rows.reduce((s, r) => s + r.amount, 0)).toBe(100000)
  })

  it('à vista is a single installment of the purchase group', () => {
    const rows = toTransactionInputs({ ...credit, installments: '1' }, ctx)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ amount: 100000, installment_number: 1, installment_count: 1, purchase_id: 'p1' })
  })

  it('skips installments paid before GRANA', () => {
    const rows = toTransactionInputs({ ...credit, amount: '1.200,00', installments: '10', firstInstallment: '4', date: '2026-09-10', invoiceMonth: '2026-09-01' }, ctx)
    expect(rows.map((r) => r.installment_number)).toEqual([4, 5, 6, 7, 8, 9, 10])
    expect(rows[0]).toMatchObject({ amount: 12000, date: '2026-12-10', invoice_month: '2026-12-01' })
  })
})

describe('toFormValues', () => {
  it('round-trips a stored transaction', () => {
    const values = toFormValues(row({ amount: 123456, payment_method: 'debit' }))
    expect(values.amount).toBe('1.234,56')
    expect(toTransactionInputs(values, ctx)[0]).toMatchObject({ amount: 123456, payment_method: 'debit' })
  })

  it('rebuilds a credit purchase from its installments (edit as a whole)', () => {
    const rows = toTransactionInputs(credit, ctx).map((r, i) => row({ ...r, id: String(i) } as Partial<Transaction>))
    const values = toFormValues(rows[1], rows)
    expect(values).toMatchObject({ amount: '1.000,00', date: '2026-12-20', installments: '3', firstInstallment: '1', invoiceMonth: '2027-01-01' })
    expect(toTransactionInputs(values, ctx)).toEqual(toTransactionInputs(credit, ctx))
  })

  it('rebuilds a purchase that started before GRANA without changing its rows', () => {
    const started = { ...credit, amount: '1.000,05', installments: '10', firstInstallment: '4', date: '2026-09-10', invoiceMonth: '2026-09-01' }
    const original = toTransactionInputs(started, ctx)
    const rows = original.map((r, i) => row({ ...r, id: String(i) } as Partial<Transaction>))
    const values = toFormValues(rows[0], rows)
    expect(values).toMatchObject({ date: '2026-09-10', invoiceMonth: '2026-09-01', firstInstallment: '4', installments: '10' })
    expect(toTransactionInputs(values, ctx)).toEqual(original)
  })
})

describe('defaultPaymentMethod', () => {
  it('keeps the current method when it fits the account', () => {
    expect(defaultPaymentMethod('checking', 'debit')).toBe('debit')
  })

  it('switches to an allowed method when the account changes', () => {
    expect(defaultPaymentMethod('wallet', 'pix')).toBe('cash')
    expect(defaultPaymentMethod('checking', 'cash')).toBe('pix')
    expect(defaultPaymentMethod('credit_card', 'pix')).toBe('credit')
    expect(defaultPaymentMethod('checking', 'credit')).toBe('pix')
  })
})
