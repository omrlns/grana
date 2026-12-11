import { zodResolver } from '@hookform/resolvers/zod'
import { Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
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
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelectOption } from '@/components/ui/native-select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { addMonths, formatDateBR, todayInSaoPaulo, type YearMonth } from '@/domain/calendar'
import {
  dateToYearMonth,
  dueDate,
  formatInvoiceMonth,
  invoiceMonthOf,
  yearMonthToDate,
  type CardCycle,
} from '@/domain/card-cycle'
import { MAX_INSTALLMENTS, splitInstallments } from '@/domain/installments'
import { invoiceToPay } from '@/domain/invoices'
import { formatBRL, parseBRL } from '@/domain/money'
import { paymentMethodsByAccountType, type TransactionType } from '@/domain/transactions'
import { isCard, isShared, useAccounts, useCardCycles } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { dbErrorMessage } from '@/lib/db-errors'
import {
  paymentMethodLabels,
  transactionTypeLabels,
  useDeleteTransaction,
  usePurchaseGroup,
  useSaveTransaction,
  type Transaction,
} from './api'
import {
  defaultPaymentMethod,
  makeTransactionFormSchema,
  toFormValues,
  toTransactionInputs,
  type TransactionFormValues,
} from './form'
import { readLastUsed, writeLastUsed } from './last-used'
import type { TransactionPreset } from './quick-add-context'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this transaction; omit to create a new one. */
  transaction?: Transaction
  initialType?: TransactionType
  /** Prefilled values for a new transaction. */
  preset?: TransactionPreset
}

function newFormValues(type: TransactionType, preset?: TransactionPreset): TransactionFormValues {
  const last = readLastUsed()
  return {
    type,
    amount: '',
    date: todayInSaoPaulo(),
    description: '',
    accountId: last.accountId ?? '',
    toAccountId: '',
    categoryId: '',
    paymentMethod: last.paymentMethod ?? '',
    installments: '1',
    firstInstallment: '1',
    invoiceMonth: '',
    ...preset,
  }
}

/** Invoice months offered around the suggested one (plus the current value, if outside). */
function invoiceMonthOptions(suggested: YearMonth, current: string): string[] {
  const months = [-1, 0, 1, 2].map((d) => yearMonthToDate(addMonths(suggested, d)))
  if (current && !months.includes(current)) months.push(current)
  return months.sort()
}

function invoiceLabel(cycles: CardCycle[], month: string): string {
  const ym = dateToYearMonth(month)
  return `${formatInvoiceMonth(ym)} · vence ${formatDateBR(dueDate(cycles, ym))}`
}

