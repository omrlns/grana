import { CircleStop, MoreVertical, Pause, Pencil, Play, Plus, Repeat } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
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
import { todayInSaoPaulo } from '@/domain/calendar'
import { formatInvoiceMonth } from '@/domain/card-cycle'
import { monthlyRecurringTotal } from '@/domain/recurring'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { CategoryIcon } from '@/features/categories/CategoryIcon'
import { paymentMethodLabels } from '@/features/transactions/api'
import { dbErrorMessage } from '@/lib/db-errors'
import { intervalLabels, upcomingMonth, useRecurring, useSetRecurringState, type Recurring } from './api'
import { RecurringFormDialog } from './RecurringFormDialog'

export function RecurringPage() {
  const { data: recurring = [], isLoading } = useRecurring()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const setState = useSetRecurringState()
  const [editing, setEditing] = useState<Recurring | undefined>()
  const [formOpen, setFormOpen] = useState(false)
  const [ending, setEnding] = useState<Recurring | undefined>()
  const [showEnded, setShowEnded] = useState(false)

  const current = recurring.filter((r) => !r.archived_at)
  const ended = recurring.filter((r) => r.archived_at)
  const total = monthlyRecurringTotal(
    recurring.map((r) => ({ amount: r.amount, active: r.active, archived: !!r.archived_at, intervalMonths: r.interval_months })),
  )
  const hasSpaced = current.some((r) => r.interval_months > 1)
  const today = todayInSaoPaulo()
  const accountName = new Map(accounts.map((a) => [a.id, a.name]))
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  function openForm(r?: Recurring) {
    setEditing(r)
    setFormOpen(true)
  }

  async function change(r: Recurring, action: 'pause' | 'resume' | 'end') {
    try {
      await setState.mutateAsync({ recurring: r, action })
      toast.success(action === 'pause' ? 'Gasto fixo pausado.' : action === 'resume' ? 'Gasto fixo retomado.' : 'Gasto fixo encerrado.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  function row(r: Recurring) {
    const category = categoryById.get(r.category_id)
    return (
      <Card key={r.id} size="sm" className={r.archived_at || !r.active ? 'opacity-70' : undefined}>
        <CardContent className="flex items-center gap-3">
          <CategoryIcon icon={category?.icon ?? 'circle'} color={category?.color ?? '#64748b'} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{r.description}</p>
            <p className="truncate text-xs text-muted-foreground">
              Dia {r.day}
              {r.interval_months > 1 && ` · ${intervalLabels[r.interval_months].toLowerCase()}`}
              {r.interval_months > 1 && r.active && !r.archived_at && ` · próximo em ${formatInvoiceMonth(upcomingMonth(r, today))}`} ·{' '}
              {accountName.get(r.account_id) ?? '?'} · {paymentMethodLabels[r.payment_method]}
            </p>
          </div>
          {r.space_id && <Badge variant="outline">MÔNEY</Badge>}
          {r.archived_at ? (
            <Badge variant="secondary">Encerrado</Badge>
          ) : (
            !r.active && <Badge variant="secondary">Pausado</Badge>
          )}
          <Money cents={r.amount} className="font-semibold" />
          {!r.archived_at && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Ações de ${r.description}`}>
                  <MoreVertical />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => openForm(r)}>
                  <Pencil />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => change(r, r.active ? 'pause' : 'resume')}>
                  {r.active ? <Pause /> : <Play />}
                  {r.active ? 'Pausar' : 'Retomar'}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setEnding(r)}>
                  <CircleStop />
                  Encerrar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Gastos fixos"
        description="Lançados sozinhos no dia escolhido"
        actions={
          <Button onClick={() => openForm()}>
            <Plus />
            Novo gasto fixo
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-normal text-muted-foreground">Total fixo mensal</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? <Skeleton className="h-8 w-40" /> : <Money cents={total} className="text-3xl font-semibold" />}
          {hasSpaced && <p className="mt-1 text-xs text-muted-foreground">Gastos que não são mensais entram pela média por mês.</p>}
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : current.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Repeat className="size-8 text-muted-foreground" />
            <p className="text-muted-foreground">Nenhum gasto fixo. Cadastre aluguel, internet, assinaturas…</p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">{current.map(row)}</div>
      )}

      {ended.length > 0 && (
        <div className="flex flex-col gap-2">
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowEnded((v) => !v)}>
            {showEnded ? 'Ocultar encerrados' : `Ver encerrados (${ended.length})`}
          </Button>
          {showEnded && ended.map(row)}
        </div>
      )}

      <RecurringFormDialog open={formOpen} onOpenChange={setFormOpen} recurring={editing} />

      <AlertDialog open={!!ending} onOpenChange={(open) => !open && setEnding(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar “{ending?.description}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Ele deixa de ser lançado nos próximos meses. Os lançamentos já criados continuam onde estão.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (ending) void change(ending, 'end')
                setEnding(undefined)
              }}
            >
              Encerrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
