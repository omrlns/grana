/**
 * Calendar helpers on plain `YYYY-MM-DD` strings. Transaction dates have no time or timezone,
 * so we never go through `Date` arithmetic (which would shift days across timezones).
 */
export type ISODate = string

export type YearMonth = { year: number; month: number } // month: 1-12

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function parseISODate(date: ISODate): { year: number; month: number; day: number } {
  const m = ISO_RE.exec(date)
  if (!m) throw new Error(`Invalid ISO date: ${date}`)
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

export function toISODate(year: number, month: number, day: number): ISODate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/** Same day in another month, clamped to that month's last day (31/01 + 1 month = 28/02). */
export function addMonthsToDate(date: ISODate, delta: number): ISODate {
  const { year, month, day } = parseISODate(date)
  const target = addMonths({ year, month }, delta)
  return toISODate(target.year, target.month, Math.min(day, daysInMonth(target.year, target.month)))
}

export function addDays(date: ISODate, delta: number): ISODate {
  const { year, month, day } = parseISODate(date)
  const d = new Date(Date.UTC(year, month - 1, day + delta))
  return toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

/** Today in America/Sao_Paulo, regardless of the device timezone. */
export function todayInSaoPaulo(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

const monthNames = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
]

export function monthName(month: number): string {
  return monthNames[month - 1]
}

/** "25/12/2026" */
export function formatDateBR(date: ISODate): string {
  const { year, month, day } = parseISODate(date)
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
}

/** "25 de dezembro" */
export function formatDayMonthBR(date: ISODate): string {
  const { month, day } = parseISODate(date)
  return `${day} de ${monthName(month)}`
}
