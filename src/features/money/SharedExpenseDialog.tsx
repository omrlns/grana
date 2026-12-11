import { zodResolver } from '@hookform/resolvers/zod'
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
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
import { FieldGroup } from '@/components/ui/field'
import { NativeSelectOption } from '@/components/ui/native-select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { todayInSaoPaulo } from '@/domain/calendar'
import { formatInvoiceMonth, invoiceMonthOf, yearMonthToDate } from '@/domain/card-cycle'
import { formatBRL, parseBRL } from '@/domain/money'
import { customSplit, sharesAreValid, splitEvenly, type SharedKind } from '@/domain/shared-expenses'
import { isCard, isShared, useAccounts, useCardCycles } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { amountText } from '@/features/transactions/form'
import { dbErrorMessage } from '@/lib/db-errors'
import { useDeleteSharedExpense, useSaveSharedExpense, type SharedExpense, type SpaceMember } from './api'

const schema = z
  .object({
    kind: z.enum(['expense', 'settlement']),
    total: z.string().refine((v) => (parseBRL(v) ?? 0) > 0, 'Informe um valor maior que zero'),
    description: z.string().trim().max(200, 'Máximo de 200 caracteres'),
    categoryId: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data'),
    paidBy: z.enum(['me', 'partner']),
    split: z.enum(['even', 'custom']),
    myShare: z.string(),
    accountId: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.kind !== 'expense') return
    if (!v.categoryId) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Escolha a categoria' })
    if (v.split === 'custom') {
      const mine = v.myShare.trim() === '' ? 0 : parseBRL(v.myShare)
      const total = parseBRL(v.total) ?? 0
      if (mine === null || mine < 0 || mine > total) {
        ctx.addIssue({ code: 'custom', path: ['myShare'], message: 'Entre zero e o valor total' })
      }
    }
  })
type Values = z.infer<typeof schema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  me: SpaceMember
  partner: SpaceMember
  entry?: SharedExpense
  initialKind?: SharedKind
}

function toFormValues(me: SpaceMember, entry: SharedExpense | undefined, kind: SharedKind): Values {
  if (!entry) {
    return {
      kind,
      total: '',
      description: '',
      categoryId: '',
      date: todayInSaoPaulo(),
      paidBy: 'me',
      split: 'even',
      myShare: '',
      accountId: me.default_account_id,
    }
  }
  const paidBy = entry.paidBy === me.user_id ? 'me' : 'partner'
  const even = splitEvenly(entry.total, entry.paidBy, '')
  const myShare = entry.shares[me.user_id] ?? 0
  const isEven = (entry.paidBy === me.user_id ? even[0].amount : even[1].amount) === myShare
  return {
    kind: entry.kind,
    total: amountText(entry.total),
    description: entry.description,
    categoryId: entry.categoryByUser[me.user_id] ?? '',
    date: entry.date,
    paidBy,
    split: isEven ? 'even' : 'custom',
    myShare: amountText(myShare),
    // Keep whatever account my side already uses.
    accountId: '',
  }
}

