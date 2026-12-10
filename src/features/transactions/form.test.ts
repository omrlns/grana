import { describe, expect, it } from 'vitest'
import type { Transaction } from './api'
import { defaultPaymentMethod, toFormValues, toTransactionInput, transactionFormSchema, type TransactionFormValues } from './form'

const base: TransactionFormValues = {
  type: 'expense',
  amount: '123,45',
  date: '2026-12-09',
  description: '  Mercado do mês  ',
  accountId: 'nubank',
  toAccountId: 'itau',
  categoryId: 'mercado',
  paymentMethod: 'pix',
}

const issues = (values: TransactionFormValues) => {
  const result = transactionFormSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'))
}

describe('transactionFormSchema', () => {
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
})

describe('toTransactionInput', () => {
  it('maps an expense in cents and trims the description', () => {
    expect(toTransactionInput(base)).toEqual({
      type: 'expense',
      amount: 12345,
      date: '2026-12-09',
      description: 'Mercado do mês',
      account_id: 'nubank',
      to_account_id: null,
      category_id: 'mercado',
      payment_method: 'pix',
    })
  })

  it('drops the payment method and destination for income', () => {
    const input = toTransactionInput({ ...base, type: 'income', categoryId: 'salario' })
    expect(input).toMatchObject({ type: 'income', category_id: 'salario', payment_method: null, to_account_id: null })
  })

  it('drops category and payment method for transfers', () => {
    const input = toTransactionInput({ ...base, type: 'transfer' })
    expect(input).toMatchObject({ type: 'transfer', to_account_id: 'itau', category_id: null, payment_method: null })
  })
})

describe('toFormValues', () => {
  it('round-trips a stored transaction', () => {
    const tx: Transaction = {
      id: '1',
      user_id: 'u',
      type: 'expense',
      amount: 123456,
      date: '2026-12-09',
      description: 'Mercado',
      account_id: 'nubank',
      to_account_id: null,
      category_id: 'mercado',
      payment_method: 'debit',
      created_at: '',
      updated_at: '',
    }
    const values = toFormValues(tx)
    expect(values.amount).toBe('1.234,56')
    expect(toTransactionInput(values)).toMatchObject({ amount: 123456, payment_method: 'debit' })
  })
})

describe('defaultPaymentMethod', () => {
  it('keeps the current method when it fits the account', () => {
    expect(defaultPaymentMethod('checking', 'debit')).toBe('debit')
  })

  it('switches to an allowed method when the account changes', () => {
    expect(defaultPaymentMethod('wallet', 'pix')).toBe('cash')
    expect(defaultPaymentMethod('checking', 'cash')).toBe('pix')
    expect(defaultPaymentMethod('checking')).toBe('pix')
  })
})
