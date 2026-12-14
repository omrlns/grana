-- Accounts left out of "Saldo nas contas" (e.g. savings/investment pots such as "caixinhas").
--   The balance still shows on the account itself; only the overall total skips it.
--   Cards and the MÔNEY account never count in that total, so the flag only applies to
--   checking accounts and wallets.

alter table public.accounts
  add column include_in_total boolean not null default true,
  add constraint accounts_include_in_total_check
    check (include_in_total or type in ('checking', 'wallet'));

comment on column public.accounts.include_in_total is
  'Whether the balance counts in "Saldo nas contas". False for savings/investment pots.';
