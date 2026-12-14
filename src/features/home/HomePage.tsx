import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { Money } from '@/components/Money'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { accountsTotal, countsInTotal } from '@/domain/accounts'
import { formatFinancialMonth } from '@/domain/financial-month'
import { summarize } from '@/domain/transactions'
import { isCard, isShared, useAccounts } from '@/features/accounts/api'
import { useAuth } from '@/features/auth/auth-context'
import { useCategories } from '@/features/categories/api'
import { useTransactions } from '@/features/transactions/api'
import { useQuickAdd } from '@/features/transactions/quick-add-context'
import { TransactionList } from '@/features/transactions/TransactionList'
import { useFinancialMonth } from '@/features/transactions/use-financial-month'
import { BudgetsCard, InvoicesCard, MoneyCard, RecurringCard, SummaryCard } from './HomeCards'

export function HomePage() {
  const { user } = useAuth()
  const name = user?.user_metadata.display_name as string | undefined
  const { month, range } = useFinancialMonth()
  const { data: accounts, isLoading: loadingAccounts } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: transactions, isLoading: loadingTransactions } = useTransactions(range)
  const { openNew, openEdit } = useQuickAdd()

  // Only checking accounts and wallets the user didn't set aside (see countsInTotal).
  const open = accounts?.filter((a) => !a.archived_at) ?? []
  const active = open.filter(countsInTotal)
  const total = accountsTotal(open)
  const setAside = open.filter((a) => !isCard(a) && !isShared(a) && !a.include_in_total)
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
        <SummaryCard
          label="Saldo nas contas"
          value={loadingAccounts ? <Skeleton className="h-8 w-40" /> : <Money cents={total} colored className="text-3xl font-semibold" />}
          to="/contas"
          linkLabel="Contas"
        >
          {active.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: a.color }} />
              <span className="flex-1 truncate">{a.name}</span>
              <Money cents={a.balance} colored />
            </div>
          ))}
          {setAside.length > 0 && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <span className="flex-1 truncate">Fora do total ({setAside.map((a) => a.name).join(', ')})</span>
              <Money cents={setAside.reduce((sum, a) => sum + a.balance, 0)} />
            </div>
          )}
        </SummaryCard>

        <SummaryCard
          label={<span className="capitalize">{formatFinancialMonth(month)}</span>}
          value={
            loadingTransactions ? (
              <Skeleton className="h-8 w-40" />
            ) : (
              <Money cents={totals.net} colored signed className="text-3xl font-semibold" />
            )
          }
          to="/lancamentos"
          linkLabel="Lançamentos"
        >
          <div className="flex justify-between">
            <span className="text-muted-foreground">Receitas</span>
            <Money cents={totals.income} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Despesas</span>
            <Money cents={totals.expense} className="text-red-600 dark:text-red-400" />
          </div>
        </SummaryCard>

        <BudgetsCard month={month} />
        <MoneyCard />
        <InvoicesCard />
        <RecurringCard />
      </div>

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
