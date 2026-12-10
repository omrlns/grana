import { describe, expect, it } from 'vitest'
import {
  financialMonthOf,
  financialMonthRange,
  formatFinancialMonth,
  shiftFinancialMonth,
} from './financial-month'

describe('financialMonthOf', () => {
  it('is the calendar month when the start day is 1', () => {
    expect(financialMonthOf('2026-11-01', 1)).toEqual({ year: 2026, month: 11 })
    expect(financialMonthOf('2026-11-30', 1)).toEqual({ year: 2026, month: 11 })
  })

  it('is named after the month it ends in (start day 26)', () => {
    // 26/11–25/12 = December
    expect(financialMonthOf('2026-11-26', 26)).toEqual({ year: 2026, month: 12 })
    expect(financialMonthOf('2026-12-25', 26)).toEqual({ year: 2026, month: 12 })
    // 26/10–25/11 = November
    expect(financialMonthOf('2026-11-25', 26)).toEqual({ year: 2026, month: 11 })
  })

  it('rolls over the year', () => {
    expect(financialMonthOf('2026-12-26', 26)).toEqual({ year: 2027, month: 1 })
  })

  it('matches the PRD §6.1 example (Nubank, start day 26)', () => {
    expect(financialMonthOf('2026-11-20', 26)).toEqual({ year: 2026, month: 11 })
    expect(financialMonthOf('2026-12-10', 26)).toEqual({ year: 2026, month: 12 })
  })

  it('rejects start days outside 1-28', () => {
    expect(() => financialMonthOf('2026-11-20', 0)).toThrow()
    expect(() => financialMonthOf('2026-11-20', 29)).toThrow()
  })
})

describe('financialMonthRange', () => {
  it('covers the whole calendar month with start day 1', () => {
    expect(financialMonthRange({ year: 2026, month: 2 }, 1)).toEqual({ start: '2026-02-01', end: '2026-02-28' })
  })

  it('goes from startDay of the previous month to startDay−1', () => {
    expect(financialMonthRange({ year: 2026, month: 12 }, 26)).toEqual({ start: '2026-11-26', end: '2026-12-25' })
    expect(financialMonthRange({ year: 2027, month: 1 }, 26)).toEqual({ start: '2026-12-26', end: '2027-01-25' })
  })

  it('consecutive months have no gaps or overlaps', () => {
    let fm = { year: 2026, month: 1 }
    for (let i = 0; i < 24; i++) {
      const current = financialMonthRange(fm, 26)
      const next = financialMonthRange(shiftFinancialMonth(fm, 1), 26)
      const dayAfterEnd = new Date(`${current.end}T00:00:00Z`)
      dayAfterEnd.setUTCDate(dayAfterEnd.getUTCDate() + 1)
      expect(next.start).toBe(dayAfterEnd.toISOString().slice(0, 10))
      fm = shiftFinancialMonth(fm, 1)
    }
  })

  it('every day of a range maps back to the same financial month', () => {
    const fm = { year: 2027, month: 3 }
    const { start, end } = financialMonthRange(fm, 26)
    for (let d = new Date(`${start}T00:00:00Z`); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      expect(financialMonthOf(d.toISOString().slice(0, 10), 26)).toEqual(fm)
    }
  })
})

describe('formatFinancialMonth', () => {
  it('formats in pt-BR', () => {
    expect(formatFinancialMonth({ year: 2026, month: 12 })).toBe('dezembro de 2026')
  })
})
