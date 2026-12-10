import {
  addDays,
  addMonths,
  daysInMonth,
  monthName,
  parseISODate,
  toISODate,
  type ISODate,
  type YearMonth,
} from './calendar'

/**
 * A card's closing/due days, valid from invoice month `startsAt` onward (PRD §6.3, §6.6).
 * Changing the days adds a new cycle; earlier invoices keep the dates they had.
 * An invoice is identified by the month it closes in ("invoice month").
 */
export type CardCycle = { closingDay: number; dueDay: number; startsAt: YearMonth }

const ymValue = ({ year, month }: YearMonth) => year * 12 + month

export function compareYearMonth(a: YearMonth, b: YearMonth): number {
  return ymValue(a) - ymValue(b)
}

/** The cycle in force for an invoice month: the latest one starting on or before it. */
export function cycleForMonth(cycles: CardCycle[], month: YearMonth): CardCycle {
  if (cycles.length === 0) throw new Error('Card has no cycle settings')
  const sorted = [...cycles].sort((a, b) => compareYearMonth(a.startsAt, b.startsAt))
  let current = sorted[0]
  for (const c of sorted) if (compareYearMonth(c.startsAt, month) <= 0) current = c
  return current
}

function clampedDate(month: YearMonth, day: number): ISODate {
  return toISODate(month.year, month.month, Math.min(day, daysInMonth(month.year, month.month)))
}

export function closingDate(cycles: CardCycle[], month: YearMonth): ISODate {
  return clampedDate(month, cycleForMonth(cycles, month).closingDay)
}

/** Due in the closing month if due day > closing day, else in the following month. */
export function dueDate(cycles: CardCycle[], month: YearMonth): ISODate {
  const { closingDay, dueDay } = cycleForMonth(cycles, month)
  return clampedDate(dueDay > closingDay ? month : addMonths(month, 1), dueDay)
}

/** Purchases from the day after the previous closing up to this invoice's closing date. */
export function invoicePeriod(cycles: CardCycle[], month: YearMonth): { start: ISODate; end: ISODate } {
  return {
    start: addDays(closingDate(cycles, addMonths(month, -1)), 1),
    end: closingDate(cycles, month),
  }
}

/** Invoice a purchase on `date` belongs to: up to the closing day → that month; after → the next. */
export function invoiceMonthOf(date: ISODate, cycles: CardCycle[]): YearMonth {
  const { year, month } = parseISODate(date)
  const own = { year, month }
  return date <= closingDate(cycles, own) ? own : addMonths(own, 1)
}

/** "2027-01-01" ⇄ { year: 2027, month: 1 } — invoice months are stored as the 1st of the month. */
export function yearMonthToDate({ year, month }: YearMonth): ISODate {
  return toISODate(year, month, 1)
}

export function dateToYearMonth(date: ISODate): YearMonth {
  const { year, month } = parseISODate(date)
  return { year, month }
}

/** "janeiro/2027" */
export function formatInvoiceMonth({ year, month }: YearMonth): string {
  return `${monthName(month)}/${year}`
}
