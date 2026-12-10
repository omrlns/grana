import { z } from 'zod'
import { addMonths, addMonthsToDate } from '@/domain/calendar'
import { dateToYearMonth, yearMonthToDate } from '@/domain/card-cycle'
import { buildInstallments, MAX_INSTALLMENTS } from '@/domain/installments'
import { formatBRL, parseBRL } from '@/domain/money'
import {
  isPaymentMethodAllowed,
  paymentMethodsByAccountType,
  type AccountType,
  type PaymentMethod,
} from '@/domain/transactions'
import type { Transaction, TransactionInput } from './api'

const fields = z.object({
  type: z.enum(['expense', 'income', 'transfer']),
  amount: z.string().refine((v) => (parseBRL(v) ?? 0) > 0, 'Informe um valor maior que zero'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data'),
  description: z.string().trim().max(200, 'Máximo de 200 caracteres'),
  accountId: z.string().min(1, 'Escolha a conta'),
  toAccountId: z.string(),
  categoryId: z.string(),
  paymentMethod: z.string(),
  /** Credit purchases: number of installments and the first one to record. */
  installments: z.string(),
  firstInstallment: z.string(),
  /** Credit purchases and payments to a card: invoice month as YYYY-MM-01. */
  invoiceMonth: z.string(),
})

export type TransactionFormValues = z.infer<typeof fields>

/** `isCard(accountId)` tells which accounts are credit cards (needed for invoice rules). */
export function makeTransactionFormSchema(isCard: (accountId: string) => boolean) {
  return fields.superRefine((v, ctx) => {
    const issue = (path: keyof TransactionFormValues, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })

    if (v.type === 'transfer') {
      if (!v.toAccountId) issue('toAccountId', 'Escolha a conta de destino')
      else if (v.toAccountId === v.accountId) issue('toAccountId', 'Escolha uma conta diferente da origem')
      else if (isCard(v.toAccountId) && !v.invoiceMonth) issue('invoiceMonth', 'Escolha a fatura que está pagando')
      if (isCard(v.accountId)) issue('accountId', 'Transferências não podem sair de um cartão')
    } else if (!v.categoryId) {
      issue('categoryId', 'Escolha a categoria')
    }

    if (v.type === 'income' && isCard(v.accountId)) issue('accountId', 'Receitas não podem entrar num cartão')

    if (v.type === 'expense') {
      if (!v.paymentMethod) issue('paymentMethod', 'Escolha a forma de pagamento')
      if (v.paymentMethod === 'credit') {
        const count = Number(v.installments)
        const first = Number(v.firstInstallment)
        if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) issue('installments', 'Número de parcelas inválido')
        else if (!Number.isInteger(first) || first < 1 || first > count) issue('firstInstallment', 'Escolha uma parcela entre 1 e o total')
        if (!v.invoiceMonth) issue('invoiceMonth', 'Escolha a fatura')
      }
    }
  })
}

/** Payment method to preselect for an account: keep the current one if it fits, else the first allowed. */
export function defaultPaymentMethod(accountType: AccountType, current?: string): PaymentMethod {
  if (current && isPaymentMethodAllowed(accountType, current as PaymentMethod)) return current as PaymentMethod
  return paymentMethodsByAccountType[accountType][0]
}

const noCardFields = { invoice_month: null, purchase_id: null, installment_number: null, installment_count: null }

/**
 * Form values → database rows, keeping only the fields that fit the transaction type.
 * A credit purchase becomes one row per installment (rule 4), all sharing `purchaseId`.
 */
export function toTransactionInputs(
  values: TransactionFormValues,
  { isCard, purchaseId }: { isCard: (accountId: string) => boolean; purchaseId: () => string },
): TransactionInput[] {
  const amount = parseBRL(values.amount)!
  const base = { type: values.type, date: values.date, description: values.description.trim(), account_id: values.accountId }

  switch (values.type) {
    case 'transfer':
      return [
        {
          ...base,
          ...noCardFields,
          amount,
          to_account_id: values.toAccountId,
          category_id: null,
          payment_method: null,
          invoice_month: isCard(values.toAccountId) ? values.invoiceMonth : null,
        },
      ]
    case 'income':
      return [{ ...base, ...noCardFields, amount, to_account_id: null, category_id: values.categoryId, payment_method: null }]
    case 'expense': {
      if (values.paymentMethod !== 'credit') {
        return [
          {
            ...base,
            ...noCardFields,
            amount,
            to_account_id: null,
            category_id: values.categoryId,
            payment_method: values.paymentMethod as PaymentMethod,
          },
        ]
      }
      const count = Number(values.installments)
      const id = purchaseId()
      return buildInstallments({
        purchaseDate: values.date,
        total: amount,
        count,
        invoiceMonth: dateToYearMonth(values.invoiceMonth),
        firstNumber: Number(values.firstInstallment),
      }).map((inst) => ({
        ...base,
        amount: inst.amount,
        date: inst.date,
        to_account_id: null,
        category_id: values.categoryId,
        payment_method: 'credit' as const,
        invoice_month: yearMonthToDate(inst.invoiceMonth),
        purchase_id: id,
        installment_number: inst.number,
        installment_count: count,
      }))
    }
  }
}

/** Cents → the text the amount input expects ("1.234,56"). */
export const amountText = (cents: number) => formatBRL(cents).replace(/R\$\s?/, '')

/**
 * Database row(s) → form values. For a credit purchase pass all its installments (`group`):
 * the form edits the purchase as a whole (total, date of the 1st installment, first invoice).
 */
export function toFormValues(tx: Transaction, group?: Transaction[]): TransactionFormValues {
  const values: TransactionFormValues = {
    type: tx.type,
    amount: amountText(tx.amount),
    date: tx.date,
    description: tx.description,
    accountId: tx.account_id,
    toAccountId: tx.to_account_id ?? '',
    categoryId: tx.category_id ?? '',
    paymentMethod: tx.payment_method ?? '',
    installments: '1',
    firstInstallment: '1',
    invoiceMonth: tx.invoice_month ?? '',
  }
  if (!tx.purchase_id || !group?.length) return values

  const rows = [...group].sort((a, b) => a.installment_number! - b.installment_number!)
  const first = rows[0]
  const skipped = first.installment_number! - 1
  // Installments skipped at entry (paid before GRANA) all equal the last one: the rounding
  // remainder only ever sits on installment 1.
  const total = rows.reduce((sum, r) => sum + r.amount, 0) + skipped * rows[rows.length - 1].amount
  return {
    ...values,
    amount: amountText(total),
    date: addMonthsToDate(first.date, -skipped),
    installments: String(first.installment_count),
    firstInstallment: String(first.installment_number),
    invoiceMonth: yearMonthToDate(addMonths(dateToYearMonth(first.invoice_month!), -skipped)),
  }
}
