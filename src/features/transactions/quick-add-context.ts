import { createContext, useContext } from 'react'
import type { TransactionType } from '@/domain/transactions'
import type { Transaction } from './api'
import type { TransactionFormValues } from './form'

/** Values to prefill in a new transaction (e.g. paying an invoice). */
export type TransactionPreset = Partial<TransactionFormValues>

export type QuickAdd = {
  openNew: (type?: TransactionType, preset?: TransactionPreset) => void
  openEdit: (transaction: Transaction) => void
}

export const QuickAddContext = createContext<QuickAdd | null>(null)

export function useQuickAdd(): QuickAdd {
  const ctx = useContext(QuickAddContext)
  if (!ctx) throw new Error('useQuickAdd deve ser usado dentro de <QuickAddProvider>')
  return ctx
}
