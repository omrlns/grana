import { useMemo } from 'react'
import { budgetAlert, budgetHistory, budgetProgress, monthKey, type BudgetAlert, type BudgetMonth } from '@/domain/budgets'
import { compareYearMonth } from '@/domain/card-cycle'
import { financialMonthOf, financialMonthRange, type FinancialMonth } from '@/domain/financial-month'
import { useCategories, type Category } from '@/features/categories/api'
import { useStartDay } from '@/features/profile/api'
import { useBudgets, useDailyExpenses } from './api'

export type CategoryBudget = {
  category: Category
  /** The selected month's budget figures; null if the category has no budget by then. */
  budget: BudgetMonth | null
  /** Spending in the selected month (with or without a budget). */
  spent: number
  alert: BudgetAlert
  progress: number
}

export type BudgetOverview = {
  /** Expense categories with a budget in the month, then the others with spending. */
  budgeted: CategoryBudget[]
  unbudgeted: CategoryBudget[]
  totals: { budget: number; available: number; spent: number; balance: number }
  isLoading: boolean
}

/** Budgets with rollover for every expense category in financial month `month`. */
export function useBudgetOverview(month: FinancialMonth): BudgetOverview {
  const startDay = useStartDay()
  const categories = useCategories()
  const budgets = useBudgets()

  // Rollover needs spending since the first budgeted month (or the selected month, if earlier).
  const firstMonth = useMemo(() => {
    let first = month
    for (const versions of budgets.data?.values() ?? [])
      for (const v of versions) if (compareYearMonth(v.startsAt, first) < 0) first = v.startsAt
    return first
  }, [budgets.data, month])
  const since = budgets.data ? financialMonthRange(firstMonth, startDay).start : null
  const expenses = useDailyExpenses(since)

  return useMemo(() => {
    const spentByCategory = new Map<string, Map<string, number>>()
    for (const e of expenses.data ?? []) {
      if (!e.categoryId) continue
      const key = monthKey(financialMonthOf(e.date, startDay))
      const byMonth = spentByCategory.get(e.categoryId) ?? new Map<string, number>()
      byMonth.set(key, (byMonth.get(key) ?? 0) + e.amount)
      spentByCategory.set(e.categoryId, byMonth)
    }

    const budgeted: CategoryBudget[] = []
    const unbudgeted: CategoryBudget[] = []
    for (const category of categories.data ?? []) {
      if (category.kind !== 'expense') continue
      const spentByMonth = spentByCategory.get(category.id) ?? new Map<string, number>()
      const spent = spentByMonth.get(monthKey(month)) ?? 0
      const history = budgetHistory(budgets.data?.get(category.id) ?? [], spentByMonth, month)
      const budget = history.at(-1) ?? null
      // A category whose budget went to 0 with nothing left to carry is shown as unbudgeted.
      if (budget && (budget.budget > 0 || budget.carried !== 0)) {
        budgeted.push({
          category,
          budget,
          spent,
          alert: budgetAlert(spent, budget.available),
          progress: budgetProgress(spent, budget.available),
        })
      } else if (!category.archived_at || spent > 0) {
        unbudgeted.push({ category, budget: null, spent, alert: 'ok', progress: 0 })
      }
    }
    unbudgeted.sort((a, b) => b.spent - a.spent || a.category.name.localeCompare(b.category.name, 'pt-BR'))

    const totals = budgeted.reduce(
      (t, b) => ({
        budget: t.budget + b.budget!.budget,
        available: t.available + b.budget!.available,
        spent: t.spent + b.spent,
        balance: t.balance + b.budget!.balance,
      }),
      { budget: 0, available: 0, spent: 0, balance: 0 },
    )

    return {
      budgeted,
      unbudgeted,
      totals,
      isLoading: categories.isLoading || budgets.isLoading || expenses.isLoading,
    }
  }, [expenses.data, expenses.isLoading, categories.data, categories.isLoading, budgets.data, budgets.isLoading, month, startDay])
}
