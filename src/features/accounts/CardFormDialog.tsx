import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useMemo } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ColorPicker } from '@/components/ColorPicker'
import { palette } from '@/components/palette'
import { SelectField } from '@/components/SelectField'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { NativeSelectOption } from '@/components/ui/native-select'
import { addMonths, todayInSaoPaulo } from '@/domain/calendar'
import { cycleForMonth, dateToYearMonth, formatInvoiceMonth, invoiceMonthOf, yearMonthToDate } from '@/domain/card-cycle'
import { formatBRL, parseBRL } from '@/domain/money'
import { dbErrorMessage } from '@/lib/db-errors'
import { useAccounts, useCardCycles, useSaveCard, type Account } from './api'

const days = Array.from({ length: 31 }, (_, i) => String(i + 1))

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60, 'Máximo de 60 caracteres'),
  color: z.string(),
  creditLimit: z.string().refine((v) => v.trim() === '' || (parseBRL(v) ?? -1) >= 0, 'Valor inválido'),
  closingDay: z.string().min(1, 'Escolha o dia'),
  dueDay: z.string().min(1, 'Escolha o dia'),
  defaultPaymentAccountId: z.string(),
  cycleStartsAt: z.string(),
})
type Values = z.infer<typeof schema>

/** Cycles start far in the past for a new card, so every invoice has dates. */
const FIRST_CYCLE = '1900-01-01'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  card?: Account
}

export function CardFormDialog({ open, onOpenChange, card }: Props) {
  const save = useSaveCard()
  const { data: accounts = [] } = useAccounts()
  const { data: cyclesByCard } = useCardCycles()
  const checkingAccounts = accounts.filter((a) => a.type === 'checking' && (!a.archived_at || a.id === card?.default_payment_account_id))

  const today = todayInSaoPaulo()
  const cycles = card ? cyclesByCard?.get(card.id) : undefined
  const openInvoice = cycles ? invoiceMonthOf(today, cycles) : undefined
  const current = cycles && openInvoice ? cycleForMonth(cycles, openInvoice) : undefined
  // Primitive keys: openInvoice is a new object on every render, and unstable defaults would make
  // the effect below reset the form on each render, undoing whatever the user picks.
  const openInvoiceKey = openInvoice ? yearMonthToDate(openInvoice) : undefined
  const currentClosingDay = current?.closingDay
  const currentDueDay = current?.dueDay
  // The open invoice keeps its dates (PRD §6.6): changes apply from the next one on.
  const startOptions = useMemo(
    () => (openInvoiceKey ? Array.from({ length: 6 }, (_, i) => addMonths(dateToYearMonth(openInvoiceKey), i + 1)) : []),
    [openInvoiceKey],
  )

  const defaults = useMemo<Values>(
    () => ({
      name: card?.name ?? '',
      color: card?.color ?? palette[8],
      creditLimit: card?.credit_limit != null ? formatBRL(card.credit_limit).replace(/R\$\s?/, '') : '',
      closingDay: currentClosingDay != null ? String(currentClosingDay) : '',
      dueDay: currentDueDay != null ? String(currentDueDay) : '',
      defaultPaymentAccountId: card?.default_payment_account_id ?? '',
      cycleStartsAt: startOptions[0] ? yearMonthToDate(startOptions[0]) : FIRST_CYCLE,
    }),
    [card, currentClosingDay, currentDueDay, startOptions],
  )

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: defaults })

  useEffect(() => {
    if (open) reset(defaults)
  }, [open, defaults, reset])

  const [closingDay, dueDay] = useWatch({ control, name: ['closingDay', 'dueDay'] })
  const datesChanged = !!current && (Number(closingDay) !== current.closingDay || Number(dueDay) !== current.dueDay)

  async function onSubmit(values: Values) {
    const cycle = { closingDay: Number(values.closingDay), dueDay: Number(values.dueDay) }
    try {
      await save.mutateAsync({
        id: card?.id,
        name: values.name,
        color: values.color,
        creditLimit: values.creditLimit.trim() ? parseBRL(values.creditLimit) : null,
        defaultPaymentAccountId: values.defaultPaymentAccountId || null,
        cycle: !card ? { ...cycle, startsAt: FIRST_CYCLE } : datesChanged ? { ...cycle, startsAt: values.cycleStartsAt } : undefined,
      })
      toast.success(card ? 'Cartão atualizado.' : 'Cartão criado.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{card ? 'Editar cartão' : 'Novo cartão de crédito'}</DialogTitle>
          <DialogDescription>As datas definem em qual fatura cada compra cai.</DialogDescription>
        </DialogHeader>
        <form id="card-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <TextField {...register('name')} id="card-name" label="Nome" placeholder="Ex.: Nubank" error={errors.name} />
            <div className="grid grid-cols-2 gap-4">
              <SelectField {...register('closingDay')} id="card-closing" label="Fecha no dia" error={errors.closingDay}>
                <NativeSelectOption value="">—</NativeSelectOption>
                {days.map((d) => (
                  <NativeSelectOption key={d} value={d}>
                    {d}
                  </NativeSelectOption>
                ))}
              </SelectField>
              <SelectField {...register('dueDay')} id="card-due" label="Vence no dia" error={errors.dueDay}>
                <NativeSelectOption value="">—</NativeSelectOption>
                {days.map((d) => (
                  <NativeSelectOption key={d} value={d}>
                    {d}
                  </NativeSelectOption>
                ))}
              </SelectField>
            </div>
            {datesChanged && (
              <div className="flex flex-col gap-1">
                <SelectField {...register('cycleStartsAt')} id="card-cycle-start" label="Novas datas valem a partir da fatura de">
                  {startOptions.map((m) => (
                    <NativeSelectOption key={yearMonthToDate(m)} value={yearMonthToDate(m)}>
                      {formatInvoiceMonth(m)}
                    </NativeSelectOption>
                  ))}
                </SelectField>
                <FieldDescription>A fatura aberta e as anteriores mantêm as datas que tinham.</FieldDescription>
              </div>
            )}
            <TextField
              {...register('creditLimit')}
              id="card-limit"
              label="Limite (R$)"
              inputMode="decimal"
              placeholder="Opcional"
              error={errors.creditLimit}
            />
            <div className="flex flex-col gap-1">
              <SelectField {...register('defaultPaymentAccountId')} id="card-payment-account" label="Fatura paga pela conta">
                <NativeSelectOption value="">Escolher na hora</NativeSelectOption>
                {checkingAccounts.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {a.name}
                  </NativeSelectOption>
                ))}
              </SelectField>
              <FieldDescription>Sugerida ao pagar a fatura.</FieldDescription>
            </div>
            <Field>
              <FieldLabel htmlFor="card-color">Cor</FieldLabel>
              <Controller
                control={control}
                name="color"
                render={({ field }) => <ColorPicker id="card-color" value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="card-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
