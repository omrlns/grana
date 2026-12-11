import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { NativeSelectOption } from '@/components/ui/native-select'
import { addMonths, formatDateBR, todayInSaoPaulo } from '@/domain/calendar'
import { dateToYearMonth, formatInvoiceMonth, yearMonthToDate } from '@/domain/card-cycle'
import { parseBRL } from '@/domain/money'
import { defaultStartMonth, firstOpenMonth, occurrenceDate, RECURRING_INTERVALS } from '@/domain/recurring'
import { isPaymentMethodAllowed, paymentMethodsByAccountType, type PaymentMethod } from '@/domain/transactions'
import { isShared, useAccounts } from '@/features/accounts/api'
import { useCategories } from '@/features/categories/api'
import { amountText } from '@/features/transactions/form'
import { paymentMethodLabels } from '@/features/transactions/api'
import { dbErrorMessage } from '@/lib/db-errors'
import { useSpace } from '@/features/money/api'
import { intervalLabels, upcomingMonth, useSaveRecurring, type Recurring } from './api'

const schema = z.object({
  description: z.string().trim().min(1, 'Informe a descrição').max(200, 'Máximo de 200 caracteres'),
  amount: z.string().refine((v) => (parseBRL(v) ?? 0) > 0, 'Informe um valor maior que zero'),
  day: z.string(),
  categoryId: z.string().min(1, 'Escolha a categoria'),
  accountId: z.string().min(1, 'Escolha a conta'),
  paymentMethod: z.string().min(1, 'Escolha a forma de pagamento'),
  intervalMonths: z.string(),
  startsAt: z.string(),
  /** Editing a non-monthly expense: month of its next occurrence. */
  nextMonth: z.string(),
  shared: z.boolean(),
})
type Values = z.infer<typeof schema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  recurring?: Recurring
}

function toFormValues(r?: Recurring): Values {
  const today = todayInSaoPaulo()
  const day = r?.day ?? Number(today.slice(8, 10))
  return {
    intervalMonths: String(r?.interval_months ?? 1),
    nextMonth: r ? yearMonthToDate(upcomingMonth(r, today)) : '',
    description: r?.description ?? '',
    amount: r ? amountText(r.amount) : '',
    day: String(day),
    categoryId: r?.category_id ?? '',
    accountId: r?.account_id ?? '',
    paymentMethod: r?.payment_method ?? '',
    startsAt: r?.starts_at ?? yearMonthToDate(defaultStartMonth(day, today)),
    shared: !!r?.space_id,
  }
}

