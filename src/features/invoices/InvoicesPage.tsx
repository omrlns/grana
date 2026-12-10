import { ChevronLeft, ChevronRight, CreditCard, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { addMonths, formatDateBR, todayInSaoPaulo, type YearMonth } from '@/domain/calendar'
import { compareYearMonth, dateToYearMonth, formatInvoiceMonth, yearMonthToDate } from '@/domain/card-cycle'
import { summarizeInvoice } from '@/domain/invoices'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { amountText } from '@/features/transactions/form'
import { useQuickAdd } from '@/features/transactions/quick-add-context'
import { TransactionList } from '@/features/transactions/TransactionList'
import { useInvoiceTotals, useInvoiceTransactions } from './api'
import { InvoiceStatusBadge } from './InvoiceStatusBadge'
import { totalsFor, useCardOverviews, type CardOverview } from './use-card-overviews'

export function InvoicesPage() {
  const { data: cards, isLoading } = useCardOverviews()
  const [params, setParams] = useSearchParams()

  const selected = cards.find((c) => c.card.id === params.get('cartao')) ?? cards[0]

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Faturas" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (!selected) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Faturas" />
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <CreditCard className="size-8 text-muted-foreground" />
            <p className="text-muted-foreground">Nenhum cartão de crédito cadastrado.</p>
            <Button variant="outline" asChild>
              <Link to="/contas">
                <Plus />
                Cadastrar cartão
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Faturas" />
      {cards.length > 1 && (
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full flex-wrap"
          value={selected.card.id}
          onValueChange={(id) => id && setParams({ cartao: id }, { replace: true })}
        >
          {cards.map(({ card }) => (
            <ToggleGroupItem key={card.id} value={card.id} className="flex-1">
              {card.name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      {/* Remount per card so the month resets to that card's invoice to pay. */}
      <CardInvoices key={selected.card.id} overview={selected} />
    </div>
  )
}

function CardInvoices({ overview }: { overview: CardOverview }) {
  const { card, cycles, toPay, open } = overview
  const [month, setMonth] = useState<YearMonth>(toPay.month)
  const { data: totals } = useInvoiceTotals()
  const { data: transactions, isLoading } = useInvoiceTransactions(card.id, month)
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { openNew, openEdit } = useQuickAdd()

  const today = todayInSaoPaulo()
  const invoice = summarizeInvoice(cycles, month, totalsFor(totals, card.id, yearMonthToDate(month)), today)
  const payingAccount = accounts.find((a) => a.id === card.default_payment_account_id)

  const lookups = useMemo(
    () => ({
      accounts: new Map(accounts.map((a) => [a.id, a])),
      categories: new Map(categories.map((c) => [c.id, c])),
    }),
    [accounts, categories],
  )

  // Invoices after the open one that already have installments on them.
  const upcoming = (totals ?? [])
    .filter((t) => t.cardId === card.id && t.total > 0)
    .map((t) => summarizeInvoice(cycles, dateToYearMonth(t.invoiceMonth), t, today))
    .filter((s) => compareYearMonth(s.month, open.month) > 0)
    .sort((a, b) => compareYearMonth(a.month, b.month))

  function payInvoice() {
    openNew('transfer', {
      accountId: card.default_payment_account_id ?? '',
      toAccountId: card.id,
      invoiceMonth: yearMonthToDate(month),
      amount: invoice.remaining > 0 ? amountText(invoice.remaining) : '',
    })
  }

  return (
    <>
      <Card size="sm">
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" size="icon" aria-label="Fatura anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft />
            </Button>
            <div className="flex flex-col items-center gap-1 text-center">
              <p className="font-medium capitalize">Fatura de {formatInvoiceMonth(month)}</p>
              <InvoiceStatusBadge status={invoice.status} />
            </div>
            <Button variant="ghost" size="icon" aria-label="Próxima fatura" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight />
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Total</p>
              <Money cents={invoice.total} className="font-semibold" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Pago</p>
              <Money cents={invoice.paid} className="font-semibold text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Falta pagar</p>
              <Money cents={invoice.remaining} className="font-semibold" />
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-2 text-center text-xs">
            <div>
              <dt className="text-muted-foreground">Compras de</dt>
              <dd>{formatDateBR(invoice.periodStart)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Fecha em</dt>
              <dd>{formatDateBR(invoice.closingDate)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Vence em</dt>
              <dd className="font-medium">{formatDateBR(invoice.dueDate)}</dd>
            </div>
          </dl>

          {invoice.remaining > 0 && (
            <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">
                Saída de caixa: <Money cents={invoice.remaining} className="font-medium" /> em {formatDateBR(invoice.dueDate)}
                {payingAccount && <> da conta {payingAccount.name}</>}
              </p>
              <Button size="sm" onClick={payInvoice}>
                Pagar fatura
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : transactions?.length ? (
        <TransactionList transactions={transactions} lookups={lookups} onSelect={openEdit} />
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">Nenhum lançamento nesta fatura.</p>
      )}

      {upcoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Próximas faturas</h2>
          <div className="flex flex-col divide-y rounded-xl bg-card ring-1 ring-foreground/10">
            {upcoming.map((s) => (
              <button
                key={yearMonthToDate(s.month)}
                type="button"
                onClick={() => setMonth(s.month)}
                className="flex items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-muted/60"
              >
                <span>
                  <span className="block font-medium capitalize">{formatInvoiceMonth(s.month)}</span>
                  <span className="block text-xs text-muted-foreground">vence {formatDateBR(s.dueDate)}</span>
                </span>
                <Money cents={s.total} className="font-medium" />
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
