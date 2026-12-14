import { ArrowLeftRight, HeartHandshake, Plus, Settings2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Money } from '@/components/Money'
import { PageHeader } from '@/components/PageHeader'
import { SelectField } from '@/components/SelectField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { NativeSelectOption } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateBR, formatDayMonthBR } from '@/domain/calendar'
import { balanceStatus, runningBalance, type BalanceRow, type SharedKind } from '@/domain/shared-expenses'
import { useActiveAccounts } from '@/features/accounts/api'
import { dbErrorMessage } from '@/lib/db-errors'
import { cn } from '@/lib/utils'
import { useSharedExpenses, useSpace, useUpdateMember, type SharedExpense, type SpaceMember } from './api'
import { CreateSpaceCard, InvitePartnerCard, ReceivedInviteCard } from './MoneySetup'
import { SharedExpenseDialog } from './SharedExpenseDialog'

export function MoneyPage() {
  const { data: space, isLoading } = useSpace()

  if (isLoading || !space) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="MÔNEY" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (!space.me) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="MÔNEY" description="Gastos do casal" />
        {space.receivedInvites.map((invite) => (
          <ReceivedInviteCard key={invite.id} invite={invite} />
        ))}
        {space.receivedInvites.length === 0 && <CreateSpaceCard />}
      </div>
    )
  }

  if (!space.partner) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="MÔNEY" description="Gastos do casal" />
        <InvitePartnerCard sentInvite={space.sentInvite} />
        <MemberSettings me={space.me} />
      </div>
    )
  }

  return <SpaceView me={space.me} partner={space.partner} />
}

/** "Ana te deve R$ 50,00" / "Você deve R$ 50,00 para Ana" / "Vocês estão quites". */
export function BalanceText({ balance, partnerName, className }: { balance: number; partnerName: string; className?: string }) {
  const status = balanceStatus(balance)
  if (status === 'even') return <span className={className}>Vocês estão quites</span>
  return (
    <span className={className}>
      {status === 'owed' ? `${partnerName} te deve ` : 'Você deve '}
      <Money cents={Math.abs(balance)} className="font-semibold" />
      {status === 'owes' && ` para ${partnerName}`}
    </span>
  )
}

function SpaceView({ me, partner }: { me: SpaceMember; partner: SpaceMember }) {
  const { data: entries = [], isLoading } = useSharedExpenses(me.space_id)
  const [dialog, setDialog] = useState<{ entry?: SharedExpense; kind: SharedKind } | null>(null)
  const [showSettings, setShowSettings] = useState(false)

  // Newest first, each row with the balance after it (from my point of view).
  const rows = useMemo(() => runningBalance(entries, me.user_id).reverse(), [entries, me.user_id])
  const balance = rows[0]?.balance ?? 0
  const status = balanceStatus(balance)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="MÔNEY"
        description={`Você e ${partner.display_name}`}
        actions={
          <Button variant="ghost" size="icon" aria-label="Configurações do MÔNEY" onClick={() => setShowSettings((v) => !v)}>
            <Settings2 />
          </Button>
        }
      />

      {showSettings && <MemberSettings me={me} />}

      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-2 text-center">
          <p className="text-sm text-muted-foreground">Saldo</p>
          {isLoading ? (
            <Skeleton className="h-10 w-40" />
          ) : (
            <Money
              cents={balance}
              signed
              className={cn(
                'text-4xl font-semibold',
                status === 'owed' && 'text-emerald-600 dark:text-emerald-400',
                status === 'owes' && 'text-red-600 dark:text-red-400',
              )}
            />
          )}
          <BalanceText balance={balance} partnerName={partner.display_name} className="text-sm" />
          <div className="flex gap-2">
            <Button onClick={() => setDialog({ kind: 'expense' })}>
              <Plus />
              Gasto do casal
            </Button>
            <Button variant="outline" onClick={() => setDialog({ kind: 'settlement' })}>
              <ArrowLeftRight />
              Acerto
            </Button>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
            <HeartHandshake className="size-8 text-muted-foreground" />
            <p className="text-muted-foreground">Nenhum gasto do casal ainda.</p>
          </CardContent>
        </Card>
      ) : (
        <History rows={rows} me={me} partner={partner} onSelect={(entry) => setDialog({ entry, kind: entry.kind })} />
      )}

      <SharedExpenseDialog
        open={!!dialog}
        onOpenChange={(open) => !open && setDialog(null)}
        me={me}
        partner={partner}
        entry={dialog?.entry}
        initialKind={dialog?.kind}
      />
    </div>
  )
}

