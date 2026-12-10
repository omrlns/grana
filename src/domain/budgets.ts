import { addMonths, type YearMonth } from './calendar'
import { compareYearMonth } from './card-cycle'
import type { FinancialMonth } from './financial-month'
import type { Cents } from './money'

/**
 * Budgets with rollover (PRD §4.4, rule 5):
 *   balance(month) = budget(month) + balance(previous month) − spent(month)
 * Positive and negative balances both carry over. budget(month) is the latest version starting
 * on or before the month, so changing it never rewrites earlier months.
 */
export type BudgetVersion = { startsAt: FinancialMonth; amount: Cents }

export type BudgetMonth = {
  month: FinancialMonth
  budget: Cents
  /** Balance carried from the previous month (0 in the first budgeted month). */
  carried: Cents
  /** budget + carried: what can be spent this month. */
  available: Cents
  spent: Cents
  /** available − spent: carried to the next month. */
  balance: Cents
}

export type BudgetAlert = 'ok' | 'warning' | 'over'

/** Budget in force in `month`: the latest version starting on or before it (0 if none). */
export function budgetFor(versions: BudgetVersion[], month: FinancialMonth): Cents {
  let current: BudgetVersion | undefined
  for (const v of versions) {
    if (compareYearMonth(v.startsAt, month) <= 0 && (!current || compareYearMonth(v.startsAt, current.startsAt) > 0)) {
      current = v
    }
  }
  return current?.amount ?? 0
}

export const monthKey = ({ year, month }: YearMonth) => `${year}-${String(month).padStart(2, '0')}`

/**
 * Month-by-month budget of a category, from its first version up to `until` (inclusive).
 * `spent` maps monthKey(month) → spending in that financial month. Empty if `until` is before
 * the first version.
 */
export function budgetHistory(versions: BudgetVersion[], spent: Map<string, Cents>, until: FinancialMonth): BudgetMonth[] {
  if (versions.length === 0) return []
  let month = versions.reduce((first, v) => (compareYearMonth(v.startsAt, first) < 0 ? v.startsAt : first), versions[0].startsAt)
  const result: BudgetMonth[] = []
  let carried = 0
  while (compareYearMonth(month, until) <= 0) {
    const budget = budgetFor(versions, month)
    const monthSpent = spent.get(monthKey(month)) ?? 0
    const available = budget + carried
    const balance = available - monthSpent
    result.push({ month, budget, carried, available, spent: monthSpent, balance })
    carried = balance
    month = addMonths(month, 1)
  }
  return result
}

/** Alert compares spending with what's available this month (budget + carried balance). */
export function budgetAlert(spent: Cents, available: Cents): BudgetAlert {
  if (available <= 0) return spent > 0 || available < 0 ? 'over' : 'ok'
  if (spent > available) return 'over'
  if (spent * 10 >= available * 8) return 'warning'
  return 'ok'
}

/** Share of the available amount already spent, 0–100 (for progress bars). */
export function budgetProgress(spent: Cents, available: Cents): number {
  if (available <= 0) return spent > 0 || available < 0 ? 100 : 0
  return Math.min((spent / available) * 100, 100)
}
