import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Money } from '@/components/Money'
import { MonthPicker } from '@/components/MonthPicker'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { summarize } from '@/domain/transactions'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { transactionTypeLabels, useTransactions } from './api'
import { useQuickAdd } from './quick-add-context'
import { TransactionList } from './TransactionList'
import { useFinancialMonth } from './use-financial-month'

export function TransactionsPage() {
  const { month, setMonth, range } = useFinancialMonth()
  const { data: transactions, isLoading } = useTransactions(range)
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { openNew, openEdit } = useQuickAdd()

  const [typeFilter, setTypeFilter] = useState('')
  const [accountFilter, setAccountFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [search, setSearch] = useState('')

  const lookups = useMemo(
    () => ({
      accounts: new Map(accounts.map((a) => [a.id, a])),
      categories: new Map(categories.map((c) => [c.id, c])),
    }),
    [accounts, categories],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR')
    return (transactions ?? []).filter((tx) => {
      if (typeFilter && tx.type !== typeFilter) return false
      if (accountFilter && tx.account_id !== accountFilter && tx.to_account_id !== accountFilter) return false
      if (categoryFilter && tx.category_id !== categoryFilter) return false
      if (q) {
        const category = tx.category_id ? lookups.categories.get(tx.category_id)?.name : ''
        if (!`${tx.description} ${category}`.toLocaleLowerCase('pt-BR').includes(q)) return false
      }
      return true
    })
  }, [transactions, typeFilter, accountFilter, categoryFilter, search, lookups])

  const totals = summarize(filtered)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Lançamentos"
        actions={
          <Button onClick={() => openNew()} className="hidden sm:inline-flex">
            <Plus />
            Novo lançamento
          </Button>
        }
      />

      <Card size="sm">
        <CardContent className="flex flex-col gap-4">
          <MonthPicker value={month} onChange={setMonth} range={range} />
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Receitas</p>
              <Money cents={totals.income} className="font-semibold text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Despesas</p>
              <Money cents={totals.expense} className="font-semibold text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Resultado</p>
              <Money cents={totals.net} colored className="font-semibold" />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar" aria-label="Buscar" className="pl-8" />
        </div>
        <NativeSelect value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Tipo">
          <NativeSelectOption value="">Todos os tipos</NativeSelectOption>
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <NativeSelectOption key={t} value={t}>
              {transactionTypeLabels[t]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)} aria-label="Conta">
          <NativeSelectOption value="">Todas as contas</NativeSelectOption>
          {accounts.map((a) => (
            <NativeSelectOption key={a.id} value={a.id}>
              {a.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Categoria" className="col-span-2 sm:col-span-1">
          <NativeSelectOption value="">Todas as categorias</NativeSelectOption>
          {categories.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.name} ({c.kind === 'expense' ? 'despesa' : 'receita'})
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-muted-foreground">
              {transactions?.length ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento neste mês.'}
            </p>
            <Button variant="outline" onClick={() => openNew()}>
              <Plus />
              Lançar agora
            </Button>
          </CardContent>
        </Card>
      ) : (
        <TransactionList transactions={filtered} lookups={lookups} onSelect={openEdit} />
      )}
    </div>
  )
}
