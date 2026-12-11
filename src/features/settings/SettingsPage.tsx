import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { formatDateBR, todayInSaoPaulo } from '@/domain/calendar'
import {
  financialMonthOf,
  financialMonthRange,
  formatFinancialMonth,
  MAX_START_DAY,
  MIN_START_DAY,
} from '@/domain/financial-month'
import { useProfile, useUpdateProfile } from '@/features/profile/api'
import { dbErrorMessage } from '@/lib/db-errors'
import { supabase } from '@/lib/supabase'

function useHasTransactions() {
  return useQuery({
    queryKey: ['transactions', 'exists'],
    queryFn: async () => {
      const { count, error } = await supabase.from('transactions').select('id', { count: 'exact', head: true })
      if (error) throw error
      return (count ?? 0) > 0
    },
  })
}

export function SettingsPage() {
  const { data: profile } = useProfile()
  const { data: hasTransactions } = useHasTransactions()
  const update = useUpdateProfile()

  const startDay = profile?.financial_month_start_day ?? 1
  const current = financialMonthOf(todayInSaoPaulo(), startDay)
  const range = financialMonthRange(current, startDay)
  // Changing the start day with a transition month (PRD §6.6) is not built yet:
  // until then it can only be changed before the first transaction.
  const locked = hasTransactions !== false

  async function changeStartDay(value: number) {
    try {
      await update.mutateAsync({ financial_month_start_day: value })
      toast.success('Início do mês financeiro atualizado.')
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Configurações" />

      <Card>
        <CardHeader>
          <CardTitle>Mês financeiro</CardTitle>
          <CardDescription>
            Define o período usado nos lançamentos e orçamentos. O mês leva o nome do mês em que termina.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <Field>
            <FieldLabel htmlFor="start-day">Começa no dia</FieldLabel>
            <NativeSelect
              id="start-day"
              value={startDay}
              disabled={!profile || locked || update.isPending}
              onChange={(e) => changeStartDay(Number(e.target.value))}
              className="w-32"
            >
              {Array.from({ length: MAX_START_DAY - MIN_START_DAY + 1 }, (_, i) => i + MIN_START_DAY).map((d) => (
                <NativeSelectOption key={d} value={d}>
                  {d}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <FieldDescription>
              Mês atual: <span className="capitalize">{formatFinancialMonth(current)}</span> ({formatDateBR(range.start)} a{' '}
              {formatDateBR(range.end)}).
            </FieldDescription>
            {locked && hasTransactions && (
              <FieldDescription>
                Como você já tem lançamentos, a troca do dia ainda não está disponível. Ela vai chegar com a regra de
                transição entre meses.
              </FieldDescription>
            )}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cadastros</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <Link to="/contas" className="text-primary underline-offset-4 hover:underline">
            Contas
          </Link>
          <Link to="/categorias" className="text-primary underline-offset-4 hover:underline">
            Categorias
          </Link>
          <Link to="/gastos-fixos" className="text-primary underline-offset-4 hover:underline">
            Gastos fixos
          </Link>
          <Link to="/faturas" className="text-primary underline-offset-4 hover:underline">
            Faturas
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
