-- Phase 2: credit cards, invoices, installments and invoice payments.
--
-- Model:
-- * A card is an account of type 'credit_card'. Its closing/due days live in card_cycles, versioned
--   by the first invoice month they apply to, so changing them never rewrites past invoices.
-- * An invoice is identified by (card, invoice_month): the 1st day of the month it closes in.
--   Invoice dates are derived from card_cycles; there is no invoices table to keep in sync.
-- * A credit purchase is an expense on the card with payment_method 'credit' and an invoice_month.
--   Every credit purchase has a purchase_id grouping its installments (1 installment = à vista).
-- * Paying an invoice is a transfer from a checking account to the card, tagged with the
--   invoice_month it pays. It is never an expense (rule 1).

-- ---------------------------------------------------------------------------
-- Card fields on accounts
-- ---------------------------------------------------------------------------

alter table public.accounts
  add column credit_limit bigint check (credit_limit is null or credit_limit >= 0),
  add column default_payment_account_id uuid,
  add constraint accounts_default_payment_account_fkey
    foreign key (default_payment_account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  add constraint accounts_card_fields check (
    type = 'credit_card' or (credit_limit is null and default_payment_account_id is null)
  ),
  -- Card balances come only from purchases and payments.
  add constraint accounts_card_initial_balance check (type <> 'credit_card' or initial_balance = 0);

create function public.validate_account()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_payment_type public.account_type;
begin
  if tg_op = 'UPDATE' and new.type is distinct from old.type then
    raise exception 'account type cannot be changed' using errcode = '23514';
  end if;

  if new.default_payment_account_id is not null then
    select a.type into v_payment_type from public.accounts a where a.id = new.default_payment_account_id;
    if v_payment_type is distinct from 'checking' then
      raise exception 'default payment account must be a checking account' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger accounts_validate
  before insert or update on public.accounts
  for each row execute function public.validate_account();

-- ---------------------------------------------------------------------------
-- Card cycles (closing/due days history)
-- ---------------------------------------------------------------------------

create table public.card_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  -- First invoice month (1st of the month) these days apply to.
  starts_at date not null check (extract(day from starts_at) = 1),
  created_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.accounts (id, user_id) on delete cascade,
  unique (card_id, starts_at)
);

alter table public.card_cycles enable row level security;

create policy "card_cycles_select_own" on public.card_cycles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "card_cycles_insert_own" on public.card_cycles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "card_cycles_update_own" on public.card_cycles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.validate_card_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type public.account_type;
begin
  select a.type into v_type from public.accounts a where a.id = new.card_id;
  if v_type is distinct from 'credit_card' then
    raise exception 'card cycles only apply to credit cards' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger card_cycles_validate
  before insert or update on public.card_cycles
  for each row execute function public.validate_card_cycle();

grant select, insert, update on public.card_cycles to authenticated;
revoke all on public.card_cycles from anon;

-- ---------------------------------------------------------------------------
-- Invoices and installments on transactions
-- ---------------------------------------------------------------------------

alter table public.transactions
  add column invoice_month date check (invoice_month is null or extract(day from invoice_month) = 1),
  add column purchase_id uuid,
  add column installment_number smallint,
  add column installment_count smallint,
  add constraint transactions_installments check (
    (purchase_id is null and installment_number is null and installment_count is null)
    or (purchase_id is not null
      and installment_count between 1 and 48
      and installment_number between 1 and installment_count)
  ),
  -- Every credit purchase belongs to a purchase group and an invoice; nothing else has a purchase group.
  add constraint transactions_credit_purchase check (
    (payment_method is not distinct from 'credit') = (purchase_id is not null)
    and (payment_method is distinct from 'credit' or invoice_month is not null)
  ),
  add constraint transactions_purchase_installment_key unique (purchase_id, installment_number);

create index transactions_card_invoice_idx on public.transactions (account_id, invoice_month)
  where invoice_month is not null;
create index transactions_payment_invoice_idx on public.transactions (to_account_id, invoice_month)
  where invoice_month is not null;

-- Cross-table rules (replaces the phase 1 version):
-- * category kind matches the transaction type
-- * payment method fits the account: wallet → cash; checking → pix/debit; card → credit
-- * cards only take credit purchases and invoice payments (no income, no transfers out)
-- * a transfer to a card must say which invoice it pays; other transfers have no invoice
create or replace function public.validate_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.category_kind;
  v_account_type public.account_type;
  v_to_type public.account_type;
