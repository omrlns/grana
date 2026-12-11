import { describe, expect, it } from 'vitest'
import {
  defaultStartMonth,
  firstOpenMonth,
  monthlyRecurringTotal,
  nextPeriod,
  occurrenceDate,
  occursIn,
  pendingOccurrences,
  resumeGeneratedThrough,
} from './recurring'

const ym = (year: number, month: number) => ({ year, month })

describe('occurrenceDate', () => {
  it('uses the day in the month', () => {
    expect(occurrenceDate(5, ym(2027, 1))).toBe('2027-01-05')
  })

  it('clamps to the last day of shorter months', () => {
    expect(occurrenceDate(31, ym(2027, 2))).toBe('2027-02-28')
    expect(occurrenceDate(31, ym(2028, 2))).toBe('2028-02-29')
    expect(occurrenceDate(31, ym(2027, 4))).toBe('2027-04-30')
  })
})

describe('pendingOccurrences', () => {
  const aluguel = { day: 5, startsAt: ym(2027, 1), generatedThrough: null }

  it('nothing before the first occurrence', () => {
    expect(pendingOccurrences(aluguel, '2027-01-04')).toEqual([])
  })

  it('the occurrence is due on its day', () => {
    expect(pendingOccurrences(aluguel, '2027-01-05')).toEqual([{ period: ym(2027, 1), date: '2027-01-05' }])
  })

  it('catches up months the app was not opened', () => {
    expect(pendingOccurrences(aluguel, '2027-03-04').map((o) => o.date)).toEqual(['2027-01-05', '2027-02-05'])
  })

  it('skips months already generated (rule 6: idempotent)', () => {
    const generated = { ...aluguel, generatedThrough: ym(2027, 2) }
    expect(pendingOccurrences(generated, '2027-03-04')).toEqual([])
    expect(pendingOccurrences(generated, '2027-03-05')).toEqual([{ period: ym(2027, 3), date: '2027-03-05' }])
  })

  it('crosses the year', () => {
    const r = { day: 10, startsAt: ym(2026, 12), generatedThrough: null }
    expect(pendingOccurrences(r, '2027-01-10').map((o) => o.date)).toEqual(['2026-12-10', '2027-01-10'])
  })

  it('day 31 lands on the last day of February', () => {
    const r = { day: 31, startsAt: ym(2027, 2), generatedThrough: null }
    expect(pendingOccurrences(r, '2027-02-28')).toEqual([{ period: ym(2027, 2), date: '2027-02-28' }])
  })

  it('a start month later than generatedThrough wins', () => {
    const r = { day: 5, startsAt: ym(2027, 6), generatedThrough: ym(2027, 1) }
    expect(pendingOccurrences(r, '2027-05-30')).toEqual([])
  })
})

