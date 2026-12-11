import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { dateToYearMonth, yearMonthToDate } from '@/domain/card-cycle'
import { addMonths, todayInSaoPaulo, type ISODate, type YearMonth } from '@/domain/calendar'
import { firstOpenMonth, nextPeriod, resumeGeneratedThrough } from '@/domain/recurring'
import type { Json, Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Recurring = Tables<'recurring_expenses'>

export const recurringKey = ['recurring'] as const

/** UI label of each repeat interval (months). */
export const intervalLabels: Record<number, string> = {
  1: 'Todo mês',
  2: 'A cada 2 meses',
  3: 'A cada 3 meses',
  6: 'A cada 6 meses',
  12: 'Todo ano',
}

/** Month of the next occurrence still to be generated (never one already generated or past). */
export function upcomingMonth(r: Recurring, today: ISODate): YearMonth {
  const open = firstOpenMonth(r.day, today, r.generated_through ? dateToYearMonth(r.generated_through) : null)
  return nextPeriod({ startsAt: dateToYearMonth(r.starts_at), intervalMonths: r.interval_months }, addMonths(open, -1))
}

/** All recurring expenses (ended ones included), ordered by day. */
export function useRecurring() {
  return useQuery({
    queryKey: recurringKey,
    queryFn: async () =>
      unwrap(await supabase.from('recurring_expenses').select('*').order('day').order('description')),
  })
}

export function useSaveRecurring() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      ...values
    }: TablesInsert<'recurring_expenses'> | (TablesUpdate<'recurring_expenses'> & { id: string })) => {
      if (id) return unwrap(await supabase.from('recurring_expenses').update(values).eq('id', id).select().single())
      return unwrap(
        await supabase
          .from('recurring_expenses')
          .insert(values as TablesInsert<'recurring_expenses'>)
          .select()
          .single(),
      )
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recurringKey }),
  })
}

/** Pause/resume (resuming skips the months missed while paused) or end (archive). */
export function useSetRecurringState() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ recurring, action }: { recurring: Recurring; action: 'pause' | 'resume' | 'end' }) => {
      const values: TablesUpdate<'recurring_expenses'> =
        action === 'pause'
          ? { active: false }
          : action === 'resume'
            ? { active: true, generated_through: yearMonthToDate(resumeGeneratedThrough(recurring.day, todayInSaoPaulo())) }
            : { archived_at: new Date().toISOString() }
      return unwrap(await supabase.from('recurring_expenses').update(values).eq('id', recurring.id).select().single())
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recurringKey }),
  })
}

export type OccurrenceInput = { recurring_id: string; recurring_period: string; date: string; invoice_month: string | null }

/** Creates the given occurrences (skipping any already generated). Returns how many were created. */
export async function generateRecurring(rows: OccurrenceInput[]): Promise<number> {
  return unwrap(await supabase.rpc('generate_recurring', { p_rows: rows as unknown as Json }))
}
