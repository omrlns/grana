import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDateBR, todayInSaoPaulo } from '@/domain/calendar'
import { compareYearMonth, dateToYearMonth } from '@/domain/card-cycle'
import type { FinancialMonth } from '@/domain/financial-month'
import { occurrenceDate, occursIn } from '@/domain/recurring'
import { BudgetBar } from '@/features/budgets/BudgetBar'
import { useBudgetOverview } from '@/features/budgets/use-budget-overview'
import { InvoiceStatusBadge } from '@/features/invoices/InvoiceStatusBadge'
import { useCardOverviews } from '@/features/invoices/use-card-overviews'
import { useSharedExpenses, useSpace } from '@/features/money/api'
import { BalanceText } from '@/features/money/MoneyPage'
import { useRecurring } from '@/features/recurring/api'
import { balanceStatus, runningBalance } from '@/domain/shared-expenses'
import { cn } from '@/lib/utils'

/** Home summary card: a title value and a link to the detail screen. */
export function SummaryCard({
  label,
  value,
  to,
  linkLabel,
  children,
}: {
  label: ReactNode
  value?: ReactNode
  to: string
  linkLabel: string
  children?: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        {value !== undefined && <CardTitle>{value}</CardTitle>}
        <CardAction>
          <Button variant="ghost" size="sm" asChild>
            <Link to={to}>
              {linkLabel} <ArrowRight />
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      {children && <CardContent className="flex flex-col gap-3 text-sm">{children}</CardContent>}
    </Card>
  )
}

export function InvoicesCard() {
  const { data: cards } = useCardOverviews()
  if (cards.length === 0) return null
  return (
    <SummaryCard label="Faturas a pagar" to="/faturas" linkLabel="Faturas">
      {cards.map(({ card, toPay }) => (
        <Link key={card.id} to={`/faturas?cartao=${card.id}`} className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: card.color }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{card.name}</span>
            <span className="block text-xs text-muted-foreground">vence {formatDateBR(toPay.dueDate)}</span>
          </span>
          <InvoiceStatusBadge status={toPay.status} />
          <Money cents={toPay.status === 'paid' ? toPay.total : toPay.remaining} className="font-medium" />
        </Link>
      ))}
    </SummaryCard>
  )
}

export function BudgetsCard({ month }: { month: FinancialMonth }) {
  const { budgeted, totals, isLoading } = useBudgetOverview(month)
  if (isLoading) return null
  // The categories closest to (or past) their limit first.
  const top = [...budgeted].sort((a, b) => b.progress - a.progress).slice(0, 4)
  return (
    <SummaryCard
      label="Orçamento: saldo do mês"
      value={budgeted.length > 0 ? <Money cents={totals.balance} colored className="text-3xl font-semibold" /> : undefined}
      to="/orcamentos"
      linkLabel="Orçamentos"
    >
      {budgeted.length === 0 ? (
        <p className="text-muted-foreground">Defina quanto quer gastar por categoria.</p>
      ) : (
        top.map((b) => (
          <div key={b.category.id} className="flex flex-col gap-1">
            <div className="flex justify-between gap-2">
              <span className="truncate">{b.category.name}</span>
              <span className="text-muted-foreground">
                <Money cents={b.spent} /> de <Money cents={b.budget!.available} />
              </span>
            </div>
            <BudgetBar item={b} className="h-1.5" />
          </div>
        ))
      )}
    </SummaryCard>
  )
}

export function RecurringCard() {
  const { data: recurring = [], isLoading } = useRecurring()
  if (isLoading) return null
  const today = todayInSaoPaulo()
  const thisMonth = dateToYearMonth(today)
  // Only the ones with an occurrence this month (twice-a-year expenses show up in their months).
  const active = recurring.filter(
    (r) => r.active && !r.archived_at && occursIn({ startsAt: dateToYearMonth(r.starts_at), intervalMonths: r.interval_months }, thisMonth),
  )
  const total = active.reduce((sum, r) => sum + r.amount, 0)
  return (
    <SummaryCard
      label="Gastos fixos do mês"
      value={active.length > 0 ? <Money cents={total} className="text-3xl font-semibold" /> : undefined}
      to="/gastos-fixos"
      linkLabel="Gastos fixos"
    >
      {active.length === 0 ? (
        <p className="text-muted-foreground">
          {recurring.some((r) => r.active && !r.archived_at)
            ? 'Nenhum gasto fixo neste mês.'
            : 'Cadastre aluguel, contas e assinaturas para lançar sozinho.'}
        </p>
      ) : (
        active.slice(0, 5).map((r) => {
          const done = !!r.generated_through && compareYearMonth(dateToYearMonth(r.generated_through), thisMonth) >= 0
          return (
            <div key={r.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{r.description}</span>
              <span className="text-xs text-muted-foreground">
                {done ? 'lançado' : `dia ${formatDateBR(occurrenceDate(r.day, thisMonth)).slice(0, 5)}`}
              </span>
              <Money cents={r.amount} className="font-medium" />
            </div>
          )
        })
      )}
    </SummaryCard>
  )
}

export function MoneyCard() {
  const { data: space } = useSpace()
  const { data: entries } = useSharedExpenses(space?.partner ? space.me?.space_id : undefined)
  if (!space) return null
  if (!space.me) {
    if (space.receivedInvites.length === 0) return null
    return (
      <SummaryCard label="MÔNEY" to="/money" linkLabel="Ver convite">
        <p>{space.receivedInvites[0].invited_by_name} te convidou para dividir os gastos do casal.</p>
      </SummaryCard>
    )
  }
  if (!space.partner || !entries) return null
  const balance = runningBalance(entries, space.me.user_id).at(-1)?.balance ?? 0
  const status = balanceStatus(balance)
  return (
    <SummaryCard
      label="MÔNEY: saldo do casal"
      value={
        <Money
          cents={balance}
          signed
          className={cn(
            'text-3xl font-semibold',
            status === 'owed' && 'text-emerald-600 dark:text-emerald-400',
            status === 'owes' && 'text-red-600 dark:text-red-400',
          )}
        />
      }
      to="/money"
      linkLabel="MÔNEY"
    >
      <BalanceText balance={balance} partnerName={space.partner.display_name} />
    </SummaryCard>
  )
}
