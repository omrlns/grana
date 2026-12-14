import { ArrowLeftRight } from 'lucide-react'
import { Money } from '@/components/Money'
import { formatDayMonthBR, todayInSaoPaulo } from '@/domain/calendar'
import type { Account } from '@/features/accounts/api'
import type { Category } from '@/features/categories/api'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import { dateToYearMonth, formatInvoiceMonth } from '@/domain/card-cycle'
import { competenceDate } from '@/domain/transactions'
import { paymentMethodLabels, type Transaction } from './api'

type Lookups = {
  accounts: Map<string, Account>
  categories: Map<string, Category>
}

export function TransactionList({
  transactions,
  lookups,
  onSelect,
}: {
  transactions: Transaction[]
  lookups: Lookups
  onSelect: (tx: Transaction) => void
}) {
  const groups = new Map<string, Transaction[]>()
  for (const tx of transactions) groups.set(tx.date, [...(groups.get(tx.date) ?? []), tx])
  const today = todayInSaoPaulo()

  return (
    <div className="flex flex-col gap-4">
      {[...groups].map(([date, txs]) => (
        <section key={date} className="flex flex-col gap-1">
          <h3 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {date === today ? 'Hoje' : formatDayMonthBR(date)}
          </h3>
          <div className="flex flex-col divide-y rounded-xl bg-card ring-1 ring-foreground/10">
            {txs.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} lookups={lookups} onSelect={() => onSelect(tx)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function TransactionRow({ tx, lookups, onSelect }: { tx: Transaction; lookups: Lookups; onSelect: () => void }) {
  const account = lookups.accounts.get(tx.account_id)
  const category = tx.category_id ? lookups.categories.get(tx.category_id) : undefined

  let title: string
  let subtitle: string
  if (tx.type === 'transfer') {
    const to = tx.to_account_id ? lookups.accounts.get(tx.to_account_id) : undefined
    if (tx.invoice_month && to?.type === 'credit_card') {
      title = tx.description || `Fatura ${to?.name ?? ''}`.trim()
      subtitle = `${account?.name ?? '?'} → fatura de ${formatInvoiceMonth(dateToYearMonth(tx.invoice_month))}`
    } else {
      title = tx.description || 'Transferência'
      subtitle = `${account?.name ?? '?'} → ${to?.name ?? '?'}`
    }
  } else {
    title = tx.description || category?.name || 'Sem descrição'
    if (tx.installment_count && tx.installment_count > 1) title += ` (${tx.installment_number}/${tx.installment_count})`
    // A card purchase counts in its invoice month, which may differ from its date (rule 2).
    const competence = competenceDate(tx)
    const parts = [
      competence !== tx.date ? `fatura de ${formatInvoiceMonth(dateToYearMonth(competence))}` : undefined,
      tx.recurring_id ? 'Fixo' : undefined,
      tx.description ? category?.name : undefined,
      account?.name,
      tx.payment_method && paymentMethodLabels[tx.payment_method],
    ]
    subtitle = parts.filter(Boolean).join(' · ')
  }

  const cents = tx.type === 'expense' ? -tx.amount : tx.amount

  return (
    <button type="button" onClick={onSelect} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-muted/60">
      {tx.type === 'transfer' ? (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <ArrowLeftRight className="size-4" />
        </span>
      ) : (
        <CategoryIcon icon={category?.icon ?? 'circle'} color={category?.color ?? '#64748b'} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
      </span>
      {tx.type === 'transfer' ? (
        <Money cents={tx.amount} className="text-muted-foreground" />
      ) : (
        <Money cents={cents} colored signed className="font-medium" />
      )}
    </button>
  )
}