begin
  if new.category_id is not null then
    select c.kind into v_kind from public.categories c where c.id = new.category_id;
    if v_kind::text is distinct from new.type::text then
      raise exception 'category kind (%) does not match transaction type (%)', v_kind, new.type
        using errcode = '23514';
    end if;
  end if;

  select a.type into v_account_type from public.accounts a where a.id = new.account_id;

  if new.type = 'expense' then
    if not (
      (v_account_type = 'wallet' and new.payment_method = 'cash')
      or (v_account_type = 'checking' and new.payment_method in ('pix', 'debit'))
      or (v_account_type = 'credit_card' and new.payment_method = 'credit')
    ) then
      raise exception 'payment method % is not allowed for % accounts', new.payment_method, v_account_type
        using errcode = '23514';
    end if;
    if new.payment_method <> 'credit' and new.invoice_month is not null then
      raise exception 'only credit purchases belong to an invoice' using errcode = '23514';
    end if;

  elsif new.type = 'income' then
    if v_account_type = 'credit_card' then
      raise exception 'income cannot go to a credit card' using errcode = '23514';
    end if;
    if new.invoice_month is not null then
      raise exception 'income does not belong to an invoice' using errcode = '23514';
    end if;

  elsif new.type = 'transfer' then
    if v_account_type = 'credit_card' then
      raise exception 'transfers cannot leave a credit card' using errcode = '23514';
    end if;
    select a.type into v_to_type from public.accounts a where a.id = new.to_account_id;
    if (v_to_type = 'credit_card') is distinct from (new.invoice_month is not null) then
      raise exception 'a payment to a card must reference an invoice (and only payments to cards can)'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invoice totals: purchases and payments per card and invoice month.
-- ---------------------------------------------------------------------------

create view public.invoice_totals
with (security_invoker = true)
as
select
  card_id,
  user_id,
  invoice_month,
  sum(purchase)::bigint as total,
  sum(payment)::bigint as paid
from (
  select t.account_id as card_id, t.user_id, t.invoice_month, t.amount as purchase, 0::bigint as payment
  from public.transactions t
  where t.type = 'expense' and t.invoice_month is not null
  union all
  select t.to_account_id, t.user_id, t.invoice_month, 0::bigint, t.amount
  from public.transactions t
  where t.type = 'transfer' and t.invoice_month is not null
) movements
group by card_id, user_id, invoice_month;

grant select on public.invoice_totals to authenticated;
revoke all on public.invoice_totals from anon;

-- ---------------------------------------------------------------------------
-- Atomic saves (run as the caller, so RLS applies)
-- ---------------------------------------------------------------------------

-- Creates (p_id null) or updates a card. When p_closing_day is given, records the closing/due
-- days from invoice month p_cycle_starts_at onward.
create function public.save_card(
  p_name text,
  p_color text,
  p_id uuid default null,
  p_credit_limit bigint default null,
  p_default_payment_account_id uuid default null,
  p_closing_day smallint default null,
  p_due_day smallint default null,
  p_cycle_starts_at date default null
)
returns public.accounts
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_card public.accounts;
begin
  if p_id is null then
    insert into public.accounts (name, type, color, credit_limit, default_payment_account_id)
    values (p_name, 'credit_card', p_color, p_credit_limit, p_default_payment_account_id)
    returning * into v_card;
  else
    update public.accounts
    set name = p_name, color = p_color, credit_limit = p_credit_limit,
        default_payment_account_id = p_default_payment_account_id
    where id = p_id and type = 'credit_card'
    returning * into v_card;
    if v_card.id is null then
      raise exception 'card not found' using errcode = 'P0002';
    end if;
  end if;

  if p_closing_day is not null then
    insert into public.card_cycles (card_id, closing_day, due_day, starts_at)
    values (v_card.id, p_closing_day, p_due_day, p_cycle_starts_at)
    on conflict (card_id, starts_at)
      do update set closing_day = excluded.closing_day, due_day = excluded.due_day;
  end if;

  return v_card;
end;
$$;

-- Replaces a purchase group and/or a single transaction with new rows in one transaction.
-- Used to save credit purchases (all installments at once) and to switch a transaction
-- between credit and non-credit.
create function public.replace_transactions(
  p_rows jsonb,
  p_delete_purchase_id uuid default null,
  p_delete_id uuid default null
)
returns setof public.transactions
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_delete_purchase_id is not null then
    delete from public.transactions where purchase_id = p_delete_purchase_id;
  end if;
  if p_delete_id is not null then
    delete from public.transactions where id = p_delete_id;
  end if;

  return query
  insert into public.transactions (
    type, amount, date, description, account_id, to_account_id, category_id, payment_method,
    invoice_month, purchase_id, installment_number, installment_count
  )
  select
    r.type, r.amount, r.date, coalesce(r.description, ''), r.account_id, r.to_account_id, r.category_id,
    r.payment_method, r.invoice_month, r.purchase_id, r.installment_number, r.installment_count
  from jsonb_to_recordset(p_rows) as r(
    type public.transaction_type,
    amount bigint,
    date date,
    description text,
    account_id uuid,
    to_account_id uuid,
    category_id uuid,
    payment_method public.payment_method,
    invoice_month date,
    purchase_id uuid,
    installment_number smallint,
    installment_count smallint
  )
  returning *;
end;
$$;

revoke execute on function public.save_card(text, text, uuid, bigint, uuid, smallint, smallint, date) from public, anon;
revoke execute on function public.replace_transactions(jsonb, uuid, uuid) from public, anon;
grant execute on function public.save_card(text, text, uuid, bigint, uuid, smallint, smallint, date) to authenticated;
grant execute on function public.replace_transactions(jsonb, uuid, uuid) to authenticated;
