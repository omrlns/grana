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
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelectOption } from '@/components/ui/native-select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { todayInSaoPaulo } from '@/domain/calendar'
import { paymentMethodsByAccountType, type TransactionType } from '@/domain/transactions'
import { useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { dbErrorMessage } from '@/lib/db-errors'
import { paymentMethodLabels, transactionTypeLabels, useDeleteTransaction, useSaveTransaction, type Transaction } from './api'
import { defaultPaymentMethod, toFormValues, toTransactionInput, transactionFormSchema, type TransactionFormValues } from './form'
import { readLastUsed, writeLastUsed } from './last-used'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edit this transaction; omit to create a new one. */
  transaction?: Transaction
  initialType?: TransactionType
}

function newFormValues(type: TransactionType): TransactionFormValues {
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
  }
}

export function TransactionDialog({ open, onOpenChange, transaction, initialType = 'expense' }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveTransaction()
  const remove = useDeleteTransaction()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: newFormValues(initialType),
  })

  useEffect(() => {
    if (open) reset(transaction ? toFormValues(transaction) : newFormValues(initialType))
  }, [open, transaction, initialType, reset])

  const [type, accountId] = useWatch({ control, name: ['type', 'accountId'] })

  // Accounts/categories archived after the transaction was created still show when editing it.
  const accountOptions = useMemo(
    () =>
      accounts.filter(
        (a) => !a.archived_at || a.id === transaction?.account_id || a.id === transaction?.to_account_id,
      ),
    [accounts, transaction],
  )
  const account = accountOptions.find((a) => a.id === accountId)
  const categoryOptions = categories.filter(
    (c) => c.kind === (type === 'income' ? 'income' : 'expense') && (!c.archived_at || c.id === transaction?.category_id),
  )

  // No remembered account (or it was archived): preselect the first available one.
  useEffect(() => {
    if (open && accountOptions.length > 0 && !accountOptions.some((a) => a.id === getValues('accountId'))) {
      setValue('accountId', accountOptions[0].id)
    }
  }, [open, accountOptions, getValues, setValue])

  // Keep the payment method valid for the selected account.
  useEffect(() => {
    if (type === 'expense' && account) {
      const current = getValues('paymentMethod')
      const next = defaultPaymentMethod(account.type, current)
      if (next !== current) setValue('paymentMethod', next)
    }
  }, [type, account, getValues, setValue])

  async function onSubmit(values: TransactionFormValues) {
    try {
      await save.mutateAsync({ id: transaction?.id, values: toTransactionInput(values) })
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
      await remove.mutateAsync(transaction.id)
      toast.success('Lançamento excluído.')
      setConfirmDelete(false)
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error, 'Não foi possível excluir. Tente novamente.'))
    }
  }

  const noAccounts = accountOptions.length === 0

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
                <FieldLabel htmlFor="tx-amount">Valor (R$)</FieldLabel>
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
                  label={type === 'transfer' ? 'De' : type === 'income' ? 'Entrou em' : 'Conta'}
                  error={errors.accountId}
                >
                  <NativeSelectOption value="">Escolha…</NativeSelectOption>
                  {accountOptions.map((a) => (
                    <NativeSelectOption key={a.id} value={a.id}>
                      {a.name}
                    </NativeSelectOption>
                  ))}
                </SelectField>

                {type === 'transfer' && (
                  <SelectField {...register('toAccountId')} id="tx-to-account" label="Para" error={errors.toAccountId}>
                    <NativeSelectOption value="">Escolha…</NativeSelectOption>
                    {accountOptions
                      .filter((a) => a.id !== accountId)
                      .map((a) => (
                        <NativeSelectOption key={a.id} value={a.id}>
                          {a.name}
                        </NativeSelectOption>
                      ))}
                  </SelectField>
                )}

                {type === 'expense' && (
                  <SelectField {...register('paymentMethod')} id="tx-payment" label="Forma de pagamento" error={errors.paymentMethod}>
                    {(account ? paymentMethodsByAccountType[account.type] : []).map((m) => (
                      <NativeSelectOption key={m} value={m}>
                        {paymentMethodLabels[m]}
                      </NativeSelectOption>
                    ))}
                  </SelectField>
                )}
              </div>

              <TextField {...register('date')} id="tx-date" label="Data" type="date" error={errors.date} />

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
              <Button type="submit" form="transaction-form" disabled={isSubmitting || noAccounts}>
                {isSubmitting ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>Essa ação não pode ser desfeita. O saldo da conta será recalculado.</AlertDialogDescription>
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