function History({
  rows,
  me,
  partner,
  onSelect,
}: {
  rows: BalanceRow<SharedExpense>[]
  me: SpaceMember
  partner: SpaceMember
  onSelect: (entry: SharedExpense) => void
}) {
  const payerName = (id: string) => (id === me.user_id ? 'Eu' : partner.display_name)
  const title = (e: SharedExpense) =>
    e.kind === 'settlement'
      ? e.description || (e.paidBy === me.user_id ? `Acerto para ${partner.display_name}` : `Acerto de ${partner.display_name}`)
      : e.description || e.categoryName || 'Gasto'

  return (
    <>
      {/* Phones: a list, with who paid as a colored initial at the start of each row. */}
      <div className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 sm:hidden">
        {rows.map(({ entry, myShare, balance }) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelect(entry)}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition hover:bg-muted/60"
          >
            <PayerBadge entry={entry} me={me} partner={partner} />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">
                {formatDateBR(entry.date).slice(0, 5)}
              </p>
              {/* Cut with "…" when it doesn't fit. */}
              <p className="truncate font-medium">{title(entry)}</p>
            </div>
            {/* Fixed widths keep the columns aligned from row to row. */}
            <div className="w-[4.5rem] shrink-0 text-center">
              <p className="text-[10px] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">total</p>
              <p className="font-semibold whitespace-nowrap">
                <Money cents={entry.total} />
              </p>
            </div>
            <div className="w-[4.5rem] shrink-0 text-center">
              <p className="text-[10px] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">minha parte</p>
              <p className="font-medium whitespace-nowrap">{entry.kind === 'expense' ? <Money cents={myShare} /> : '—'}</p>
            </div>
            <div className="w-[4.5rem] shrink-0 text-center">
              <p className="text-[10px] font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">saldo</p>
              <p className="font-medium whitespace-nowrap">
                <Money cents={balance} colored />
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Larger screens: the full table. */}
      <div className="hidden overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 sm:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Data</th>
              <th className="px-3 py-2 text-left font-medium">Descrição</th>
              <th className="px-3 py-2 text-right font-medium">Total</th>
              <th className="px-3 py-2 text-left font-medium">Pagou</th>
              <th className="px-3 py-2 text-right font-medium">Minha parte</th>
              <th className="px-3 py-2 text-right font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ entry, myShare, balance }) => (
              <tr key={entry.id} onClick={() => onSelect(entry)} className="cursor-pointer transition hover:bg-muted/60">
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{formatDayMonthBR(entry.date)}</td>
                <td className="max-w-0 px-3 py-2">
                  <span className="block truncate font-medium">{title(entry)}</span>
                  {entry.kind === 'settlement' && (
                    <Badge variant="secondary" className="mt-0.5">
                      Acerto
                    </Badge>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  <Money cents={entry.total} />
                </td>
                <td className="px-3 py-2">{payerName(entry.paidBy)}</td>
                <td className="px-3 py-2 text-right">{entry.kind === 'expense' ? <Money cents={myShare} /> : '—'}</td>
                <td className="px-3 py-2 text-right font-medium">
                  <Money cents={balance} colored />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** Who paid, at a glance: my initial in the app color, the partner's in amber; settlements get an arrows icon. */
function PayerBadge({ entry, me, partner }: { entry: SharedExpense; me: SpaceMember; partner: SpaceMember }) {
  const mine = entry.paidBy === me.user_id
  const name = mine ? me.display_name : partner.display_name
  const label = `${mine ? 'Você' : partner.display_name} pagou`
  if (entry.kind === 'settlement') {
    return (
      <span
        title={label}
        aria-label={label}
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full ring-2',
          mine ? 'bg-primary/10 text-primary ring-primary' : 'bg-amber-500/10 text-amber-600 ring-amber-500',
        )}
      >
        <ArrowLeftRight className="size-4" />
      </span>
    )
  }
  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white',
        mine ? 'bg-primary' : 'bg-amber-500',
      )}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

function MemberSettings({ me }: { me: SpaceMember }) {
  const { data: accounts = [] } = useActiveAccounts()
  const update = useUpdateMember()
  const options = accounts.filter((a) => a.type === 'checking' || a.type === 'wallet')

  async function change(defaultAccountId: string) {
    try {
      await update.mutateAsync({ userId: me.user_id, defaultAccountId })
      toast.success('Conta padrão atualizada.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Card size="sm">
      <CardContent>
        <SelectField
          id="money-settings-account"
          label="Sua conta padrão no MÔNEY"
          description="Usada quando a outra pessoa lança um gasto que você pagou ou um acerto que você recebeu."
          value={me.default_account_id}
          onChange={(e) => change(e.target.value)}
          disabled={update.isPending}
        >
          {options.map((a) => (
            <NativeSelectOption key={a.id} value={a.id}>
              {a.name}
            </NativeSelectOption>
          ))}
        </SelectField>
      </CardContent>
    </Card>
  )
}
