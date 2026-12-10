import { formatBRL, type Cents } from '@/domain/money'
import { cn } from '@/lib/utils'

type MoneyProps = {
  cents: Cents
  /** Color positive green and negative red. */
  colored?: boolean
  /** Prefix positive values with "+". */
  signed?: boolean
  className?: string
}

export function Money({ cents, colored, signed, className }: MoneyProps) {
  const text = formatBRL(cents)
  return (
    <span
      className={cn(
        'tabular-nums',
        colored && cents > 0 && 'text-emerald-600 dark:text-emerald-400',
        colored && cents < 0 && 'text-red-600 dark:text-red-400',
        className,
      )}
    >
      {signed && cents > 0 ? `+${text}` : text}
    </span>
  )
}
