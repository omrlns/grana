import { useState } from 'react'
import { todayInSaoPaulo } from '@/domain/calendar'
import { financialMonthOf, financialMonthRange, type FinancialMonth } from '@/domain/financial-month'
import { useStartDay } from '@/features/profile/api'

/** Selected financial month (defaults to the current one) and its date range. */
export function useFinancialMonth() {
  const startDay = useStartDay()
  const [selected, setSelected] = useState<FinancialMonth | null>(null)
  const month = selected ?? financialMonthOf(todayInSaoPaulo(), startDay)
  return { month, setMonth: setSelected, range: financialMonthRange(month, startDay), startDay }
}