describe('every N months', () => {
  // YouTube Premium family plan: paid in March and September.
  const youtube = { day: 15, intervalMonths: 6, startsAt: ym(2027, 3), generatedThrough: null }

  it('occursIn: only the months of the series, from the first one on', () => {
    expect(occursIn(youtube, ym(2027, 3))).toBe(true)
    expect(occursIn(youtube, ym(2027, 9))).toBe(true)
    expect(occursIn(youtube, ym(2028, 3))).toBe(true)
    expect(occursIn(youtube, ym(2027, 4))).toBe(false)
    expect(occursIn(youtube, ym(2026, 9))).toBe(false)
  })

  it('nextPeriod: the series month after a given month', () => {
    expect(nextPeriod(youtube, null)).toEqual(ym(2027, 3))
    expect(nextPeriod(youtube, ym(2027, 1))).toEqual(ym(2027, 3))
    expect(nextPeriod(youtube, ym(2027, 3))).toEqual(ym(2027, 9))
    expect(nextPeriod(youtube, ym(2027, 8))).toEqual(ym(2027, 9))
    expect(nextPeriod(youtube, ym(2027, 12))).toEqual(ym(2028, 3))
  })

  it('generates only in the months of the series', () => {
    expect(pendingOccurrences(youtube, '2027-03-14')).toEqual([])
    expect(pendingOccurrences(youtube, '2027-03-15')).toEqual([{ period: ym(2027, 3), date: '2027-03-15' }])
    expect(pendingOccurrences({ ...youtube, generatedThrough: ym(2027, 3) }, '2027-08-31')).toEqual([])
    expect(pendingOccurrences({ ...youtube, generatedThrough: ym(2027, 3) }, '2027-09-15')).toEqual([
      { period: ym(2027, 9), date: '2027-09-15' },
    ])
  })

  it('catches up missed occurrences, still spaced by the interval', () => {
    expect(pendingOccurrences(youtube, '2028-03-20').map((o) => o.date)).toEqual(['2027-03-15', '2027-09-15', '2028-03-15'])
  })

  it('a generatedThrough off the series (after resuming) keeps the series months', () => {
    expect(pendingOccurrences({ ...youtube, generatedThrough: ym(2027, 6) }, '2027-09-15')).toEqual([
      { period: ym(2027, 9), date: '2027-09-15' },
    ])
  })

  it('yearly', () => {
    const r = { day: 10, intervalMonths: 12, startsAt: ym(2027, 1), generatedThrough: ym(2027, 1) }
    expect(pendingOccurrences(r, '2027-12-31')).toEqual([])
    expect(pendingOccurrences(r, '2028-01-10')).toEqual([{ period: ym(2028, 1), date: '2028-01-10' }])
  })
})

describe('firstOpenMonth', () => {
  it("this month if its day hasn't passed and nothing was generated in it", () => {
    expect(firstOpenMonth(20, '2027-03-10', ym(2027, 2))).toEqual(ym(2027, 3))
  })

  it('never a month already generated', () => {
    expect(firstOpenMonth(20, '2027-03-10', ym(2027, 3))).toEqual(ym(2027, 4))
  })

  it('never a month whose day already passed', () => {
    expect(firstOpenMonth(5, '2027-03-10', null)).toEqual(ym(2027, 4))
  })
})

describe('defaultStartMonth', () => {
  it('this month while the day has not passed (today included)', () => {
    expect(defaultStartMonth(10, '2027-01-09')).toEqual(ym(2027, 1))
    expect(defaultStartMonth(10, '2027-01-10')).toEqual(ym(2027, 1))
  })

  it('next month once the day has passed', () => {
    expect(defaultStartMonth(10, '2027-01-11')).toEqual(ym(2027, 2))
    expect(defaultStartMonth(5, '2027-12-20')).toEqual(ym(2028, 1))
  })

  it('day 31 in a 30-day month still counts as not passed on the 30th', () => {
    expect(defaultStartMonth(31, '2027-04-30')).toEqual(ym(2027, 4))
  })
})

describe('resumeGeneratedThrough', () => {
  it("skips months missed while paused; this month's still comes if not passed", () => {
    expect(resumeGeneratedThrough(20, '2027-03-10')).toEqual(ym(2027, 2))
    expect(pendingOccurrences({ day: 20, startsAt: ym(2027, 1), generatedThrough: ym(2027, 2) }, '2027-03-20')).toHaveLength(1)
  })

  it("this month's occurrence is skipped if its day already passed", () => {
    expect(resumeGeneratedThrough(5, '2027-03-10')).toEqual(ym(2027, 3))
  })
})

describe('monthlyRecurringTotal', () => {
  it('sums only active, not ended, recurring expenses', () => {
    expect(
      monthlyRecurringTotal([
        { amount: 150000, active: true, archived: false },
        { amount: 1490, active: true, archived: false },
        { amount: 5000, active: false, archived: false },
        { amount: 9000, active: true, archived: true },
      ]),
    ).toBe(151490)
  })

  it('counts expenses repeating every N months by their monthly average', () => {
    expect(
      monthlyRecurringTotal([
        { amount: 150000, active: true, archived: false },
        { amount: 11990, active: true, archived: false, intervalMonths: 6 },
        { amount: 1000, active: true, archived: false, intervalMonths: 3 },
      ]),
    ).toBe(150000 + 1998 + 333)
  })
})
