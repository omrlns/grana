import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ColorPicker } from '@/components/ColorPicker'
import { palette } from '@/components/palette'
import { TextField } from '@/components/TextField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { dbErrorMessage } from '@/lib/db-errors'
import { cn } from '@/lib/utils'
import { useSaveCategory, type Category, type CategoryKind } from './api'
import { categoryIcons, categoryIconKeys } from './icons'

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(40, 'Máximo de 40 caracteres'),
  color: z.string(),
  icon: z.string(),
})
type Values = z.infer<typeof schema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: CategoryKind
  category?: Category
}

function toFormValues(category?: Category): Values {
  return { name: category?.name ?? '', color: category?.color ?? palette[13], icon: category?.icon ?? 'circle' }
}

export function CategoryFormDialog({ open, onOpenChange, kind, category }: Props) {
  const save = useSaveCategory()
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toFormValues(category) })

  useEffect(() => {
    if (open) reset(toFormValues(category))
  }, [open, category, reset])

  const color = useWatch({ control, name: 'color' })

  async function onSubmit(values: Values) {
    try {
      if (category) await save.mutateAsync({ id: category.id, ...values })
      else await save.mutateAsync({ ...values, kind })
      toast.success(category ? 'Categoria atualizada.' : 'Categoria criada.')
      onOpenChange(false)
    } catch (error) {
      toast.error(dbErrorMessage(error as Error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? 'Editar categoria' : kind === 'expense' ? 'Nova categoria de despesa' : 'Nova categoria de receita'}</DialogTitle>
          <DialogDescription>O nome aparece nos lançamentos e nos orçamentos.</DialogDescription>
        </DialogHeader>
        <form id="category-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <TextField {...register('name')} id="category-name" label="Nome" placeholder="Ex.: Lazer" error={errors.name} />
            <Field>
              <FieldLabel htmlFor="category-icon">Ícone</FieldLabel>
              <Controller
                control={control}
                name="icon"
                render={({ field }) => (
                  <div id="category-icon" role="radiogroup" aria-label="Ícone" className="grid grid-cols-7 gap-2">
                    {categoryIconKeys.map((key) => {
                      const Icon = categoryIcons[key]
                      const selected = field.value === key
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={key}
                          onClick={() => field.onChange(key)}
                          className={cn(
                            'flex size-9 items-center justify-center rounded-full border transition',
                            selected ? 'border-transparent text-white' : 'text-muted-foreground hover:bg-muted',
                          )}
                          style={selected ? { backgroundColor: color } : undefined}
                        >
                          <Icon className="size-4" />
                        </button>
                      )
                    })}
                  </div>
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="category-color">Cor</FieldLabel>
              <Controller
                control={control}
                name="color"
                render={({ field }) => <ColorPicker id="category-color" value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="category-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
