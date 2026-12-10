import { PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { Money } from '@/components/Money'
import { MonthPicker } from '@/components/MonthPicker'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { todayInSaoPaulo } from '@/domain/calendar'
import { compareYearMonth } from '@/domain/card-cycle'
import { financialMonthOf } from '@/domain/financial-month'
import type { Category } from '@/features/categories/api'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import { useFinancialMonth } from '@/features/transactions/use-financial-month'
import { BudgetBar } from './BudgetBar'
import { BudgetDialog } from './BudgetDialog'
import { useBudgetOverview, type CategoryBudget } from './use-budget-overview'

export function BudgetsPage() {
  const { month, setMonth, range, startDay } = useFinancialMonth()
  const { budgeted, unbudgeted, totals, isLoading } = useBudgetOverview(month)
  const [editing, setEditing] = useState<{ category: Category; current?: number } | null>(null)

  // Budget changes apply from the current month on; past months are read-only (rule 5).
  const currentMonth = financialMonthOf(todayInSaoPaulo(), startDay)
  const editable = compareYearMonth(month, currentMonth) >= 0

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Orçamentos" description="O que sobra ou falta passa para o mês seguinte" />

      <Card size="sm">
        <CardContent className="flex flex-col gap-4">
          <MonthPicker value={month} onChange={setMonth} range={range} />
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Disponível</p>
              <Money cents={totals.available} className="font-semibold" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Gasto</p>
              <Money cents={totals.spent} className="font-semibold text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Saldo</p>
              <Money cents={totals.balance} colored className="font-semibold" />
            </div>
          </div>
        </CardContent>
      </Card>

      {!editable && (
        <p className="text-center text-xs text-muted-foreground">Meses passados não podem ser alterados.</p>
      )}

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (
        <>
          {budgeted.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
                <PiggyBank className="size-8 text-muted-foreground" />
                <p className="text-muted-foreground">Nenhum orçamento neste mês. Defina um valor para as categorias abaixo.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {budgeted.map((b) => (
                <BudgetCard
                  key={b.category.id}
                  item={b}
                  onEdit={editable ? () => setEditing({ category: b.category, current: b.budget!.budget }) : undefined}
                />
              ))}
            </div>
          )}

          {unbudgeted.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-medium">Sem orçamento</h2>
              <div className="flex flex-col divide-y rounded-xl bg-card ring-1 ring-foreground/10">
                {unbudgeted.map(({ category, spent }) => (
                  <div key={category.id} className="flex items-center gap-3 px-3 py-2">
                    <CategoryIcon icon={category.icon} color={category.color} className="size-8" />
                    <span className="min-w-0 flex-1 truncate">{category.name}</span>
                    {spent > 0 && <Money cents={spent} className="text-sm text-muted-foreground" />}
                    {editable && (
                      <Button variant="outline" size="sm" onClick={() => setEditing({ category })}>
                        Definir
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <BudgetDialog
        key={editing?.category.id ?? "none"}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        category={editing?.category}
        current={editing?.current}
        from={month}
      />
    </div>
  )
}

function BudgetCard({ item, onEdit }: { item: CategoryBudget; onEdit?: () => void }) {
  const { category, budget, spent } = item
  const b = budget!
  const content = (
    <CardContent className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <CategoryIcon icon={category.icon} color={category.color} className="size-8" />
        <span className="min-w-0 flex-1 truncate font-medium">{category.name}</span>
        <Money cents={b.balance} colored className="font-semibold" />
      </div>
      <BudgetBar item={item} />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          Gasto <Money cents={spent} /> de <Money cents={b.available} />
        </span>
        <span>
          Orçado <Money cents={b.budget} />
          {b.carried !== 0 && (
            <>
              {' '}
              {b.carried > 0 ? '+' : '−'} <Money cents={Math.abs(b.carried)} /> do mês anterior
            </>
          )}
        </span>
      </div>
    </CardContent>
  )
  return (
    <Card size="sm">
      {onEdit ? (
        <button type="button" onClick={onEdit} className="text-left transition hover:bg-muted/40">
          {content}
        </button>
      ) : (
        content
      )}
    </Card>
  )
}
