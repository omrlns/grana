import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { TransactionType } from '@/domain/transactions'
import type { Transaction } from './api'
import { QuickAddContext } from './quick-add-context'
import { TransactionDialog } from './TransactionDialog'

/** One transaction dialog for the whole app: the "+" button and the lists open it from anywhere. */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [transaction, setTransaction] = useState<Transaction | undefined>()
  const [initialType, setInitialType] = useState<TransactionType>('expense')

  const openNew = useCallback((type: TransactionType = 'expense') => {
    setTransaction(undefined)
    setInitialType(type)
    setOpen(true)
  }, [])

  const openEdit = useCallback((tx: Transaction) => {
    setTransaction(tx)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit])

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      <TransactionDialog open={open} onOpenChange={setOpen} transaction={transaction} initialType={initialType} />
    </QuickAddContext.Provider>
  )
}
