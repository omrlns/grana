import { describe, expect, it } from 'vitest'
import { budgetAlert, budgetFor, budgetHistory, budgetProgress, monthKey } from './budgets'

const ym = (year: number, month: number) => ({ year, month })
const spentMap = (entries: [number, number, number][]) => new Map(entries.map(([y, m, c]) => [monthKey(ym(y, m)), c]))

describe('budgetFor', () => {
  const versions = [
    { startsAt: ym(2027, 3), amount: 70000 },
    { startsAt: ym(2027, 1), amount: 50000 },
  ]

  it('0 before the first version', () => {
    expect(budgetFor(versions, ym(2026, 12))).toBe(0)
  })

  it('latest version starting on or before the month', () => {
    expect(budgetFor(versions, ym(2027, 1))).toBe(50000)
    expect(budgetFor(versions, ym(2027, 2))).toBe(50000)
    expect(budgetFor(versions, ym(2027, 3))).toBe(70000)
    expect(budgetFor(versions, ym(2028, 1))).toBe(70000)
  })
})

describe('budgetHistory (rule 5)', () => {
  it('positive balance carries over', () => {
    const h = budgetHistory([{ startsAt: ym(2027, 1), amount: 50000 }], spentMap([[2027, 1, 40000], [2027, 2, 30000]]), ym(2027, 2))
    expect(h.map((m) => [m.carried, m.available, m.spent, m.balance])).toEqual([
      [0, 50000, 40000, 10000],
      [10000, 60000, 30000, 30000],
    ])
  })

  it('negative balance reduces the next month', () => {
    const h = budgetHistory([{ startsAt: ym(2027, 1), amount: 50000 }], spentMap([[2027, 1, 65000]]), ym(2027, 2))
    expect(h[0].balance).toBe(-15000)
    expect(h[1]).toMatchObject({ carried: -15000, available: 35000, spent: 0, balance: 35000 })
  })

  it('a budget change applies from its month on; earlier months keep their value', () => {
    const versions = [
      { startsAt: ym(2027, 1), amount: 50000 },
      { startsAt: ym(2027, 2), amount: 80000 },
    ]
    const h = budgetHistory(versions, spentMap([[2027, 1, 50000], [2027, 2, 50000]]), ym(2027, 2))
    expect(h.map((m) => m.budget)).toEqual([50000, 80000])
    expect(h[1].balance).toBe(30000)
  })

  it('spending before the first budgeted month is ignored', () => {
    const h = budgetHistory([{ startsAt: ym(2027, 2), amount: 50000 }], spentMap([[2027, 1, 99999], [2027, 2, 10000]]), ym(2027, 2))
    expect(h).toHaveLength(1)
    expect(h[0]).toMatchObject({ carried: 0, balance: 40000 })
  })

  it('a budget set to 0 still carries the balance', () => {
    const versions = [
      { startsAt: ym(2027, 1), amount: 50000 },
      { startsAt: ym(2027, 2), amount: 0 },
    ]
    const h = budgetHistory(versions, spentMap([[2027, 1, 20000]]), ym(2027, 3))
    expect(h.map((m) => m.balance)).toEqual([30000, 30000, 30000])
  })

  it('crosses the year', () => {
    const h = budgetHistory([{ startsAt: ym(2026, 12), amount: 1000 }], new Map(), ym(2027, 1))
    expect(h.map((m) => m.month)).toEqual([ym(2026, 12), ym(2027, 1)])
    expect(h[1].available).toBe(2000)
  })

  it('empty without versions or before the first one', () => {
    expect(budgetHistory([], new Map(), ym(2027, 1))).toEqual([])
    expect(budgetHistory([{ startsAt: ym(2027, 5), amount: 1 }], new Map(), ym(2027, 1))).toEqual([])
  })
})

describe('budgetAlert (against budget + carried balance)', () => {
  it('ok under 80%', () => {
    expect(budgetAlert(39999, 50000)).toBe('ok')
  })

  it('warning from 80% up to 100%', () => {
    expect(budgetAlert(40000, 50000)).toBe('warning')
    expect(budgetAlert(50000, 50000)).toBe('warning')
  })

  it('over past 100%', () => {
    expect(budgetAlert(50001, 50000)).toBe('over')
  })

  it('nothing available: over as soon as anything is spent, or if already negative', () => {
    expect(budgetAlert(0, 0)).toBe('ok')
    expect(budgetAlert(1, 0)).toBe('over')
    expect(budgetAlert(0, -100)).toBe('over')
  })
})

describe('budgetProgress', () => {
  it('percentage of the available amount, capped at 100', () => {
    expect(budgetProgress(25000, 50000)).toBe(50)
    expect(budgetProgress(70000, 50000)).toBe(100)
    expect(budgetProgress(0, 0)).toBe(0)
    expect(budgetProgress(0, -1)).toBe(100)
  })
})
