import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { yearMonthToDate } from '@/domain/card-cycle'
import { todayInSaoPaulo } from '@/domain/calendar'
import { resumeGeneratedThrough } from '@/domain/recurring'
import type { Json, Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { unwrap } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

export type Recurring = Tables<'recurring_expenses'>

export const recurringKey = ['recurring'] as const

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
