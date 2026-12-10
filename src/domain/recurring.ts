import { addMonths, daysInMonth, parseISODate, toISODate, type ISODate, type YearMonth } from './calendar'
import { compareYearMonth } from './card-cycle'
import type { Cents } from './money'

/**
 * Recurring (fixed) expenses (PRD §4.3, rule 6). One occurrence per calendar month on `day`,
 * clamped to the month's last day. `generatedThrough` is the last month already generated:
 * occurrences up to it are never created again, even if their transaction was deleted.
 */
export type RecurringSchedule = {
  day: number
  /** First month with an occurrence. */
  startsAt: YearMonth
  /** Last month already generated; null = none yet. */
  generatedThrough: YearMonth | null
}

export type Occurrence = { period: YearMonth; date: ISODate }

/** Date of the occurrence in `month`: `day`, or the month's last day if shorter. */
export function occurrenceDate(day: number, { year, month }: YearMonth): ISODate {
  return toISODate(year, month, Math.min(day, daysInMonth(year, month)))
}

/** Occurrences due by `today` (inclusive) that haven't been generated yet, oldest first. */
export function pendingOccurrences({ day, startsAt, generatedThrough }: RecurringSchedule, today: ISODate): Occurrence[] {
  const { year, month } = parseISODate(today)
  const current = { year, month }
  let period =
    generatedThrough && compareYearMonth(addMonths(generatedThrough, 1), startsAt) > 0
      ? addMonths(generatedThrough, 1)
      : startsAt
  const result: Occurrence[] = []
  while (compareYearMonth(period, current) <= 0) {
    const date = occurrenceDate(day, period)
    if (date <= today) result.push({ period, date })
    period = addMonths(period, 1)
  }
  return result
}

/**
 * Month to start from when creating a recurring expense: this month if its day hasn't passed
 * (today included), otherwise the next one.
 */
export function defaultStartMonth(day: number, today: ISODate): YearMonth {
  const { year, month } = parseISODate(today)
  const current = { year, month }
  return occurrenceDate(day, current) >= today ? current : addMonths(current, 1)
}

/**
 * `generatedThrough` to set when resuming a paused recurring expense: occurrences missed while
 * paused are skipped; this month's still comes if its day hasn't passed yet.
 */
export function resumeGeneratedThrough(day: number, today: ISODate): YearMonth {
  return addMonths(defaultStartMonth(day, today), -1)
}

/** Total of the active recurring expenses: the "total fixo mensal". */
export function monthlyRecurringTotal(items: { amount: Cents; active: boolean; archived: boolean }[]): Cents {
  return items.reduce((sum, r) => (r.active && !r.archived ? sum + r.amount : sum), 0)
}
