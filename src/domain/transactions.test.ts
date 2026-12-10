import { describe, expect, it } from 'vitest'
import { accountBalance, isPaymentMethodAllowed, summarize, type LedgerEntry } from './transactions'

const nubank = 'nubank'
const itau = 'itau'
const wallet = 'wallet'

const entries: LedgerEntry[] = [
  { type: 'income', amount: 500000, account_id: nubank, to_account_id: null },
  { type: 'expense', amount: 12345, account_id: nubank, to_account_id: null },
  { type: 'expense', amount: 2000, account_id: wallet, to_account_id: null },
  { type: 'transfer', amount: 100000, account_id: nubank, to_account_id: itau },
  { type: 'transfer', amount: 5000, account_id: itau, to_account_id: wallet },
]

describe('summarize', () => {
  it('sums income and expenses, ignoring transfers (rule 7)', () => {
    expect(summarize(entries)).toEqual({ income: 500000, expense: 14345, net: 485655 })
  })

  it('is zero for no entries', () => {
    expect(summarize([])).toEqual({ income: 0, expense: 0, net: 0 })
  })

  it('transfers alone produce no income or expense', () => {
    const onlyTransfers = entries.filter((e) => e.type === 'transfer')
    expect(summarize(onlyTransfers)).toEqual({ income: 0, expense: 0, net: 0 })
  })
})

describe('accountBalance', () => {
  it('applies income, expenses and both sides of transfers', () => {
    expect(accountBalance(10000, nubank, entries)).toBe(10000 + 500000 - 12345 - 100000)
    expect(accountBalance(0, itau, entries)).toBe(100000 - 5000)
    expect(accountBalance(3000, wallet, entries)).toBe(3000 - 2000 + 5000)
  })

  it('transfers keep the total across accounts unchanged', () => {
    const transfers = entries.filter((e) => e.type === 'transfer')
    const total = [nubank, itau, wallet].reduce((sum, id) => sum + accountBalance(0, id, transfers), 0)
    expect(total).toBe(0)
  })
})

describe('isPaymentMethodAllowed', () => {
  it('cash only from the wallet; pix and debit only from checking accounts', () => {
    expect(isPaymentMethodAllowed('wallet', 'cash')).toBe(true)
    expect(isPaymentMethodAllowed('wallet', 'pix')).toBe(false)
    expect(isPaymentMethodAllowed('checking', 'pix')).toBe(true)
    expect(isPaymentMethodAllowed('checking', 'debit')).toBe(true)
    expect(isPaymentMethodAllowed('checking', 'cash')).toBe(false)
  })

  it('credit only on credit cards, and cards only take credit', () => {
    expect(isPaymentMethodAllowed('credit_card', 'credit')).toBe(true)
    expect(isPaymentMethodAllowed('credit_card', 'pix')).toBe(false)
    expect(isPaymentMethodAllowed('checking', 'credit')).toBe(false)
    expect(isPaymentMethodAllowed('wallet', 'credit')).toBe(false)
  })
})
