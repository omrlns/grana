import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  addMonthsToDate,
  daysInMonth,
  formatDateBR,
  formatDayMonthBR,
  parseISODate,
  todayInSaoPaulo,
  toISODate,
} from './calendar'

describe('parseISODate / toISODate', () => {
  it('round-trips', () => {
    expect(parseISODate('2026-12-09')).toEqual({ year: 2026, month: 12, day: 9 })
    expect(toISODate(2026, 1, 5)).toBe('2026-01-05')
  })

  it('rejects malformed dates', () => {
    expect(() => parseISODate('09/12/2026')).toThrow()
  })
})

describe('daysInMonth', () => {
  it('handles leap years', () => {
    expect(daysInMonth(2028, 2)).toBe(29)
    expect(daysInMonth(2026, 2)).toBe(28)
    expect(daysInMonth(2026, 12)).toBe(31)
  })
})

describe('addMonths', () => {
  it('crosses year boundaries both ways', () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
    expect(addMonths({ year: 2026, month: 3 }, -15)).toEqual({ year: 2024, month: 12 })
  })
})

describe('addMonthsToDate', () => {
  it('clamps to the last day of the target month', () => {
    expect(addMonthsToDate('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsToDate('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonthsToDate('2026-11-15', 2)).toBe('2027-01-15')
  })
})

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})

describe('todayInSaoPaulo', () => {
  it('uses the São Paulo day, not UTC', () => {
    // 02:00 UTC on Dec 10 is still 23:00 on Dec 9 in São Paulo (UTC−3).
    expect(todayInSaoPaulo(new Date('2026-12-10T02:00:00Z'))).toBe('2026-12-09')
    expect(todayInSaoPaulo(new Date('2026-12-10T03:00:00Z'))).toBe('2026-12-10')
  })
})

describe('formatting', () => {
  it('formats pt-BR dates', () => {
    expect(formatDateBR('2026-12-09')).toBe('09/12/2026')
    expect(formatDayMonthBR('2026-03-01')).toBe('1 de março')
  })
})
