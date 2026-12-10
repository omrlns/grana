import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { todayInSaoPaulo } from '@/domain/calendar'
import { dateToYearMonth, invoiceMonthOf, yearMonthToDate } from '@/domain/card-cycle'
import { pendingOccurrences } from '@/domain/recurring'
import { useCardCycles } from '@/features/accounts/api'
import { useInvalidateLedger } from '@/features/transactions/api'
import { generateRecurring, recurringKey, useRecurring, type OccurrenceInput } from './api'

/**
 * Creates the transactions of recurring expenses that are due (rule 6), when the app opens and
 * whenever recurring expenses change. Idempotent: the server skips months already generated.
 */
export function useRecurringGenerator() {
  const { data: recurring } = useRecurring()
  const { data: cycles } = useCardCycles()
  const queryClient = useQueryClient()
  const invalidateLedger = useInvalidateLedger()
  const running = useRef(false)

  useEffect(() => {
    if (!recurring || !cycles || running.current) return
    const today = todayInSaoPaulo()
    const rows: OccurrenceInput[] = recurring
      .filter((r) => r.active && !r.archived_at)
      .flatMap((r) => {
        const cardCycles = r.payment_method === 'credit' ? cycles.get(r.account_id) : undefined
        if (r.payment_method === 'credit' && !cardCycles?.length) return []
        const schedule = {
          day: r.day,
          startsAt: dateToYearMonth(r.starts_at),
          generatedThrough: r.generated_through ? dateToYearMonth(r.generated_through) : null,
        }
        return pendingOccurrences(schedule, today).map((o) => ({
          recurring_id: r.id,
          recurring_period: yearMonthToDate(o.period),
          date: o.date,
          invoice_month: cardCycles ? yearMonthToDate(invoiceMonthOf(o.date, cardCycles)) : null,
        }))
      })
    if (rows.length === 0) return

    running.current = true
    generateRecurring(rows)
      .then((created) =>
        Promise.all([queryClient.invalidateQueries({ queryKey: recurringKey }), created > 0 ? invalidateLedger() : null]),
      )
      // Not critical: the next app open (or change) tries again.
      .catch(() => {})
      .finally(() => {
        running.current = false
      })
  }, [recurring, cycles, queryClient, invalidateLedger])
}