export function TransactionDialog({ open, onOpenChange, transaction, initialType = 'expense', preset }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: cyclesByCard } = useCardCycles()
  const group = usePurchaseGroup(transaction?.purchase_id)
  const save = useSaveTransaction()
  const remove = useDeleteTransaction()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const cardIds = useMemo(() => new Set(accounts.filter(isCard).map((a) => a.id)), [accounts])
  const schema = useMemo(() => makeTransactionFormSchema((id) => cardIds.has(id)), [cardIds])

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: newFormValues(initialType, preset),
  })

  // A credit purchase is edited as a whole: wait for all its installments before filling the form.
  const waitingGroup = !!transaction?.purchase_id && !group.data
  useEffect(() => {
    if (!open || waitingGroup) return
    reset(transaction ? toFormValues(transaction, group.data) : newFormValues(initialType, preset))
  }, [open, transaction, group.data, waitingGroup, initialType, preset, reset])

  const [type, accountId, toAccountId, date, amount, installments, invoiceMonth] = useWatch({
    control,
    name: ['type', 'accountId', 'toAccountId', 'date', 'amount', 'installments', 'invoiceMonth'],
  })

  // Accounts/categories archived after the transaction was created still show when editing it.
  const selectable = useMemo(
    () =>
      accounts.filter(
        (a) => !isShared(a) && (!a.archived_at || a.id === transaction?.account_id || a.id === transaction?.to_account_id),
      ),
    [accounts, transaction],
  )
  // Cards only take expenses (purchases) and receive transfers (invoice payments).
  const sourceOptions = useMemo(
    () => (type === 'expense' ? selectable : selectable.filter((a) => !isCard(a))),
    [selectable, type],
  )
  const account = sourceOptions.find((a) => a.id === accountId)
  const categoryOptions = categories.filter(
    (c) => c.kind === (type === 'income' ? 'income' : 'expense') && (!c.archived_at || c.id === transaction?.category_id),
  )

  // The card whose invoice this entry lands on: the card of a purchase, or the card being paid.
  const invoiceCardId =
    type === 'expense' && cardIds.has(accountId) ? accountId : type === 'transfer' && cardIds.has(toAccountId) ? toAccountId : null
  const cycles = invoiceCardId ? cyclesByCard?.get(invoiceCardId) : undefined
  const suggestedInvoice = useMemo(() => {
    if (!cycles?.length || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
    return type === 'transfer' ? invoiceToPay(cycles, date) : invoiceMonthOf(date, cycles)
  }, [cycles, date, type])

  // No remembered account (or it was archived / doesn't fit the type): preselect the first available one.
  useEffect(() => {
    if (open && sourceOptions.length > 0 && !sourceOptions.some((a) => a.id === getValues('accountId'))) {
      setValue('accountId', sourceOptions[0].id)
    }
  }, [open, sourceOptions, getValues, setValue])

  // Keep the payment method valid for the selected account.
  useEffect(() => {
    if (type === 'expense' && account) {
      const current = getValues('paymentMethod')
      const next = defaultPaymentMethod(account.type, current)
      if (next !== current) setValue('paymentMethod', next)
    }
  }, [type, account, getValues, setValue])

  // Follow the suggested invoice while the user hasn't picked one; when editing, only after the
  // date or account changes (the purchase may have been moved to another invoice on purpose).
  const invoicePicked = !!dirtyFields.invoiceMonth
  const entryTouched = !!(dirtyFields.date || dirtyFields.accountId || dirtyFields.toAccountId || dirtyFields.type)
  useEffect(() => {
    if (!open || !suggestedInvoice || invoicePicked) return
    const current = getValues('invoiceMonth')
    if (current && transaction && !entryTouched) return
    const next = yearMonthToDate(suggestedInvoice)
    if (next !== current) setValue('invoiceMonth', next)
  }, [open, suggestedInvoice, invoicePicked, entryTouched, transaction, getValues, setValue])

  async function onSubmit(values: TransactionFormValues) {
    try {
      const rows = toTransactionInputs(values, { isCard: (id) => cardIds.has(id), purchaseId: () => crypto.randomUUID() })
      await save.mutateAsync({ original: transaction, rows })
      writeLastUsed({ accountId: values.accountId, paymentMethod: values.type === 'expense' ? values.paymentMethod : undefined })
      toast.success(transaction ? 'Lançamento atualizado.' : 'Lançamento salvo.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  async function onDelete() {
    if (!transaction) return
    try {
      await remove.mutateAsync(transaction)
      toast.success('Lançamento excluído.')
      setConfirmDelete(false)
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error, 'Não foi possível excluir. Tente novamente.'))
    }
  }

  const noAccounts = sourceOptions.length === 0
  const isCreditPurchase = type === 'expense' && !!account && isCard(account)
  const installmentCount = Number(installments) || 1
  const totalCents = parseBRL(amount) ?? 0
  const installmentHint =
    isCreditPurchase && installmentCount > 1 && totalCents > 0
      ? `${installmentCount}× de ${formatBRL(splitInstallments(totalCents, installmentCount).at(-1)!)}`
      : null
  const groupCount = transaction?.installment_count ?? 1

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{transaction ? 'Editar lançamento' : 'Novo lançamento'}</DialogTitle>
            <DialogDescription className="sr-only">Valor, data, conta e categoria do lançamento.</DialogDescription>
          </DialogHeader>
          <form id="transaction-form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    className="w-full"
                    value={field.value}
                    onValueChange={(v) => v && field.onChange(v)}
                  >
                    {(['expense', 'income', 'transfer'] as const).map((t) => (
                      <ToggleGroupItem key={t} value={t} className="flex-1">
                        {transactionTypeLabels[t]}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                )}
              />

              <Field data-invalid={!!errors.amount || undefined}>
                <FieldLabel htmlFor="tx-amount">{isCreditPurchase && installmentCount > 1 ? 'Valor total (R$)' : 'Valor (R$)'}</FieldLabel>
                <Input
                  {...register('amount')}
                  id="tx-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0,00"
                  autoFocus={!transaction}
                  aria-invalid={!!errors.amount || undefined}
                  className="h-12 text-2xl font-semibold tabular-nums"
                />
                {installmentHint && <FieldDescription>{installmentHint}</FieldDescription>}
                <FieldError errors={[errors.amount]} />
              </Field>

              <TextField
                {...register('description')}
                id="tx-description"
                label="Descrição"
                placeholder={type === 'transfer' ? 'Ex.: Reserva' : 'Ex.: Mercado do mês'}
                autoComplete="off"
                error={errors.description}
              />

              {type !== 'transfer' && (
                <SelectField {...register('categoryId')} id="tx-category" label="Categoria" error={errors.categoryId}>
                  <NativeSelectOption value="">Escolha…</NativeSelectOption>
                  {categoryOptions.map((c) => (
                    <NativeSelectOption key={c.id} value={c.id}>
                      {c.name}
                    </NativeSelectOption>
                  ))}
                </SelectField>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  {...register('accountId')}
                  id="tx-account"
                  label={type === 'transfer' ? 'De' : type === 'income' ? 'Entrou em' : 'Conta ou cartão'}
                  error={errors.accountId}
                >
                  <NativeSelectOption value="">Escolha…</NativeSelectOption>
                  {sourceOptions.map((a) => (
                    <NativeSelectOption key={a.id} value={a.id}>
                      {a.name}
                    </NativeSelectOption>
                  ))}
                </SelectField>

                {type === 'transfer' && (
                  <SelectField {...register('toAccountId')} id="tx-to-account" label="Para" error={errors.toAccountId}>
                    <NativeSelectOption value="">Escolha…</NativeSelectOption>
                    {selectable
                      .filter((a) => a.id !== accountId)
                      .map((a) => (
                        <NativeSelectOption key={a.id} value={a.id}>
                          {isCard(a) ? `Fatura ${a.name}` : a.name}
                        </NativeSelectOption>
                      ))}
                  </SelectField>
                )}

                {type === 'expense' && !isCreditPurchase && (
                  <SelectField {...register('paymentMethod')} id="tx-payment" label="Forma de pagamento" error={errors.paymentMethod}>
                    {(account ? paymentMethodsByAccountType[account.type] : []).map((m) => (
                      <NativeSelectOption key={m} value={m}>
                        {paymentMethodLabels[m]}
                      </NativeSelectOption>
                    ))}
                  </SelectField>
                )}

                {isCreditPurchase && (
                  <SelectField {...register('installments')} id="tx-installments" label="Parcelas" error={errors.installments}>
                    {Array.from({ length: MAX_INSTALLMENTS }, (_, i) => String(i + 1)).map((n) => (
                      <NativeSelectOption key={n} value={n}>
                        {n === '1' ? 'À vista' : `${n}×`}
                      </NativeSelectOption>
                    ))}
                  </SelectField>
                )}
              </div>

              <TextField
                {...register('date')}
                id="tx-date"
                label={isCreditPurchase ? 'Data da compra' : 'Data'}
                type="date"
                error={errors.date}
              />

              {isCreditPurchase && installmentCount > 1 && (
                <SelectField
                  {...register('firstInstallment')}
                  id="tx-first-installment"
                  label="Lançar a partir da parcela"
                  description="Para compras feitas antes de usar o GRANA: as parcelas anteriores não são lançadas."
                  error={errors.firstInstallment}
                >
                  {Array.from({ length: installmentCount }, (_, i) => String(i + 1)).map((n) => (
                    <NativeSelectOption key={n} value={n}>
                      {n}ª parcela
                    </NativeSelectOption>
                  ))}
                </SelectField>
              )}

              {cycles?.length && suggestedInvoice ? (
                <SelectField
                  {...register('invoiceMonth')}
                  id="tx-invoice"
                  label={type === 'transfer' ? 'Fatura paga' : installmentCount > 1 ? 'Fatura da 1ª parcela' : 'Fatura'}
                  error={errors.invoiceMonth}
                >
                  {invoiceMonthOptions(suggestedInvoice, invoiceMonth).map((m) => (
                    <NativeSelectOption key={m} value={m}>
                      {invoiceLabel(cycles, m)}
                    </NativeSelectOption>
                  ))}
                </SelectField>
              ) : null}

              {noAccounts && <p className="text-sm text-destructive">Cadastre uma conta antes de lançar.</p>}
            </FieldGroup>
          </form>
          <DialogFooter className="sm:justify-between">
            {transaction ? (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 />
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" form="transaction-form" disabled={isSubmitting || noAccounts || waitingGroup}>
                {isSubmitting ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{groupCount > 1 ? 'Excluir compra parcelada?' : 'Excluir lançamento?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {groupCount > 1
                ? `Todas as parcelas lançadas desta compra (${groupCount}×) serão excluídas. Essa ação não pode ser desfeita.`
                : 'Essa ação não pode ser desfeita. O saldo da conta será recalculado.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDelete}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
