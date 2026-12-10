import { cn } from '@/lib/utils'
import type { CategoryBudget } from './use-budget-overview'

const barColor = {
  ok: 'bg-emerald-500',
  warning: 'bg-amber-500',
  over: 'bg-red-500',
} as const

/** Progress of spending against what's available (budget + carried balance); amber from 80%, red past 100%. */
export function BudgetBar({ item, className }: { item: Pick<CategoryBudget, 'alert' | 'progress'>; className?: string }) {
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full rounded-full transition-all', barColor[item.alert])} style={{ width: `${item.progress}%` }} />
    </div>
  )
}
