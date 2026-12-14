import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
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
import { formatBRL, parseBRL } from '@/domain/money'
import { dbErrorMessage } from '@/lib/db-errors'
import { accountTypeLabels, useSaveAccount, type Account } from './api'

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(60, 'Máximo de 60 caracteres'),
  type: z.enum(['checking', 'wallet']),
  color: z.string(),
  initialBalance: z.string().refine((v) => v.trim() === '' || parseBRL(v) !== null, 'Valor inválido'),
  includeInTotal: z.boolean(),
})
type Values = z.infer<typeof schema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  account?: Account
}

function toFormValues(account?: Account): Values {
  return {
    name: account?.name ?? '',
    // Cards use CardFormDialog; this dialog only handles checking accounts and the wallet.
    type: account?.type === 'wallet' ? 'wallet' : 'checking',
    color: account?.color ?? palette[0],
    initialBalance: account ? formatBRL(account.initial_balance).replace(/R\$\s?/, '') : '',
    includeInTotal: account?.include_in_total ?? true,
  }
}

export function AccountFormDialog({ open, onOpenChange, account }: Props) {
  const save = useSaveAccount()
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toFormValues(account) })

  useEffect(() => {
    if (open) reset(toFormValues(account))
  }, [open, account, reset])

  async function onSubmit(values: Values) {
    const payload = {
      name: values.name,
      color: values.color,
      initial_balance: values.initialBalance.trim() ? parseBRL(values.initialBalance)! : 0,
      include_in_total: values.includeInTotal,
    }
    try {
      if (account) await save.mutateAsync({ id: account.id, ...payload })
      else await save.mutateAsync({ ...payload, type: values.type })
      toast.success(account ? 'Conta atualizada.' : 'Conta criada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{account ? 'Editar conta' : 'Nova conta'}</DialogTitle>
          <DialogDescription>Contas correntes (Nubank, Itaú…) e a carteira de dinheiro.</DialogDescription>
        </DialogHeader>
        <form id="account-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <TextField {...register('name')} id="account-name" label="Nome" placeholder="Ex.: Nubank" error={errors.name} />
            <SelectField {...register('type')} id="account-type" label="Tipo" disabled={!!account}>
              {(['checking', 'wallet'] as const).map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {accountTypeLabels[value]}
                </NativeSelectOption>
              ))}
            </SelectField>
            <div className="flex flex-col gap-1">
              <TextField
                {...register('initialBalance')}
                id="account-initial-balance"
                label="Saldo inicial (R$)"
                inputMode="decimal"
                placeholder="0,00"
                error={errors.initialBalance}
              />
              <FieldDescription>Quanto tinha na conta quando começou a usar o GRANA.</FieldDescription>
            </div>
            <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
              <input type="checkbox" {...register('includeInTotal')} className="mt-0.5 size-4 accent-primary" />
              <span>
                <span className="block font-medium">Somar no saldo nas contas</span>
                <span className="block text-muted-foreground">
                  Desmarque para caixinhas e reservas de investimento: o saldo continua na conta, mas fica fora do total.
                </span>
              </span>
            </label>
            <Field>
              <FieldLabel htmlFor="account-color">Cor</FieldLabel>
              <Controller
                control={control}
                name="color"
                render={({ field }) => <ColorPicker id="account-color" value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="account-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
