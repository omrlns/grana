import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatFinancialMonth, shiftFinancialMonth, type FinancialMonth } from '@/domain/financial-month'
import { formatDateBR } from '@/domain/calendar'

type MonthPickerProps = {
  value: FinancialMonth
  onChange: (fm: FinancialMonth) => void
  range: { start: string; end: string }
}

export function MonthPicker({ value, onChange, range }: MonthPickerProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => onChange(shiftFinancialMonth(value, -1))}>
        <ChevronLeft />
      </Button>
      <div className="text-center">
        <p className="font-medium capitalize">{formatFinancialMonth(value)}</p>
        <p className="text-xs text-muted-foreground">
          {formatDateBR(range.start)} a {formatDateBR(range.end)}
        </p>
      </div>
      <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => onChange(shiftFinancialMonth(value, 1))}>
        <ChevronRight />
      </Button>
    </div>
  )
}