export function RecurringFormDialog({ open, onOpenChange, recurring }: Props) {
  const { data: accounts = [] } = useAccounts()
  const { data: categories = [] } = useCategories()
  const save = useSaveRecurring()
  const { data: space } = useSpace()
  // Sharing needs a complete MÔNEY space (both members).
  const canShare = !!space?.me && !!space.partner
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toFormValues(recurring) })

  useEffect(() => {
    if (open) reset(toFormValues(recurring))
  }, [open, recurring, reset])

  const [day, accountId, startsAt, intervalText] = useWatch({ control, name: ['day', 'accountId', 'startsAt', 'intervalMonths'] })
  const interval = Number(intervalText) || 1
  const accountOptions = accounts.filter((a) => !isShared(a) && (!a.archived_at || a.id === recurring?.account_id))
  const account = accountOptions.find((a) => a.id === accountId)
  const categoryOptions = categories.filter(
    (c) => c.kind === 'expense' && (!c.archived_at || c.id === recurring?.category_id),
  )
  const methods = account ? paymentMethodsByAccountType[account.type] : []

  // Keep the payment method valid for the account.
  useEffect(() => {
    if (!account) return
    const current = getValues('paymentMethod') as PaymentMethod
    if (!current || !isPaymentMethodAllowed(account.type, current)) setValue('paymentMethod', paymentMethodsByAccountType[account.type][0])
  }, [account, getValues, setValue])

  // New recurring expense: follow the day to suggest the first month, until the user picks one.
  const today = todayInSaoPaulo()
  const suggestedStart = yearMonthToDate(defaultStartMonth(Number(day), today))
  const startPicked = !!dirtyFields.startsAt
  useEffect(() => {
    if (open && !recurring && !startPicked) setValue('startsAt', suggestedStart)
  }, [open, recurring, startPicked, suggestedStart, setValue])

  // A whole interval of choices, so a twice-a-year expense can start in any of the next 6 months.
  const startOptions = Array.from({ length: Math.max(4, interval) + 1 }, (_, i) =>
    yearMonthToDate(addMonths(dateToYearMonth(suggestedStart), i - 1)),
  )
  const firstDate = occurrenceDate(Number(day), dateToYearMonth(startsAt || suggestedStart))

  // Editing: the schedule changes only from now on (nothing generated or past comes back).
  const firstOpen = recurring
    ? firstOpenMonth(Number(day), today, recurring.generated_through ? dateToYearMonth(recurring.generated_through) : null)
    : undefined
  const nextOptions = firstOpen ? Array.from({ length: interval }, (_, i) => yearMonthToDate(addMonths(firstOpen, i))) : []

  async function onSubmit(values: Values) {
    const intervalMonths = Number(values.intervalMonths)
    const payload = {
      interval_months: intervalMonths,
      description: values.description.trim(),
      amount: parseBRL(values.amount)!,
      day: Number(values.day),
      category_id: values.categoryId,
      account_id: values.accountId,
      payment_method: values.paymentMethod as PaymentMethod,
      space_id: values.shared && space?.me ? space.me.space_id : null,
    }
    try {
      if (recurring) {
        const intervalChanged = intervalMonths !== recurring.interval_months
        // After an interval change the old choice may be off the list; the select then shows the first option.
        const nextMonth = nextOptions.includes(values.nextMonth) ? values.nextMonth : nextOptions[0]
        const nextChanged = intervalMonths > 1 && nextMonth !== yearMonthToDate(upcomingMonth(recurring, today))
        // A new schedule: anchor the series on the chosen month and skip everything before it.
        const next = intervalMonths > 1 ? dateToYearMonth(nextMonth) : firstOpen!
        const schedule =
          intervalChanged || nextChanged
            ? {
                ...(intervalMonths > 1 ? { starts_at: yearMonthToDate(next) } : {}),
                generated_through: yearMonthToDate(addMonths(next, -1)),
              }
            : {}
        await save.mutateAsync({ id: recurring.id, ...payload, ...schedule })
      } else await save.mutateAsync({ ...payload, starts_at: values.startsAt })
      toast.success(recurring ? 'Gasto fixo atualizado. Vale para os próximos meses.' : 'Gasto fixo criado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{recurring ? 'Editar gasto fixo' : 'Novo gasto fixo'}</DialogTitle>
          <DialogDescription>
            {recurring
              ? 'As mudanças valem para os próximos lançamentos; os já criados não mudam.'
              : 'O GRANA lança este gasto sozinho, no dia escolhido.'}
          </DialogDescription>
        </DialogHeader>
        <form id="recurring-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <TextField
              {...register('description')}
              id="recurring-description"
              label="Descrição"
              placeholder="Ex.: Aluguel"
              autoComplete="off"
              error={errors.description}
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField
                {...register('amount')}
                id="recurring-amount"
                label="Valor (R$)"
                inputMode="decimal"
                placeholder="0,00"
                autoComplete="off"
                error={errors.amount}
              />
              <SelectField {...register('day')} id="recurring-day" label="Dia do mês" error={errors.day}>
                {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
                  <NativeSelectOption key={d} value={d}>
                    Dia {d}
                  </NativeSelectOption>
                ))}
              </SelectField>
            </div>
            <SelectField {...register('intervalMonths')} id="recurring-interval" label="Repete">
              {RECURRING_INTERVALS.map((n) => (
                <NativeSelectOption key={n} value={String(n)}>
                  {intervalLabels[n]}
                </NativeSelectOption>
              ))}
            </SelectField>
            {recurring && interval > 1 && (
              <SelectField
                {...register('nextMonth')}
                id="recurring-next"
                label="Próximo lançamento em"
                description={`Depois, ${intervalLabels[interval].toLowerCase()} a partir dele.`}
              >
                {nextOptions.map((m) => (
                  <NativeSelectOption key={m} value={m}>
                    {formatInvoiceMonth(dateToYearMonth(m))}
                  </NativeSelectOption>
                ))}
              </SelectField>
            )}
            <SelectField {...register('categoryId')} id="recurring-category" label="Categoria" error={errors.categoryId}>
              <NativeSelectOption value="">Escolha…</NativeSelectOption>
              {categoryOptions.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.name}
                </NativeSelectOption>
              ))}
            </SelectField>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField {...register('accountId')} id="recurring-account" label="Conta ou cartão" error={errors.accountId}>
                <NativeSelectOption value="">Escolha…</NativeSelectOption>
                {accountOptions.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {a.name}
                  </NativeSelectOption>
                ))}
              </SelectField>
              {/* Only one method fits wallets (cash) and cards (credit): no need to ask. */}
              {methods.length > 1 && (
                <SelectField {...register('paymentMethod')} id="recurring-payment" label="Forma de pagamento" error={errors.paymentMethod}>
                  {methods.map((m) => (
                    <NativeSelectOption key={m} value={m}>
                      {paymentMethodLabels[m]}
                    </NativeSelectOption>
                  ))}
                </SelectField>
              )}
            </div>
            {(canShare || recurring?.space_id) && (
              <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                <input type="checkbox" {...register('shared')} className="mt-0.5 size-4 accent-primary" />
                <span>
                  <span className="block font-medium">Compartilhar no MÔNEY</span>
                  <span className="block text-muted-foreground">
                    Cada lançamento entra como gasto do casal, meio a meio com {space?.partner?.display_name ?? 'a outra pessoa'}, pago por você.
                  </span>
                </span>
              </label>
            )}
            {!recurring && (
              <SelectField
                {...register('startsAt')}
                id="recurring-start"
                label="Começar em"
                description={`Primeiro lançamento em ${formatDateBR(firstDate)}${firstDate <= today ? ' (já será lançado agora)' : ''}.`}
              >
                {startOptions.map((m) => (
                  <NativeSelectOption key={m} value={m}>
                    {formatInvoiceMonth(dateToYearMonth(m))}
                  </NativeSelectOption>
                ))}
              </SelectField>
            )}
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="recurring-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
