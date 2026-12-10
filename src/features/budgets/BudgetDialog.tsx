import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { formatFinancialMonth, type FinancialMonth } from '@/domain/financial-month'
import { parseBRL } from '@/domain/money'
import type { Category } from '@/features/categories/api'
import { amountText } from '@/features/transactions/form'
import { dbErrorMessage } from '@/lib/db-errors'
import { useSaveBudget } from './api'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  category?: Category
  /** Current budget amount, if any. */
  current?: number
  /** Financial month the new value starts in. */
  from: FinancialMonth
}

export function BudgetDialog({ open, onOpenChange, category, current, from }: Props) {
  const save = useSaveBudget()
  // The parent remounts this dialog per category (key), so the initial value is enough.
  const [value, setValue] = useState(current ? amountText(current) : '')
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amount = value.trim() === '' ? 0 : parseBRL(value)
    if (amount === null || amount < 0) return setError('Valor inválido')
    if (!category) return
    try {
      await save.mutateAsync({ categoryId: category.id, amount, from })
      toast.success(amount === 0 ? 'Orçamento removido.' : 'Orçamento salvo.')
      onOpenChange(false)
    } catch (err) {
      toast.error(dbErrorMessage(err as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Orçamento: {category?.name}</DialogTitle>
          <DialogDescription>
            Vale de {formatFinancialMonth(from)} em diante. Os meses anteriores mantêm o valor que tinham.
          </DialogDescription>
        </DialogHeader>
        <form id="budget-form" onSubmit={onSubmit} noValidate>
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="budget-amount">Valor mensal (R$)</FieldLabel>
            <Input
              id="budget-amount"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              autoFocus
              aria-invalid={!!error || undefined}
            />
            <FieldDescription>Deixe em branco ou 0 para não orçar mais esta categoria.</FieldDescription>
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="budget-form" disabled={save.isPending}>
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
