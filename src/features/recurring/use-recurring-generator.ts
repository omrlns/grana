import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { todayInSaoPaulo } from '@/domain/calendar'
import { dateToYearMonth, invoiceMonthOf, yearMonthToDate } from '@/domain/card-cycle'
import { pendingOccurrences } from '@/domain/recurring'
import { splitEvenly } from '@/domain/shared-expenses'
import { useCardCycles } from '@/features/accounts/api'
import { moneyKey, saveSharedExpense, useSpace } from '@/features/money/api'
import { useInvalidateLedger } from '@/features/transactions/api'
import { generateRecurring, recurringKey, useRecurring, type OccurrenceInput, type Recurring } from './api'

/**
 * Creates the transactions of recurring expenses that are due (rule 6), when the app opens and
 * whenever recurring expenses change. Idempotent: the server skips months already generated.
 * Recurring expenses shared in MÔNEY become shared entries (50/50, paid by me) instead.
 */
export function useRecurringGenerator() {
  const { data: recurring } = useRecurring()
  const { data: cycles } = useCardCycles()
  const { data: space } = useSpace()
  const queryClient = useQueryClient()
  const invalidateLedger = useInvalidateLedger()
  const running = useRef(false)

  useEffect(() => {
    if (!recurring || !cycles || !space || running.current) return
    const today = todayInSaoPaulo()

    const due = (r: Recurring) => {
      const cardCycles = r.payment_method === 'credit' ? cycles.get(r.account_id) : undefined
      if (r.payment_method === 'credit' && !cardCycles?.length) return []
      const schedule = {
        day: r.day,
        intervalMonths: r.interval_months,
        startsAt: dateToYearMonth(r.starts_at),
        generatedThrough: r.generated_through ? dateToYearMonth(r.generated_through) : null,
      }
      return pendingOccurrences(schedule, today).map((o) => ({
        recurring_id: r.id,
        recurring_period: yearMonthToDate(o.period),
        date: o.date,
        invoice_month: cardCycles ? yearMonthToDate(invoiceMonthOf(o.date, cardCycles)) : null,
      }))
    }

    const active = recurring.filter((r) => r.active && !r.archived_at)
    const personal: OccurrenceInput[] = active.filter((r) => !r.space_id).flatMap(due)
    // Shared ones wait until the space is complete (and only in my own space).
    const { me, partner } = space
    const shared = me && partner ? active.filter((r) => r.space_id === me.space_id).flatMap((r) => due(r).map((o) => ({ r, o }))) : []
    if (personal.length === 0 && shared.length === 0) return

    running.current = true
    const run = async () => {
      let created = personal.length > 0 ? await generateRecurring(personal) : 0
      for (const { r, o } of shared) {
        await saveSharedExpense({
          kind: 'expense',
          date: o.date,
          description: r.description,
          total: r.amount,
          paidBy: me!.user_id,
          shares: splitEvenly(r.amount, me!.user_id, partner!.user_id),
          categoryId: r.category_id,
          myAccountId: r.account_id,
          myInvoiceMonth: o.invoice_month ?? undefined,
          recurringId: r.id,
          recurringPeriod: o.recurring_period,
        })
        created++
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: recurringKey }),
        shared.length > 0 ? queryClient.invalidateQueries({ queryKey: moneyKey }) : null,
        created > 0 ? invalidateLedger() : null,
      ])
    }
    run()
      // Not critical: the next app open (or change) tries again.
      .catch(() => {})
      .finally(() => {
        running.current = false
      })
  }, [recurring, cycles, space, queryClient, invalidateLedger])
}
