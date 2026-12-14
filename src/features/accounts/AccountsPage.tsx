import { Archive, ArchiveRestore, CreditCard, Landmark, MoreVertical, Pencil, Plus, Receipt, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { accountsTotal } from '@/domain/accounts'
import { formatDateBR } from '@/domain/calendar'
import { InvoiceStatusBadge } from '@/features/invoices/InvoiceStatusBadge'
import { useCardOverviews, type CardOverview } from '@/features/invoices/use-card-overviews'
import { dbErrorMessage } from '@/lib/db-errors'
import { AccountFormDialog } from './AccountFormDialog'
import { accountTypeLabels, isCard, isShared, useAccounts, useSetAccountArchived, type AccountWithBalance } from './api'
import { CardFormDialog } from './CardFormDialog'

export function AccountsPage() {
  const { data: accounts, isLoading } = useAccounts()
  const { data: cards } = useCardOverviews()
  const setArchived = useSetAccountArchived()
  const [editing, setEditing] = useState<AccountWithBalance | undefined>()
  const [accountFormOpen, setAccountFormOpen] = useState(false)
  const [cardFormOpen, setCardFormOpen] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  // Cards have their own section; the MÔNEY account lives on the MÔNEY screen.
  const active = accounts?.filter((a) => !a.archived_at && !isCard(a) && !isShared(a)) ?? []
  const archived = accounts?.filter((a) => a.archived_at && !isShared(a)) ?? []
  const total = accountsTotal(active)
  const setAside = active.filter((a) => !a.include_in_total).reduce((sum, a) => sum + a.balance, 0)
  const hasSetAside = active.some((a) => !a.include_in_total)

  function openAccountForm(account?: AccountWithBalance) {
    setEditing(account)
    setAccountFormOpen(true)
  }

  function openCardForm(card?: AccountWithBalance) {
    setEditing(card)
    setCardFormOpen(true)
  }

  const edit = (a: AccountWithBalance) => (isCard(a) ? openCardForm(a) : openAccountForm(a))

  async function toggleArchived(account: AccountWithBalance) {
    const archive = !account.archived_at
    try {
      await setArchived.mutateAsync({ id: account.id, archived: archive })
      toast.success(archive ? 'Arquivado.' : 'Restaurado.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Contas e cartões"
        description="Onde o seu dinheiro está"
        actions={
          <>
            <Button variant="outline" onClick={() => openCardForm()}>
              <CreditCard />
              Novo cartão
            </Button>
            <Button onClick={() => openAccountForm()}>
              <Plus />
              Nova conta
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-normal text-muted-foreground">Saldo nas contas</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-8 w-40" /> : <Money cents={total} colored className="text-3xl font-semibold" />}
          {hasSetAside && (
            <p className="mt-1 text-sm text-muted-foreground">
              + <Money cents={setAside} /> guardados fora do total
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {isLoading && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-20" />)}
        {active.map((account) => (
          <AccountCard key={account.id} account={account} onEdit={() => edit(account)} onToggleArchived={() => toggleArchived(account)} />
        ))}
      </div>

      {cards.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-medium">Cartões de crédito</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {cards.map((overview) => (
              <CreditCardCard
                key={overview.card.id}
                overview={overview}
                onEdit={() => openCardForm(overview.card)}
                onToggleArchived={() => toggleArchived(overview.card)}
              />
            ))}
          </div>
        </section>
      )}

      {archived.length > 0 && (
        <div className="flex flex-col gap-3">
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Ocultar arquivados' : `Ver arquivados (${archived.length})`}
          </Button>
          {showArchived && (
            <div className="grid gap-3 opacity-70 sm:grid-cols-2">
              {archived.map((account) => (
                <AccountCard key={account.id} account={account} onEdit={() => edit(account)} onToggleArchived={() => toggleArchived(account)} />
              ))}
            </div>
          )}
        </div>
      )}

      <AccountFormDialog open={accountFormOpen} onOpenChange={setAccountFormOpen} account={editing} />
      <CardFormDialog open={cardFormOpen} onOpenChange={setCardFormOpen} card={editing} />
    </div>
  )
}

function ActionsMenu({ label, archived, onEdit, onToggleArchived, children }: {
  label: string
  archived: boolean
  onEdit: () => void
  onToggleArchived: () => void
  children?: React.ReactNode
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${label}`}>
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <Pencil />
          Editar
        </DropdownMenuItem>
        {children}
        <DropdownMenuItem onSelect={onToggleArchived}>
          {archived ? <ArchiveRestore /> : <Archive />}
          {archived ? 'Restaurar' : 'Arquivar'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AccountCard({
  account,
  onEdit,
  onToggleArchived,
}: {
  account: AccountWithBalance
  onEdit: () => void
  onToggleArchived: () => void
}) {
  const Icon = account.type === 'wallet' ? Wallet : account.type === 'credit_card' ? CreditCard : Landmark
  return (
    <Card size="sm">
      <CardContent className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: account.color }}>
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{account.name}</p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{accountTypeLabels[account.type]}</span>
            {account.archived_at && <Badge variant="secondary">Arquivada</Badge>}
            {!account.include_in_total && <Badge variant="outline">Fora do total</Badge>}
          </div>
        </div>
        <Money cents={account.balance} colored className="font-semibold" />
        <ActionsMenu label={account.name} archived={!!account.archived_at} onEdit={onEdit} onToggleArchived={onToggleArchived} />
      </CardContent>
    </Card>
  )
}

function CreditCardCard({
  overview,
  onEdit,
  onToggleArchived,
}: {
  overview: CardOverview
  onEdit: () => void
  onToggleArchived: () => void
}) {
  const { card, used, available, toPay } = overview
  const usedPct = card.credit_limit ? Math.min((used / card.credit_limit) * 100, 100) : 0

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: card.color }}>
            <CreditCard className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{card.name}</p>
            <p className="text-xs text-muted-foreground">
              Fatura: <Money cents={toPay.total} /> · vence {formatDateBR(toPay.dueDate)}
            </p>
          </div>
          <InvoiceStatusBadge status={toPay.status} />
          <ActionsMenu label={card.name} archived={false} onEdit={onEdit} onToggleArchived={onToggleArchived}>
            <DropdownMenuItem asChild>
              <Link to={`/faturas?cartao=${card.id}`}>
                <Receipt />
                Ver faturas
              </Link>
            </DropdownMenuItem>
          </ActionsMenu>
        </div>
        {card.credit_limit != null && available != null && (
          <div className="flex flex-col gap-1">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ width: `${usedPct}%`, backgroundColor: card.color }} />
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                Usado <Money cents={used} />
              </span>
              <span>
                Disponível <Money cents={available} colored />
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
