import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { TransactionType } from '@/domain/transactions'
import { SharedTransactionDialog } from '@/features/money/SharedTransactionDialog'
import type { Transaction } from './api'
import { QuickAddContext, type TransactionPreset } from './quick-add-context'
import { TransactionDialog } from './TransactionDialog'

/** One transaction dialog for the whole app: the "+" button and the lists open it from anywhere. */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [transaction, setTransaction] = useState<Transaction | undefined>()
  const [initialType, setInitialType] = useState<TransactionType>('expense')
  const [preset, setPreset] = useState<TransactionPreset | undefined>()
  // Rows mirrored from MÔNEY open a reduced dialog: the rest is edited in MÔNEY.
  const [shared, setShared] = useState<Transaction | undefined>()

  const openNew = useCallback((type: TransactionType = 'expense', values?: TransactionPreset) => {
    setTransaction(undefined)
    setInitialType(type)
    setPreset(values)
    setOpen(true)
  }, [])

  const openEdit = useCallback((tx: Transaction) => {
    if (tx.shared_expense_id) {
      setShared(tx)
      return
    }
    setTransaction(tx)
    setPreset(undefined)
    setOpen(true)
  }, [])

  const value = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit])

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      <TransactionDialog
        open={open}
        onOpenChange={setOpen}
        transaction={transaction}
        initialType={initialType}
        preset={preset}
      />
      {shared && (
        <SharedTransactionDialog
          key={shared.id}
          open
          onOpenChange={(o) => !o && setShared(undefined)}
          transaction={shared}
        />
      )}
    </QuickAddContext.Provider>
  )
}
