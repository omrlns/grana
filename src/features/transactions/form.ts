import { z } from 'zod'
import { formatBRL, parseBRL } from '@/domain/money'
import {
  isPaymentMethodAllowed,
  paymentMethodsByAccountType,
  type AccountType,
  type PaymentMethod,
  type TransactionType,
} from '@/domain/transactions'
import type { Transaction, TransactionInput } from './api'

export const transactionFormSchema = z
  .object({
    type: z.enum(['expense', 'income', 'transfer']),
    amount: z.string().refine((v) => (parseBRL(v) ?? 0) > 0, 'Informe um valor maior que zero'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data'),
    description: z.string().trim().max(200, 'Máximo de 200 caracteres'),
    accountId: z.string().min(1, 'Escolha a conta'),
    toAccountId: z.string(),
    categoryId: z.string(),
    paymentMethod: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'transfer') {
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Escolha a conta de destino' })
      else if (v.toAccountId === v.accountId)
        ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Escolha uma conta diferente da origem' })
    } else if (!v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Escolha a categoria' })
    }
    if (v.type === 'expense' && !v.paymentMethod) {
      ctx.addIssue({ code: 'custom', path: ['paymentMethod'], message: 'Escolha a forma de pagamento' })
    }
  })

export type TransactionFormValues = z.infer<typeof transactionFormSchema>

/** Payment method to preselect for an account: keep the current one if it fits, else the first allowed. */
export function defaultPaymentMethod(accountType: AccountType, current?: string): PaymentMethod {
  if (current && isPaymentMethodAllowed(accountType, current as PaymentMethod)) return current as PaymentMethod
  return paymentMethodsByAccountType[accountType][0]
}

/** Form values → database row, keeping only the fields that fit the transaction type. */
export function toTransactionInput(values: TransactionFormValues): TransactionInput {
  const base = {
    type: values.type as TransactionType,
    amount: parseBRL(values.amount)!,
    date: values.date,
    description: values.description.trim(),
    account_id: values.accountId,
  }
  switch (values.type) {
    case 'transfer':
      return { ...base, to_account_id: values.toAccountId, category_id: null, payment_method: null }
    case 'income':
      return { ...base, to_account_id: null, category_id: values.categoryId, payment_method: null }
    case 'expense':
      return {
        ...base,
        to_account_id: null,
        category_id: values.categoryId,
        payment_method: values.paymentMethod as PaymentMethod,
      }
  }
}

/** Database row → form values (for editing). */
export function toFormValues(tx: Transaction): TransactionFormValues {
  return {
    type: tx.type,
    amount: formatBRL(tx.amount).replace(/R\$\s?/, ''),
    date: tx.date,
    description: tx.description,
    accountId: tx.account_id,
    toAccountId: tx.to_account_id ?? '',
    categoryId: tx.category_id ?? '',
    paymentMethod: tx.payment_method ?? '',
  }
}