export function SharedExpenseDialog({ open, onOpenChange, me, partner, entry, initialKind = 'expense' }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const { data: cycles } = useCardCycles()
  const save = useSaveSharedExpense()
  const remove = useDeleteSharedExpense()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toFormValues(me, entry, initialKind) })

  useEffect(() => {
    if (open) reset(toFormValues(me, entry, initialKind))
  }, [open, me, entry, initialKind, reset])

  const [kind, paidBy, split, total, accountId, date] = useWatch({
    control,
    name: ['kind', 'paidBy', 'split', 'total', 'accountId', 'date'],
  })
  const isExpense = kind === 'expense'
  const totalCents = parseBRL(total) ?? 0

  // My side's account: the one I pay from (cards only for expenses), or the one I receive a settlement in.
  const accountOptions = accounts.filter(
    (a) => !a.archived_at && !isShared(a) && (!isCard(a) || (isExpense && paidBy === 'me')),
  )
  const showAccount = !isExpense || paidBy === 'me'

  // Keep the account valid: no card for settlements or when the partner paid.
  useEffect(() => {
    const fallback = entry ? '' : me.default_account_id
    if (accountId && accountId !== fallback && !accountOptions.some((a) => a.id === accountId)) setValue('accountId', fallback)
  }, [accountId, accountOptions, entry, me.default_account_id, setValue])
  const categoryOptions = categories.filter(
    (c) => c.kind === 'expense' && (!c.archived_at || c.id === entry?.categoryByUser[me.user_id]),
  )
  const evenHint =
    totalCents > 0
      ? (() => {
          const payer = paidBy === 'me' ? me.user_id : partner.user_id
          const shares = splitEvenly(totalCents, payer, payer === me.user_id ? partner.user_id : me.user_id)
          const mine = shares.find((s) => s.userId === me.user_id)!.amount
          return `Sua parte: ${formatBRL(mine)} · ${partner.display_name}: ${formatBRL(totalCents - mine)}`
        })()
      : null

  async function onSubmit(values: Values) {
    const totalValue = parseBRL(values.total)!
    const payer = values.paidBy === 'me' ? me.user_id : partner.user_id
    const other = payer === me.user_id ? partner.user_id : me.user_id
    const shares =
      values.kind === 'expense'
        ? values.split === 'even'
          ? splitEvenly(totalValue, payer, other)
          : customSplit(totalValue, me.user_id, parseBRL(values.myShare) ?? 0, partner.user_id)
        : undefined
    if (shares && !sharesAreValid(totalValue, shares)) return toast.error('A divisão não fecha com o total.')

    const myAccount = accounts.find((a) => a.id === values.accountId)
    const cardCycles = myAccount && isCard(myAccount) ? cycles?.get(myAccount.id) : undefined
    if (myAccount && isCard(myAccount) && !cardCycles?.length) return toast.error('Cartão sem datas de fechamento.')
    const useMyAccount = values.kind === 'settlement' || values.paidBy === 'me'

    try {
      await save.mutateAsync({
        id: entry?.id,
        kind: values.kind,
        date: values.date,
        description: values.description.trim(),
        total: totalValue,
        paidBy: payer,
        shares,
        categoryId: values.kind === 'expense' ? values.categoryId : undefined,
        myAccountId: useMyAccount && myAccount ? myAccount.id : undefined,
        myInvoiceMonth: useMyAccount && cardCycles ? yearMonthToDate(invoiceMonthOf(values.date, cardCycles)) : undefined,
      })
      toast.success(entry ? 'Lançamento do MÔNEY atualizado.' : 'Lançado no MÔNEY.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  async function onDelete() {
    if (!entry) return
    try {
      await remove.mutateAsync(entry.id)
      toast.success('Lançamento excluído do MÔNEY.')
      setConfirmDelete(false)
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error, 'Não foi possível excluir. Tente novamente.'))
    }
  }

  const selectedAccount = accounts.find((a) => a.id === accountId)
  const selectedCycles = selectedAccount && isCard(selectedAccount) ? cycles?.get(selectedAccount.id) : undefined
  const cardInvoiceHint =
    selectedCycles?.length && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? `Entra na fatura de ${formatInvoiceMonth(invoiceMonthOf(date, selectedCycles))}.`
      : undefined

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{entry ? 'Editar no MÔNEY' : 'Novo no MÔNEY'}</DialogTitle>
            <DialogDescription>
              {isExpense ? 'Gasto do casal: cada um fica com a sua parte.' : 'Pagamento entre vocês dois: conta 100% no saldo.'}
            </DialogDescription>
          </DialogHeader>
          <form id="shared-form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <FieldGroup>
              <Controller
                control={control}
                name="kind"
                render={({ field }) => (
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    className="w-full"
                    value={field.value}
                    onValueChange={(v) => v && field.onChange(v)}
                  >
                    <ToggleGroupItem value="expense" className="flex-1">
                      Gasto
                    </ToggleGroupItem>
                    <ToggleGroupItem value="settlement" className="flex-1">
                      Acerto
                    </ToggleGroupItem>
                  </ToggleGroup>
                )}
              />

              <TextField
                {...register('total')}
                id="shared-total"
                label={isExpense ? 'Valor total (R$)' : 'Valor (R$)'}
                inputMode="decimal"
                placeholder="0,00"
                autoComplete="off"
                autoFocus={!entry}
                className="h-12 text-2xl font-semibold tabular-nums"
                error={errors.total}
              />

              <SelectField
                {...register('paidBy')}
                id="shared-paid-by"
                label={isExpense ? 'Quem pagou' : 'Quem pagou quem'}
              >
                <NativeSelectOption value="me">{isExpense ? 'Eu' : `Eu paguei ${partner.display_name}`}</NativeSelectOption>
                <NativeSelectOption value="partner">
                  {isExpense ? partner.display_name : `${partner.display_name} me pagou`}
                </NativeSelectOption>
              </SelectField>

              {isExpense && (
                <>
                  <TextField
                    {...register('description')}
                    id="shared-description"
                    label="Descrição"
                    placeholder="Ex.: Mercado"
                    autoComplete="off"
                    error={errors.description}
                  />
                  <SelectField {...register('categoryId')} id="shared-category" label="Categoria" error={errors.categoryId}>
                    <NativeSelectOption value="">Escolha…</NativeSelectOption>
                    {categoryOptions.map((c) => (
                      <NativeSelectOption key={c.id} value={c.id}>
                        {c.name}
                      </NativeSelectOption>
                    ))}
                  </SelectField>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <SelectField
                      {...register('split')}
                      id="shared-split"
                      label="Divisão"
                      description={split === 'even' ? (evenHint ?? undefined) : undefined}
                    >
                      <NativeSelectOption value="even">Meio a meio</NativeSelectOption>
                      <NativeSelectOption value="custom">Outra divisão</NativeSelectOption>
                    </SelectField>
                    {split === 'custom' && (
                      <TextField
                        {...register('myShare')}
                        id="shared-my-share"
                        label="Minha parte (R$)"
                        inputMode="decimal"
                        placeholder="0,00"
                        autoComplete="off"
                        error={errors.myShare}
                      />
                    )}
                  </div>
                </>
              )}

              {showAccount && (
                <SelectField
                  {...register('accountId')}
                  id="shared-account"
                  label={!isExpense && paidBy === 'partner' ? 'Recebi em' : 'Paguei com'}
                  description={cardInvoiceHint}
                >
                  {entry && <NativeSelectOption value="">Manter a conta atual</NativeSelectOption>}
                  {accountOptions.map((a) => (
                    <NativeSelectOption key={a.id} value={a.id}>
                      {a.name}
                    </NativeSelectOption>
                  ))}
                </SelectField>
              )}

              <TextField {...register('date')} id="shared-date" label="Data" type="date" error={errors.date} />
            </FieldGroup>
          </form>
          <DialogFooter className="sm:justify-between">
            {entry ? (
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
              <Button type="submit" form="shared-form" disabled={isSubmitting}>
                {isSubmitting ? 'Salvando…' : 'Salvar'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir do MÔNEY?</AlertDialogTitle>
            <AlertDialogDescription>
              Sai do MÔNEY e dos lançamentos de vocês dois. Essa ação não pode ser desfeita.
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
