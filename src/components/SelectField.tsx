import type { ComponentProps, ReactNode } from 'react'
import type { FieldError as RHFFieldError } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/native-select'

type SelectFieldProps = ComponentProps<typeof NativeSelect> & {
  id: string
  label: string
  description?: ReactNode
  error?: RHFFieldError
  children: ReactNode
}

/** Labeled native select (better pickers on phones), wired for react-hook-form's `register`. */
export function SelectField({ id, label, description, error, children, ...selectProps }: SelectFieldProps) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} aria-invalid={!!error || undefined} {...selectProps}>
        {children}
      </NativeSelect>
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError errors={[error]} />
    </Field>
  )
}
