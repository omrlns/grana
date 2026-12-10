import { createContext, useContext } from 'react'
import type { TransactionType } from '@/domain/transactions'
import type { Transaction } from './api'

export type QuickAdd = {
  openNew: (type?: TransactionType) => void
  openEdit: (transaction: Transaction) => void
}

export const QuickAddContext = createContext<QuickAdd | null>(null)

export function useQuickAdd(): QuickAdd {
  const ctx = useContext(QuickAddContext)
  if (!ctx) throw new Error('useQuickAdd deve ser usado dentro de <QuickAddProvider>')
  return ctx
}
