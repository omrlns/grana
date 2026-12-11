import { addMonths, daysInMonth, parseISODate, toISODate, type ISODate, type YearMonth } from './calendar'
import { compareYearMonth } from './card-cycle'
import type { Cents } from './money'

/**
 * Recurring (fixed) expenses (PRD §4.3, rule 6). One occurrence every `intervalMonths` months
 * (1 = monthly, 6 = twice a year…), counted from `startsAt`, on `day` clamped to the month's last
 * day. `generatedThrough` is the last month already handled: occurrences up to it are never
 * created again, even if their transaction was deleted.
 */
export type RecurringSchedule = {
  day: number
  /** Months between occurrences; default 1 (monthly). */
  intervalMonths?: number
  /** First month with an occurrence: the series is anchored on it. */
  startsAt: YearMonth
  /** Last month already generated; null = none yet. */
  generatedThrough: YearMonth | null
}

export type Occurrence = { period: YearMonth; date: ISODate }

/** Allowed repeat intervals, in months. */
export const RECURRING_INTERVALS = [1, 2, 3, 6, 12] as const

function monthsBetween(from: YearMonth, to: YearMonth): number {
  return (to.year - from.year) * 12 + (to.month - from.month)
}

/** Date of the occurrence in `month`: `day`, or the month's last day if shorter. */
export function occurrenceDate(day: number, { year, month }: YearMonth): ISODate {
  return toISODate(year, month, Math.min(day, daysInMonth(year, month)))
}

/** Whether the series has an occurrence in `month`. */
export function occursIn({ startsAt, intervalMonths = 1 }: Pick<RecurringSchedule, 'startsAt' | 'intervalMonths'>, month: YearMonth): boolean {
  const diff = monthsBetween(startsAt, month)
  return diff >= 0 && diff % intervalMonths === 0
}

/** First month of the series after `after` (or the series' first month when `after` is null or earlier). */
export function nextPeriod(
  { startsAt, intervalMonths = 1 }: Pick<RecurringSchedule, 'startsAt' | 'intervalMonths'>,
  after: YearMonth | null,
): YearMonth {
  if (!after || compareYearMonth(after, startsAt) < 0) return startsAt
  const steps = Math.floor(monthsBetween(startsAt, after) / intervalMonths) + 1
  return addMonths(startsAt, steps * intervalMonths)
}

/** Occurrences due by `today` (inclusive) that haven't been generated yet, oldest first. */
export function pendingOccurrences(schedule: RecurringSchedule, today: ISODate): Occurrence[] {
  const { year, month } = parseISODate(today)
  const current = { year, month }
  const step = schedule.intervalMonths ?? 1
  const result: Occurrence[] = []
  for (let period = nextPeriod(schedule, schedule.generatedThrough); compareYearMonth(period, current) <= 0; period = addMonths(period, step)) {
    const date = occurrenceDate(schedule.day, period)
    if (date <= today) result.push({ period, date })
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

/**
 * When a recurring expense's schedule is edited, the first month the new schedule may use:
 * nothing already generated and nothing already past comes back (editing affects only the future).
 */
export function firstOpenMonth(day: number, today: ISODate, generatedThrough: YearMonth | null): YearMonth {
  const start = defaultStartMonth(day, today)
  if (!generatedThrough) return start
  const afterGenerated = addMonths(generatedThrough, 1)
  return compareYearMonth(afterGenerated, start) > 0 ? afterGenerated : start
}

/**
 * Monthly average of the active recurring expenses: the "total fixo mensal". Expenses repeating
 * every N months count 1/N of their amount (rounded to the cent).
 */
export function monthlyRecurringTotal(
  items: { amount: Cents; active: boolean; archived: boolean; intervalMonths?: number }[],
): Cents {
  return items.reduce(
    (sum, r) => (r.active && !r.archived ? sum + Math.round(r.amount / (r.intervalMonths ?? 1)) : sum),
    0,
  )
}
