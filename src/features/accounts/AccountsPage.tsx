import { Archive, ArchiveRestore, Landmark, MoreVertical, Pencil, Plus, Wallet } from 'lucide-react'
import { useState } from 'react'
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
import { dbErrorMessage } from '@/lib/db-errors'
import { AccountFormDialog } from './AccountFormDialog'
import { accountTypeLabels, useAccounts, useSetAccountArchived, type AccountWithBalance } from './api'

export function AccountsPage() {
  const { data: accounts, isLoading } = useAccounts()
  const setArchived = useSetAccountArchived()
  const [editing, setEditing] = useState<AccountWithBalance | undefined>()
  const [formOpen, setFormOpen] = useState(false)
  const [showArchived, setShowArchived] = useState(false)

  const active = accounts?.filter((a) => !a.archived_at) ?? []
  const archived = accounts?.filter((a) => a.archived_at) ?? []
  const total = active.reduce((sum, a) => sum + a.balance, 0)

  function openForm(account?: AccountWithBalance) {
    setEditing(account)
    setFormOpen(true)
  }

  async function toggleArchived(account: AccountWithBalance) {
    const archive = !account.archived_at
    try {
      await setArchived.mutateAsync({ id: account.id, archived: archive })
      toast.success(archive ? 'Conta arquivada.' : 'Conta restaurada.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Contas"
        description="Onde o seu dinheiro está"
        actions={
          <Button onClick={() => openForm()}>
            <Plus />
            Nova conta
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-normal text-muted-foreground">Saldo total</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-8 w-40" /> : <Money cents={total} colored className="text-3xl font-semibold" />}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2">
        {isLoading && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-20" />)}
        {active.map((account) => (
          <AccountCard key={account.id} account={account} onEdit={() => openForm(account)} onToggleArchived={() => toggleArchived(account)} />
        ))}
      </div>

      {archived.length > 0 && (
        <div className="flex flex-col gap-3">
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Ocultar arquivadas' : `Ver arquivadas (${archived.length})`}
          </Button>
          {showArchived && (
            <div className="grid gap-3 opacity-70 sm:grid-cols-2">
              {archived.map((account) => (
                <AccountCard key={account.id} account={account} onEdit={() => openForm(account)} onToggleArchived={() => toggleArchived(account)} />
              ))}
            </div>
          )}
        </div>
      )}

      <AccountFormDialog open={formOpen} onOpenChange={setFormOpen} account={editing} />
    </div>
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
  const Icon = account.type === 'wallet' ? Wallet : Landmark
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
          </div>
        </div>
        <Money cents={account.balance} colored className="font-semibold" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${account.name}`}>
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil />
              Editar
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onToggleArchived}>
              {account.archived_at ? <ArchiveRestore /> : <Archive />}
              {account.archived_at ? 'Restaurar' : 'Arquivar'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardContent>
    </Card>
  )
}
