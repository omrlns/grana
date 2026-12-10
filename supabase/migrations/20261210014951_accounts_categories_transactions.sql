-- Phase 1: accounts, categories, transactions (income, expense, transfer) and balances.
-- Credit cards, invoices and installments come in phase 2 (enum values are added then).

create type public.account_type as enum ('checking', 'wallet');
create type public.category_kind as enum ('income', 'expense');
create type public.transaction_type as enum ('income', 'expense', 'transfer');
create type public.payment_method as enum ('cash', 'debit', 'pix');

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type public.account_type not null,
  color text not null default '#0f766e' check (color ~ '^#[0-9a-fA-F]{6}$'),
  initial_balance bigint not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of composite foreign keys, so a transaction can only use its owner's accounts.
  unique (id, user_id)
);

create unique index accounts_user_name_key on public.accounts (user_id, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind public.category_kind not null,
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'circle' check (icon ~ '^[a-z0-9-]{1,40}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Names are unique per user and kind (MÔNEY later matches categories by name).
create unique index categories_user_kind_name_key on public.categories (user_id, kind, lower(btrim(name)));

-- ---------------------------------------------------------------------------
-- Transactions
-- ---------------------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type public.transaction_type not null,
  amount bigint not null check (amount > 0),
  date date not null,
  description text not null default '' check (char_length(description) <= 200),
  account_id uuid not null,
  to_account_id uuid,
  category_id uuid,
  payment_method public.payment_method,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (to_account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete restrict,

  -- Shape of each transaction type (PRD §4.1).
  constraint transactions_shape check (
    (type = 'transfer'
      and to_account_id is not null and to_account_id <> account_id
      and category_id is null and payment_method is null)
    or (type = 'income'
      and to_account_id is null and category_id is not null and payment_method is null)
    or (type = 'expense'
      and to_account_id is null and category_id is not null and payment_method is not null)
  )
);

create index transactions_user_date_idx on public.transactions (user_id, date desc, created_at desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_to_account_idx on public.transactions (to_account_id) where to_account_id is not null;
create index transactions_category_idx on public.transactions (category_id) where category_id is not null;

-- Rules that need other tables: category kind must match the transaction type, and the
-- payment method must fit the account (cash → wallet; pix/debit → checking).
create function public.validate_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind public.category_kind;
  v_account_type public.account_type;
begin
  if new.category_id is not null then
    select c.kind into v_kind from public.categories c where c.id = new.category_id;
    if v_kind::text is distinct from new.type::text then
      raise exception 'category kind (%) does not match transaction type (%)', v_kind, new.type
        using errcode = '23514';
    end if;
  end if;

  if new.payment_method is not null then
    select a.type into v_account_type from public.accounts a where a.id = new.account_id;
    if (new.payment_method = 'cash') is distinct from (v_account_type = 'wallet') then
      raise exception 'payment method % is not allowed for % accounts', new.payment_method, v_account_type
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger transactions_validate
  before insert or update on public.transactions
  for each row execute function public.validate_transaction();

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Accounts and categories are archived, never deleted: no delete policy on purpose.
-- ---------------------------------------------------------------------------

alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;

create policy "accounts_select_own" on public.accounts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "accounts_insert_own" on public.accounts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "accounts_update_own" on public.accounts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "categories_select_own" on public.categories
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "categories_insert_own" on public.categories
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "categories_update_own" on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "transactions_select_own" on public.transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "transactions_insert_own" on public.transactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transactions_update_own" on public.transactions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "transactions_delete_own" on public.transactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Balances: initial balance + income − expenses ± transfers (PRD §4.5).
-- security_invoker makes the view respect the caller's RLS.
-- ---------------------------------------------------------------------------

create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  (a.initial_balance + coalesce(sum(
    case
      when t.type = 'income' then t.amount
      when t.type = 'expense' then -t.amount
      when t.type = 'transfer' and t.account_id = a.id then -t.amount
      when t.type = 'transfer' and t.to_account_id = a.id then t.amount
      else 0
    end
  ), 0))::bigint as balance
from public.accounts a
left join public.transactions t
  on t.account_id = a.id or t.to_account_id = a.id
group by a.id;

-- ---------------------------------------------------------------------------
-- Grants (explicit, in case automatic API grants are turned off).
-- ---------------------------------------------------------------------------

grant select, insert, update on public.accounts to authenticated;
grant select, insert, update on public.categories to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;
grant select on public.account_balances to authenticated;
revoke all on public.accounts, public.categories, public.transactions, public.account_balances from anon;

-- ---------------------------------------------------------------------------
-- Default records for new users: a wallet and a starter set of categories.
-- ---------------------------------------------------------------------------

create function public.create_default_records(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.accounts (user_id, name, type, color)
  values (p_user_id, 'Carteira', 'wallet', '#ca8a04')
  on conflict do nothing;

  insert into public.categories (user_id, name, kind, color, icon)
  values
    (p_user_id, 'Mercado',      'expense', '#16a34a', 'shopping-cart'),
    (p_user_id, 'Alimentação',  'expense', '#ea580c', 'utensils'),
    (p_user_id, 'Transporte',   'expense', '#2563eb', 'car'),
    (p_user_id, 'Moradia',      'expense', '#7c3aed', 'house'),
    (p_user_id, 'Contas',       'expense', '#0891b2', 'receipt'),
    (p_user_id, 'Saúde',        'expense', '#dc2626', 'heart-pulse'),
    (p_user_id, 'Lazer',        'expense', '#db2777', 'party-popper'),
    (p_user_id, 'Estudos',      'expense', '#4f46e5', 'graduation-cap'),
    (p_user_id, 'Compras',      'expense', '#ca8a04', 'shopping-bag'),
    (p_user_id, 'Outros',       'expense', '#64748b', 'circle'),
    (p_user_id, 'Salário',      'income',  '#16a34a', 'wallet'),
    (p_user_id, 'Freelance',    'income',  '#0d9488', 'briefcase'),
    (p_user_id, 'Rendimentos',  'income',  '#2563eb', 'trending-up'),
    (p_user_id, 'Outros',       'income',  '#64748b', 'circle')
  on conflict do nothing;
end;
$$;

-- Internal only: never callable through the API with someone else's id.
revoke execute on function public.create_default_records(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'display_name');
  perform public.create_default_records(new.id);
  return new;
end;
$$;

-- Users who signed up before this migration get the defaults too.
select public.create_default_records(u.id)
from auth.users u
where not exists (select 1 from public.categories c where c.user_id = u.id);
