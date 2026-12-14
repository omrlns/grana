import { describe, expect, it } from 'vitest'
import { accountsTotal, countsInTotal } from './accounts'

describe('countsInTotal', () => {
  it('checking accounts and wallets count by default', () => {
    expect(countsInTotal({ type: 'checking', include_in_total: true })).toBe(true)
    expect(countsInTotal({ type: 'wallet', include_in_total: true })).toBe(true)
  })

  it('accounts left out (investment pots) do not count', () => {
    expect(countsInTotal({ type: 'checking', include_in_total: false })).toBe(false)
  })

  it('cards and the MÔNEY account never count', () => {
    expect(countsInTotal({ type: 'credit_card', include_in_total: true })).toBe(false)
    expect(countsInTotal({ type: 'shared', include_in_total: true })).toBe(false)
  })
})

describe('accountsTotal', () => {
  it('sums only the accounts that count', () => {
    expect(
      accountsTotal([
        { type: 'checking', include_in_total: true, balance: 250000 },
        { type: 'wallet', include_in_total: true, balance: 5000 },
        { type: 'checking', include_in_total: false, balance: 1000000 },
        { type: 'credit_card', include_in_total: true, balance: -80000 },
        { type: 'shared', include_in_total: true, balance: 1500 },
      ]),
    ).toBe(255000)
  })
})
