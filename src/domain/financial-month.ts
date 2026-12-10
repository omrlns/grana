import { addMonths, daysInMonth, monthName, parseISODate, toISODate, type ISODate, type YearMonth } from './calendar'

/**
 * Financial month (PRD §3, §6.2): starts on `startDay` (1-28) and is named after the calendar
 * month it ends in. With startDay 26, 26/11–25/12 is "December". With startDay 1 it is the
 * calendar month itself.
 */
export type FinancialMonth = YearMonth

export const MIN_START_DAY = 1
export const MAX_START_DAY = 28

function assertStartDay(startDay: number) {
  if (!Number.isInteger(startDay) || startDay < MIN_START_DAY || startDay > MAX_START_DAY) {
    throw new Error(`Invalid financial month start day: ${startDay}`)
  }
}

export function financialMonthOf(date: ISODate, startDay: number): FinancialMonth {
  assertStartDay(startDay)
  const { year, month, day } = parseISODate(date)
  if (startDay === 1 || day < startDay) return { year, month }
  return addMonths({ year, month }, 1)
}

export function financialMonthRange(fm: FinancialMonth, startDay: number): { start: ISODate; end: ISODate } {
  assertStartDay(startDay)
  if (startDay === 1) {
    return {
      start: toISODate(fm.year, fm.month, 1),
      end: toISODate(fm.year, fm.month, daysInMonth(fm.year, fm.month)),
    }
  }
  const prev = addMonths(fm, -1)
  return {
    start: toISODate(prev.year, prev.month, startDay),
    end: toISODate(fm.year, fm.month, startDay - 1),
  }
}

export function shiftFinancialMonth(fm: FinancialMonth, delta: number): FinancialMonth {
  return addMonths(fm, delta)
}

/** "dezembro de 2026" */
export function formatFinancialMonth(fm: FinancialMonth): string {
  return `${monthName(fm.month)} de ${fm.year}`
}

export function isSameFinancialMonth(a: FinancialMonth, b: FinancialMonth): boolean {
  return a.year === b.year && a.month === b.month
}
