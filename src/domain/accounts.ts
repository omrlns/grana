import type { Cents } from './money'
import type { AccountType } from './transactions'

/**
 * "Saldo nas contas": money available in checking accounts and wallets. Card balances are debt
 * on invoices, the MÔNEY account is what the couple owes each other, and accounts the user left
 * out (savings/investment pots) are set aside: none of them count.
 */
export function countsInTotal(account: { type: AccountType; include_in_total: boolean }): boolean {
  return (account.type === 'checking' || account.type === 'wallet') && account.include_in_total
}

export function accountsTotal(accounts: { type: AccountType; include_in_total: boolean; balance: Cents }[]): Cents {
  return accounts.reduce((sum, a) => (countsInTotal(a) ? sum + a.balance : sum), 0)
}
