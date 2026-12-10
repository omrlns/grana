import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { BudgetVersion } from '@/domain/budgets'
import type { ISODate } from '@/domain/calendar'
import { dateToYearMonth, yearMonthToDate } from '@/domain/card-cycle'
import type { FinancialMonth } from '@/domain/financial-month'
import { transactionsKey } from '@/features/transactions/api'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export const budgetsKey = ['budgets'] as const

/** Budget versions per expense category. */
export function useBudgets() {
  return useQuery({
    queryKey: budgetsKey,
    queryFn: async (): Promise<Map<string, BudgetVersion[]>> => {
      const rows = unwrap(await supabase.from('budgets').select('category_id, amount, starts_at'))
      const byCategory = new Map<string, BudgetVersion[]>()
      for (const r of rows) {
        const version = { startsAt: dateToYearMonth(r.starts_at), amount: r.amount }
        byCategory.set(r.category_id, [...(byCategory.get(r.category_id) ?? []), version])
      }
      return byCategory
    },
  })
}

/** Sets a category's budget from financial month `from` onward (earlier months keep theirs). */
export function useSaveBudget() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ categoryId, amount, from }: { categoryId: string; amount: number; from: FinancialMonth }) =>
      unwrap(
        await supabase
          .from('budgets')
          .upsert({ category_id: categoryId, amount, starts_at: yearMonthToDate(from) }, { onConflict: 'category_id,starts_at' })
          .select()
          .single(),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: budgetsKey }),
  })
}

export type DailyExpense = { categoryId: string | null; date: ISODate; amount: number }

const PAGE = 1000

/** Spending per category and day from `since` on (paged: the API caps each response). */
export function useDailyExpenses(since: ISODate | null) {
  return useQuery({
    // Under the transactions key so saving/deleting a transaction refreshes it.
    queryKey: [...transactionsKey, 'daily-expenses', since],
    enabled: !!since,
    queryFn: async (): Promise<DailyExpense[]> => {
      const result: DailyExpense[] = []
      for (let from = 0; ; from += PAGE) {
        const rows = unwrap(
          await supabase
            .from('daily_expenses')
            .select('category_id, date, amount')
            .gte('date', since!)
            .order('date')
            .order('category_id')
            .range(from, from + PAGE - 1),
        )
        for (const r of rows) result.push({ categoryId: r.category_id, date: r.date!, amount: r.amount ?? 0 })
        if (rows.length < PAGE) return result
      }
    },
  })
}
