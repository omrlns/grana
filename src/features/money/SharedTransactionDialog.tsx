import { HeartHandshake } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Money } from '@/components/Money'
import { SelectField } from '@/components/SelectField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NativeSelectOption } from '@/components/ui/native-select'
import { formatDateBR } from '@/domain/calendar'
import { formatInvoiceMonth, invoiceMonthOf, yearMonthToDate } from '@/domain/card-cycle'
import { isCard, isShared, useAccounts, useCardCycles } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { asInput, useSaveTransaction, type Transaction } from '@/features/transactions/api'
import { dbErrorMessage } from '@/lib/db-errors'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  transaction: Transaction
}

/**
 * A row mirrored from MÔNEY: only my side can change here (the account or card I paid with or
 * received in, or the category of my share). Amount, date and split are edited in MÔNEY.
 * The parent remounts it per transaction (key), so initial state is enough.
 */
export function SharedTransactionDialog({ open, onOpenChange, transaction: tx }: Props) {
  const navigate = useNavigate()
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: cycles } = useCardCycles()
  const save = useSaveTransaction()

  const moneyIsSource = accounts.find((a) => a.id === tx.account_id && isShared(a)) !== undefined
  const isTransfer = tx.type === 'transfer'
  // Paying (account → MÔNEY) may use a card; receiving (MÔNEY → account) may not.
  const mySideId = isTransfer ? (moneyIsSource ? tx.to_account_id! : tx.account_id) : null
  const [accountId, setAccountId] = useState(mySideId ?? '')
  const [categoryId, setCategoryId] = useState(tx.category_id ?? '')

  const accountOptions = accounts.filter(
    (a) => !isShared(a) && (a.id === mySideId || !a.archived_at) && (!isCard(a) || !moneyIsSource),
  )
  const categoryOptions = categories.filter((c) => c.kind === 'expense' && (!c.archived_at || c.id === tx.category_id))
  const account = accounts.find((a) => a.id === accountId)
  const cardCycles = account && isCard(account) ? cycles?.get(account.id) : undefined

  async function submit() {
    try {
      if (isTransfer) {
        if (account && isCard(account) && !cardCycles?.length) return toast.error('Cartão sem datas de fechamento.')
        const invoice_month = cardCycles ? yearMonthToDate(invoiceMonthOf(tx.date, cardCycles)) : null
        const side = moneyIsSource ? { to_account_id: accountId } : { account_id: accountId }
        await save.mutateAsync({ original: tx, rows: [{ ...asInput(tx), ...side, invoice_month }] })
      } else {
        await save.mutateAsync({ original: tx, rows: [{ ...asInput(tx), category_id: categoryId }] })
      }
      toast.success('Lançamento atualizado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HeartHandshake className="size-5" />
            Lançamento do MÔNEY
          </DialogTitle>
          <DialogDescription>
            {isTransfer
              ? moneyIsSource
                ? 'Acerto recebido. Aqui você escolhe em qual conta o dinheiro entrou.'
                : 'Você pagou este gasto do casal. Aqui você escolhe a conta ou o cartão.'
              : 'Sua parte de um gasto do casal: só ela conta no seu orçamento.'}{' '}
            Valor, data e divisão mudam no MÔNEY.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-baseline justify-between gap-2 rounded-lg bg-muted/60 p-3">
          <span className="min-w-0 truncate">
            {tx.description || 'MÔNEY'} · {formatDateBR(tx.date)}
          </span>
          <Money cents={tx.amount} className="font-semibold" />
        </div>

        {isTransfer ? (
          <SelectField
            id="shared-tx-account"
            label={moneyIsSource ? 'Recebi em' : 'Paguei com'}
            description={cardCycles?.length ? `Entra na fatura de ${formatInvoiceMonth(invoiceMonthOf(tx.date, cardCycles))}.` : undefined}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accountOptions.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.name}
              </NativeSelectOption>
            ))}
          </SelectField>
        ) : (
          <SelectField id="shared-tx-category" label="Categoria" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categoryOptions.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>
                {c.name}
              </NativeSelectOption>
            ))}
          </SelectField>
        )}

        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              onOpenChange(false)
              navigate('/money')
            }}
          >
            Abrir no MÔNEY
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              {save.isPending ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
