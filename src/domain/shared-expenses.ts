import type { ISODate } from './calendar'
import type { Cents } from './money'

/**
 * MÔNEY (PRD §4.9, rule 8). A shared entry has a total, who paid, and each member's share.
 * Settlements give the whole total to the receiver's share. From a member's point of view:
 *   delta = (paid by me ? total : 0) − my share
 * The running balance is the sum of deltas: positive = the other owes me; negative = I owe.
 */
export type SharedKind = 'expense' | 'settlement'

export type SharedEntry = {
  id: string
  kind: SharedKind
  date: ISODate
  /** Tie-breaker for entries on the same date (ISO timestamp). */
  createdAt: string
  total: Cents
  paidBy: string
  /** Share per member id; for settlements, the receiver's share is the total. */
  shares: Record<string, Cents>
}

export type SharedShare = { userId: string; amount: Cents }

/**
 * Even split between payer and the other member; an odd cent goes to the payer, so the one who
 * paid never ends up owed a fraction more than half.
 */
export function splitEvenly(total: Cents, payer: string, other: string): SharedShare[] {
  const half = Math.floor(total / 2)
  return [
    { userId: payer, amount: total - half },
    { userId: other, amount: half },
  ]
}

/** Shares when `me` takes `myShare` of `total` and the other member the rest. */
export function customSplit(total: Cents, me: string, myShare: Cents, other: string): SharedShare[] {
  return [
    { userId: me, amount: myShare },
    { userId: other, amount: total - myShare },
  ]
}

/** Valid when every share is a whole, non-negative number of cents and they add up to the total. */
export function sharesAreValid(total: Cents, shares: SharedShare[]): boolean {
  return (
    shares.every((s) => Number.isInteger(s.amount) && s.amount >= 0) &&
    shares.reduce((sum, s) => sum + s.amount, 0) === total
  )
}

/** Effect of an entry on `me`'s balance. */
export function entryDelta(entry: Pick<SharedEntry, 'total' | 'paidBy' | 'shares'>, me: string): Cents {
  return (entry.paidBy === me ? entry.total : 0) - (entry.shares[me] ?? 0)
}

export type BalanceRow<E extends SharedEntry = SharedEntry> = {
  entry: E
  myShare: Cents
  delta: Cents
  /** Balance after this entry. */
  balance: Cents
}

/** Entries oldest first with the running balance from `me`'s point of view. */
export function runningBalance<E extends SharedEntry>(entries: E[], me: string): BalanceRow<E>[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
  let balance = 0
  return sorted.map((entry) => {
    const delta = entryDelta(entry, me)
    balance += delta
    return { entry, myShare: entry.shares[me] ?? 0, delta, balance }
  })
}

export type BalanceStatus = 'owed' | 'owes' | 'even'

/** positive (green) = the other owes me; negative (red) = I owe. */
export function balanceStatus(balance: Cents): BalanceStatus {
  return balance > 0 ? 'owed' : balance < 0 ? 'owes' : 'even'
}
