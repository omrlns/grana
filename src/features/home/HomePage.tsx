import { ArrowRight, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateBR } from '@/domain/calendar'
import { formatFinancialMonth } from '@/domain/financial-month'
import { summarize } from '@/domain/transactions'
import { isCard, useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/auth-context'
import { useCategories } from '@/features/categories/api'
import { InvoiceStatusBadge } from '@/features/invoices/InvoiceStatusBadge'
import { useCardOverviews } from '@/features/invoices/use-card-overviews'
import { useTransactions } from '@/features/transactions/api'
import { useQuickAdd } from '@/features/transactions/quick-add-context'
import { TransactionList } from '@/features/transactions/TransactionList'
import { useFinancialMonth } from '@/features/transactions/use-financial-month'

export function HomePage() {
  const { user } = useAuth()
  const name = user?.user_metadata.display_name as string | undefined
  const { month, range } = useFinancialMonth()
  const { data: accounts, isLoading: loadingAccounts } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: transactions, isLoading: loadingTransactions } = useTransactions(range)
  const { openNew, openEdit } = useQuickAdd()

  const { data: cards } = useCardOverviews()

  // Card balances are debt on invoices, not money in accounts.
  const active = accounts?.filter((a) => !a.archived_at && !isCard(a)) ?? []
  const total = active.reduce((sum, a) => sum + a.balance, 0)
  const totals = summarize(transactions ?? [])
  const lookups = useMemo(
    () => ({
      accounts: new Map((accounts ?? []).map((a) => [a.id, a])),
      categories: new Map(categories.map((c) => [c.id, c])),
    }),
    [accounts, categories],
  )

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{name ? `Olá, ${name}` : 'Olá'}</h1>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Saldo nas contas</CardDescription>
            <CardTitle>
              {loadingAccounts ? <Skeleton className="h-8 w-40" /> : <Money cents={total} colored className="text-3xl font-semibold" />}
            </CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/contas">
                  Contas <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {active.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: a.color }} />
                <span className="flex-1 truncate">{a.name}</span>
                <Money cents={a.balance} colored />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription className="capitalize">{formatFinancialMonth(month)}</CardDescription>
            <CardTitle>
              {loadingTransactions ? (
                <Skeleton className="h-8 w-40" />
              ) : (
                <Money cents={totals.net} colored signed className="text-3xl font-semibold" />
              )}
            </CardTitle>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/lancamentos">
                  Lançamentos <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Receitas</span>
              <Money cents={totals.income} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Despesas</span>
              <Money cents={totals.expense} className="text-red-600 dark:text-red-400" />
            </div>
          </CardContent>
        </Card>
      </div>

      {cards.length > 0 && (
        <Card>
          <CardHeader>
            <CardDescription>Faturas a pagar</CardDescription>
            <CardAction>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/faturas">
                  Faturas <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {cards.map(({ card, toPay }) => (
              <Link key={card.id} to={`/faturas?cartao=${card.id}`} className="flex items-center gap-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: card.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{card.name}</span>
                  <span className="block text-xs text-muted-foreground">vence {formatDateBR(toPay.dueDate)}</span>
                </span>
                <InvoiceStatusBadge status={toPay.status} />
                <Money cents={toPay.status === 'paid' ? toPay.total : toPay.remaining} className="font-medium" />
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Últimos lançamentos</h2>
          <Button variant="outline" size="sm" onClick={() => openNew()} className="hidden sm:inline-flex">
            <Plus />
            Novo lançamento
          </Button>
        </div>
        {transactions && transactions.length > 0 ? (
          <TransactionList transactions={transactions.slice(0, 8)} lookups={lookups} onSelect={openEdit} />
        ) : (
          !loadingTransactions && (
            <Card>
              <CardContent className="py-6 text-center text-sm text-muted-foreground">
                Nenhum lançamento neste mês. Toque em + para lançar.
              </CardContent>
            </Card>
          )
        )}
      </section>
    </div>
  )
}
