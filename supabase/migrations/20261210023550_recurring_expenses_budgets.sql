-- Phase 3: recurring (fixed) expenses and monthly budgets per category.
--
-- Model:
-- * A recurring expense creates one expense per month on its day (clamped to the month's length).
--   The app generates the due occurrences when it opens (rule 6): `generated_through` marks the
--   last month already generated, so deleting a generated transaction doesn't bring it back, and
--   the unique (recurring_id, recurring_period) makes running the generator twice harmless.
-- * Pausing stops generation; ending archives the recurring expense. Neither touches the
--   transactions already generated. Editing it only affects future months.
-- * Budgets are versioned per category by the financial month they start in (rule 5): changing
--   a budget adds/updates the version for that month; earlier months keep their value.

-- ---------------------------------------------------------------------------
-- Recurring expenses
-- ---------------------------------------------------------------------------

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount bigint not null check (amount > 0),
  day smallint not null check (day between 1 and 31),
  category_id uuid not null,
  account_id uuid not null,
  payment_method public.payment_method not null,
  -- First month (1st day) with an occurrence.
  starts_at date not null check (extract(day from starts_at) = 1),
  active boolean not null default true,
  -- Last month (1st day) already generated; null = nothing generated yet.
  generated_through date check (generated_through is null or extract(day from generated_through) = 1),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete restrict,
  unique (id, user_id)
);

create function public.validate_recurring_expense()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.category_kind;
  v_account_type public.account_type;
begin
  select c.kind into v_kind from public.categories c where c.id = new.category_id;
  if v_kind is distinct from 'expense' then
    raise exception 'recurring expenses need an expense category' using errcode = '23514';
  end if;

  select a.type into v_account_type from public.accounts a where a.id = new.account_id;
  if not (
    (v_account_type = 'wallet' and new.payment_method = 'cash')
    or (v_account_type = 'checking' and new.payment_method in ('pix', 'debit'))
    or (v_account_type = 'credit_card' and new.payment_method = 'credit')
  ) then
    raise exception 'payment method % is not allowed for % accounts', new.payment_method, v_account_type
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger recurring_expenses_validate
  before insert or update on public.recurring_expenses
  for each row execute function public.validate_recurring_expense();

create trigger recurring_expenses_set_updated_at
  before update on public.recurring_expenses
  for each row execute function public.set_updated_at();

alter table public.recurring_expenses enable row level security;

-- Ended recurring expenses are archived, never deleted: no delete policy on purpose.
create policy "recurring_expenses_select_own" on public.recurring_expenses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "recurring_expenses_insert_own" on public.recurring_expenses
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "recurring_expenses_update_own" on public.recurring_expenses
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.recurring_expenses to authenticated;
revoke all on public.recurring_expenses from anon;

-- ---------------------------------------------------------------------------
-- Generated transactions
-- ---------------------------------------------------------------------------

alter table public.transactions
  add column recurring_id uuid,
  -- Month (1st day) of the occurrence this transaction was generated for.
  add column recurring_period date check (recurring_period is null or extract(day from recurring_period) = 1),
  add constraint transactions_recurring_fkey
    foreign key (recurring_id, user_id) references public.recurring_expenses (id, user_id) on delete restrict,
  add constraint transactions_recurring check (
    (recurring_id is null) = (recurring_period is null)
    and (recurring_id is null or type = 'expense')
  ),
  add constraint transactions_recurring_period_key unique (recurring_id, recurring_period);

-- Inserts the given occurrences and advances generated_through, in one transaction.
-- The app computes which occurrences are due (date and, for cards, the invoice); amount,
-- description, account, category and payment method come from the recurring expense itself.
-- Occurrences already generated (or before starts_at, or of paused/ended ones) are skipped.
-- Returns how many transactions were created.
create function public.generate_recurring(p_rows jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  with input as (
    select *
    from jsonb_to_recordset(p_rows) as r(recurring_id uuid, recurring_period date, date date, invoice_month date)
  ),
  due as (
    select i.recurring_period, i.date, i.invoice_month, re.*
    from input i
    join public.recurring_expenses re on re.id = i.recurring_id
    where re.active
      and re.archived_at is null
      and i.recurring_period >= re.starts_at
      and (re.generated_through is null or i.recurring_period > re.generated_through)
  ),
  inserted as (
    insert into public.transactions (
      type, amount, date, description, account_id, category_id, payment_method,
      invoice_month, purchase_id, installment_number, installment_count, recurring_id, recurring_period
    )
    select
      'expense', d.amount, d.date, d.description, d.account_id, d.category_id, d.payment_method,
      case when d.payment_method = 'credit' then d.invoice_month end,
      case when d.payment_method = 'credit' then gen_random_uuid() end,
      case when d.payment_method = 'credit' then 1 end,
      case when d.payment_method = 'credit' then 1 end,
      d.id, d.recurring_period
    from due d
    on conflict (recurring_id, recurring_period) do nothing
    returning 1
  )
  select count(*) into v_count from inserted;

  update public.recurring_expenses re
  set generated_through = m.last_period
  from (
    select recurring_id, max(recurring_period) as last_period
    from jsonb_to_recordset(p_rows) as r(recurring_id uuid, recurring_period date)
    group by recurring_id
  ) m
  where re.id = m.recurring_id
    and re.active
    and re.archived_at is null
    and (re.generated_through is null or m.last_period > re.generated_through);

  return v_count;
end;
$$;

revoke execute on function public.generate_recurring(jsonb) from public, anon;
grant execute on function public.generate_recurring(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Budgets
-- ---------------------------------------------------------------------------

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid not null,
  amount bigint not null check (amount >= 0),
  -- Financial month (named after the month it ends in, stored as its 1st day) this value starts in.
  starts_at date not null check (extract(day from starts_at) = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete restrict,
  unique (category_id, starts_at)
);

create function public.validate_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.category_kind;
begin
  select c.kind into v_kind from public.categories c where c.id = new.category_id;
  if v_kind is distinct from 'expense' then
    raise exception 'budgets only apply to expense categories' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger budgets_validate
  before insert or update on public.budgets
  for each row execute function public.validate_budget();

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

alter table public.budgets enable row level security;

-- Budget history is kept: no delete policy on purpose (set the amount to 0 to stop budgeting).
create policy "budgets_select_own" on public.budgets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "budgets_insert_own" on public.budgets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "budgets_update_own" on public.budgets
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.budgets to authenticated;
revoke all on public.budgets from anon;

-- Spending per category and day, so the app can sum budgets per financial month (whose start day
-- is a user setting) without downloading every transaction. Transfers, including invoice
-- payments, are never spending (rules 1 and 7).
create view public.daily_expenses
with (security_invoker = true)
as
select t.user_id, t.category_id, t.date, sum(t.amount)::bigint as amount
from public.transactions t
where t.type = 'expense'
group by t.user_id, t.category_id, t.date;

grant select on public.daily_expenses to authenticated;
revoke all on public.daily_expenses from anon;
