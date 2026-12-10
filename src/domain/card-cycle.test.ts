import { describe, expect, it } from 'vitest'
import {
  closingDate,
  cycleForMonth,
  dueDate,
  formatInvoiceMonth,
  invoiceMonthOf,
  invoicePeriod,
  yearMonthToDate,
  dateToYearMonth,
  type CardCycle,
} from './card-cycle'

const nubank: CardCycle[] = [{ closingDay: 18, dueDay: 25, startsAt: { year: 1900, month: 1 } }]
// Closes on the 28th and is due on the 5th of the following month.
const c6: CardCycle[] = [{ closingDay: 28, dueDay: 5, startsAt: { year: 1900, month: 1 } }]

describe('invoiceMonthOf (rule 3)', () => {
  it('purchase up to the closing day → invoice closing that month', () => {
    expect(invoiceMonthOf('2026-12-18', nubank)).toEqual({ year: 2026, month: 12 })
    expect(invoiceMonthOf('2026-12-01', nubank)).toEqual({ year: 2026, month: 12 })
  })

  it('purchase after the closing day → next invoice', () => {
    expect(invoiceMonthOf('2026-12-19', nubank)).toEqual({ year: 2027, month: 1 })
    expect(invoiceMonthOf('2026-11-20', nubank)).toEqual({ year: 2026, month: 12 })
  })

  it('matches the PRD §6.1 example', () => {
    expect(invoiceMonthOf('2026-11-20', nubank)).toEqual({ year: 2026, month: 12 })
    expect(invoiceMonthOf('2026-12-10', nubank)).toEqual({ year: 2026, month: 12 })
  })
})

describe('dueDate', () => {
  it('is in the closing month when due day > closing day', () => {
    expect(closingDate(nubank, { year: 2026, month: 12 })).toBe('2026-12-18')
    expect(dueDate(nubank, { year: 2026, month: 12 })).toBe('2026-12-25')
  })

  it('is in the following month when due day ≤ closing day', () => {
    expect(closingDate(c6, { year: 2026, month: 12 })).toBe('2026-12-28')
    expect(dueDate(c6, { year: 2026, month: 12 })).toBe('2027-01-05')
  })
})

describe('day clamping', () => {
  const day31: CardCycle[] = [{ closingDay: 31, dueDay: 10, startsAt: { year: 1900, month: 1 } }]

  it('uses the last day of short months', () => {
    expect(closingDate(day31, { year: 2027, month: 2 })).toBe('2027-02-28')
    expect(closingDate(day31, { year: 2028, month: 2 })).toBe('2028-02-29')
    expect(invoiceMonthOf('2027-02-28', day31)).toEqual({ year: 2027, month: 2 })
    expect(invoiceMonthOf('2027-03-01', day31)).toEqual({ year: 2027, month: 3 })
  })
})

describe('invoicePeriod', () => {
  it('goes from the day after the previous closing to this closing', () => {
    expect(invoicePeriod(nubank, { year: 2027, month: 1 })).toEqual({ start: '2026-12-19', end: '2027-01-18' })
  })

  it('every purchase date falls in exactly one invoice (no gaps or overlaps)', () => {
    let month = { year: 2026, month: 1 }
    for (let i = 0; i < 24; i++) {
      const { start, end } = invoicePeriod(nubank, month)
      expect(invoiceMonthOf(start, nubank)).toEqual(month)
      expect(invoiceMonthOf(end, nubank)).toEqual(month)
      month = month.month === 12 ? { year: month.year + 1, month: 1 } : { year: month.year, month: month.month + 1 }
    }
  })
})

describe('changing the card dates (PRD §6.6)', () => {
  // Closing moves from 18 to 5 starting with the February/2027 invoice.
  const changed: CardCycle[] = [
    { closingDay: 18, dueDay: 25, startsAt: { year: 1900, month: 1 } },
    { closingDay: 5, dueDay: 12, startsAt: { year: 2027, month: 2 } },
  ]

  it('earlier invoices keep their dates', () => {
    expect(closingDate(changed, { year: 2027, month: 1 })).toBe('2027-01-18')
    expect(dueDate(changed, { year: 2027, month: 1 })).toBe('2027-01-25')
  })

  it('the transition invoice is shorter and later invoices use the new days', () => {
    expect(invoicePeriod(changed, { year: 2027, month: 2 })).toEqual({ start: '2027-01-19', end: '2027-02-05' })
    expect(dueDate(changed, { year: 2027, month: 2 })).toBe('2027-02-12')
    expect(invoicePeriod(changed, { year: 2027, month: 3 })).toEqual({ start: '2027-02-06', end: '2027-03-05' })
  })

  it('assigns purchases around the change correctly', () => {
    expect(invoiceMonthOf('2027-01-18', changed)).toEqual({ year: 2027, month: 1 })
    expect(invoiceMonthOf('2027-01-20', changed)).toEqual({ year: 2027, month: 2 })
    expect(invoiceMonthOf('2027-02-05', changed)).toEqual({ year: 2027, month: 2 })
    expect(invoiceMonthOf('2027-02-06', changed)).toEqual({ year: 2027, month: 3 })
  })

  it('moving the closing day later makes the transition invoice longer', () => {
    const later: CardCycle[] = [
      { closingDay: 5, dueDay: 12, startsAt: { year: 1900, month: 1 } },
      { closingDay: 18, dueDay: 25, startsAt: { year: 2027, month: 2 } },
    ]
    expect(invoicePeriod(later, { year: 2027, month: 2 })).toEqual({ start: '2027-01-06', end: '2027-02-18' })
    expect(invoiceMonthOf('2027-01-10', later)).toEqual({ year: 2027, month: 2 })
  })

  it('picks the latest cycle that already started', () => {
    expect(cycleForMonth(changed, { year: 2027, month: 1 }).closingDay).toBe(18)
    expect(cycleForMonth(changed, { year: 2027, month: 2 }).closingDay).toBe(5)
    expect(cycleForMonth(changed, { year: 2030, month: 7 }).closingDay).toBe(5)
  })
})

describe('invoice month helpers', () => {
  it('converts and formats', () => {
    expect(yearMonthToDate({ year: 2027, month: 1 })).toBe('2027-01-01')
    expect(dateToYearMonth('2027-01-01')).toEqual({ year: 2027, month: 1 })
    expect(formatInvoiceMonth({ year: 2027, month: 1 })).toBe('janeiro/2027')
  })
})
