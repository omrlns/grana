import { describe, expect, it } from 'vitest'
import {
  balanceStatus,
  customSplit,
  entryDelta,
  runningBalance,
  sharesAreValid,
  splitEvenly,
  type SharedEntry,
} from './shared-expenses'

const ME = 'me'
const HER = 'her'

const entry = (o: Partial<SharedEntry> & Pick<SharedEntry, 'total' | 'paidBy' | 'shares'>): SharedEntry => ({
  id: Math.random().toString(),
  kind: 'expense',
  date: '2027-01-10',
  createdAt: '2027-01-10T12:00:00Z',
  ...o,
})

describe('splitEvenly (default 50/50)', () => {
  it('halves the total', () => {
    expect(splitEvenly(10000, ME, HER)).toEqual([
      { userId: ME, amount: 5000 },
      { userId: HER, amount: 5000 },
    ])
  })

  it('the odd cent goes to the payer', () => {
    expect(splitEvenly(1491, ME, HER)).toEqual([
      { userId: ME, amount: 746 },
      { userId: HER, amount: 745 },
    ])
  })
})

describe('customSplit / sharesAreValid', () => {
  it('the other member takes the rest', () => {
    const shares = customSplit(10000, ME, 3000, HER)
    expect(shares).toEqual([
      { userId: ME, amount: 3000 },
      { userId: HER, amount: 7000 },
    ])
    expect(sharesAreValid(10000, shares)).toBe(true)
  })

  it('rejects shares that do not add up, negatives and fractions', () => {
    expect(sharesAreValid(10000, customSplit(10000, ME, 12000, HER))).toBe(false)
    expect(sharesAreValid(100, [{ userId: ME, amount: 100 }, { userId: HER, amount: 1 }])).toBe(false)
    expect(sharesAreValid(100, [{ userId: ME, amount: 50.5 }, { userId: HER, amount: 49.5 }])).toBe(false)
  })

  it('one member may take the whole expense', () => {
    expect(sharesAreValid(100, customSplit(100, ME, 0, HER))).toBe(true)
  })
})

describe('entryDelta (rule 8)', () => {
  it('I paid 100, 50/50: she owes me 50', () => {
    expect(entryDelta(entry({ total: 10000, paidBy: ME, shares: { me: 5000, her: 5000 } }), ME)).toBe(5000)
  })

  it('she paid 100, 50/50: I owe 50', () => {
    expect(entryDelta(entry({ total: 10000, paidBy: HER, shares: { me: 5000, her: 5000 } }), ME)).toBe(-5000)
  })

  it('both points of view add up to zero', () => {
    const e = entry({ total: 3000, paidBy: HER, shares: { me: 1000, her: 2000 } })
    expect(entryDelta(e, ME) + entryDelta(e, HER)).toBe(0)
  })

  it('settlement counts 100%: I pay her 50 → +50 for me, −50 for her', () => {
    const s = entry({ kind: 'settlement', total: 5000, paidBy: ME, shares: { me: 0, her: 5000 } })
    expect(entryDelta(s, ME)).toBe(5000)
    expect(entryDelta(s, HER)).toBe(-5000)
  })
})

describe('runningBalance', () => {
  const entries = [
    entry({ date: '2027-01-12', total: 3000, paidBy: HER, shares: { me: 1500, her: 1500 } }),
    entry({ date: '2027-01-10', total: 10000, paidBy: ME, shares: { me: 5000, her: 5000 } }),
    entry({ kind: 'settlement', date: '2027-01-20', total: 3500, paidBy: HER, shares: { me: 3500, her: 0 } }),
  ]

  it('accumulates oldest first', () => {
    const rows = runningBalance(entries, ME)
    expect(rows.map((r) => r.entry.date)).toEqual(['2027-01-10', '2027-01-12', '2027-01-20'])
    expect(rows.map((r) => [r.myShare, r.delta, r.balance])).toEqual([
      [5000, 5000, 5000],
      [1500, -1500, 3500],
      [3500, -3500, 0],
    ])
  })

  it('is mirrored for the other member', () => {
    expect(runningBalance(entries, HER).map((r) => r.balance)).toEqual([-5000, -3500, 0])
  })

  it('same date: ordered by creation', () => {
    const a = entry({ createdAt: '2027-01-10T10:00:00Z', total: 100, paidBy: ME, shares: { me: 50, her: 50 } })
    const b = entry({ createdAt: '2027-01-10T09:00:00Z', total: 300, paidBy: ME, shares: { me: 150, her: 150 } })
    expect(runningBalance([a, b], ME).map((r) => r.balance)).toEqual([150, 200])
  })
})

describe('balanceStatus', () => {
  it('positive = owed (green), negative = owes (red), zero = even', () => {
    expect(balanceStatus(1)).toBe('owed')
    expect(balanceStatus(-1)).toBe('owes')
    expect(balanceStatus(0)).toBe('even')
  })
})
