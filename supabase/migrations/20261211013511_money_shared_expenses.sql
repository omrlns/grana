-- Phase 4: MÔNEY, shared expenses for a couple.
--
-- Model:
-- * A space has at most two members; a user belongs to at most one space. Invites are by e-mail:
--   the invitee sees the invite when signed in with that address (no e-mail is sent).
-- * Each member has a personal account of type 'shared' (named MÔNEY). Its balance is the
--   member's position with the couple: positive = the other owes me; negative = I owe.
-- * A shared entry (shared_expenses) has a total, who paid, and each member's share
--   (shared_expense_shares). Settlements give the whole total to the receiver's share.
--   For the viewer: delta = (paid by me ? total : 0) − my share.
-- * Every entry is mirrored in each member's own ledger (transactions with shared_expense_id),
--   written only by the RPCs below:
--     - the payer: transfer (paying account or card → MÔNEY account) of the total;
--     - each member with a share in an expense: expense of the share from the MÔNEY account, in
--       their own category (matched by name for the other member; created if missing);
--     - the settlement receiver: transfer (MÔNEY account → receiving account) of the total.
--   So the payer's account loses the full amount, only each member's share counts in their
--   budget (rule 8), and transfers never count as spending (rules 1 and 7).
-- * Members may change only the account/card and category of their own mirrored rows; anything
--   else is edited in MÔNEY, which rewrites both ledgers.

-- ---------------------------------------------------------------------------
-- Spaces, members, invites
-- ---------------------------------------------------------------------------

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'MÔNEY' check (char_length(btrim(name)) between 1 and 60),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  -- The member's own MÔNEY account (type 'shared').
  money_account_id uuid not null,
  -- Account used when the other member records an expense this member paid (checking/wallet).
  default_account_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id),
  -- One space per user.
  unique (user_id),
  foreign key (money_account_id, user_id) references public.accounts (id, user_id) on delete restrict,
  foreign key (default_account_id, user_id) references public.accounts (id, user_id) on delete restrict
);

create table public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+$'),
  invited_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  invited_by_name text not null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);

create index space_invites_email_idx on public.space_invites (lower(email)) where accepted_at is null;

-- Membership check for policies (security definer: avoids recursive RLS on space_members).
create function public.is_space_member(p_space_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.space_members m where m.space_id = p_space_id and m.user_id = (select auth.uid())
  );
$$;

-- The default account must be the member's checking account or wallet.
create function public.validate_space_member()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type public.account_type;
begin
  select a.type into v_type from public.accounts a where a.id = new.default_account_id;
  if v_type is null or v_type not in ('checking', 'wallet') then
    raise exception 'the default MÔNEY account must be a checking account or the wallet' using errcode = '23514';
  end if;
  select a.type into v_type from public.accounts a where a.id = new.money_account_id;
  if v_type is distinct from 'shared' then
    raise exception 'money_account_id must be a MÔNEY account' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger space_members_validate
  before insert or update on public.space_members
  for each row execute function public.validate_space_member();

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;

-- Spaces and memberships are created by RPCs only.
create policy "spaces_select_member" on public.spaces
  for select to authenticated using (public.is_space_member(id));

create policy "space_members_select_member" on public.space_members
  for select to authenticated using (public.is_space_member(space_id));
create policy "space_members_update_own" on public.space_members
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Invites: visible to the space's members and to the invited e-mail; members can cancel them.
create policy "space_invites_select" on public.space_invites
  for select to authenticated
  using (public.is_space_member(space_id) or lower(email) = lower((select auth.jwt()) ->> 'email'));
create policy "space_invites_delete_member" on public.space_invites
  for delete to authenticated using (public.is_space_member(space_id) and accepted_at is null);

grant select on public.spaces to authenticated;
grant select on public.space_members to authenticated;
grant update (display_name, default_account_id) on public.space_members to authenticated;
grant select, delete on public.space_invites to authenticated;
revoke all on public.spaces, public.space_members, public.space_invites from anon;

-- ---------------------------------------------------------------------------
-- Shared entries
-- ---------------------------------------------------------------------------

create type public.shared_kind as enum ('expense', 'settlement');

create table public.shared_expenses (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  kind public.shared_kind not null,
  date date not null,
  description text not null default '' check (char_length(description) <= 200),
  total bigint not null check (total > 0),
  paid_by uuid not null,
  -- Expenses: name of the category chosen by whoever recorded it (each member's own category
  -- is on their share).
  category_name text,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Shared recurring expenses: one entry per month.
  recurring_id uuid references public.recurring_expenses (id) on delete restrict,
  recurring_period date check (recurring_period is null or extract(day from recurring_period) = 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (space_id, paid_by) references public.space_members (space_id, user_id) on delete restrict,
  check ((kind = 'expense') = (category_name is not null)),
  check ((recurring_id is null) = (recurring_period is null)),
  unique (recurring_id, recurring_period)
);

create index shared_expenses_space_date_idx on public.shared_expenses (space_id, date desc, created_at desc);

create table public.shared_expense_shares (
  shared_expense_id uuid not null references public.shared_expenses (id) on delete cascade,
  space_id uuid not null,
  user_id uuid not null,
  amount bigint not null check (amount >= 0),
  -- The member's own category for their share (expenses only).
  category_id uuid,
  primary key (shared_expense_id, user_id),
  foreign key (space_id, user_id) references public.space_members (space_id, user_id) on delete restrict,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete restrict
);

create trigger shared_expenses_set_updated_at
  before update on public.shared_expenses
  for each row execute function public.set_updated_at();

alter table public.shared_expenses enable row level security;
alter table public.shared_expense_shares enable row level security;

-- Written by RPCs only.
create policy "shared_expenses_select_member" on public.shared_expenses
  for select to authenticated using (public.is_space_member(space_id));
create policy "shared_expense_shares_select_member" on public.shared_expense_shares
  for select to authenticated using (public.is_space_member(space_id));

grant select on public.shared_expenses, public.shared_expense_shares to authenticated;
revoke all on public.shared_expenses, public.shared_expense_shares from anon;

-- ---------------------------------------------------------------------------
-- Mirrored rows in each member's ledger
-- ---------------------------------------------------------------------------

alter table public.transactions
  add column shared_expense_id uuid references public.shared_expenses (id) on delete cascade;

create index transactions_shared_expense_idx on public.transactions (shared_expense_id)
  where shared_expense_id is not null;

alter table public.recurring_expenses
  add column space_id uuid references public.spaces (id) on delete set null;

-- Rows touching MÔNEY are written only inside the RPCs, which turn this flag on.
create function public.in_shared_sync()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('grana.shared_sync', true), '') = 'on';
$$;

-- Accounts (replaces the phase 2 version): type is fixed; the default payment account of a card is
-- a checking account; MÔNEY accounts are only created by the MÔNEY RPCs.
create or replace function public.validate_account()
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

  if tg_op = 'INSERT' and new.type = 'shared' and not public.in_shared_sync() then
    raise exception 'MÔNEY accounts are created by MÔNEY' using errcode = '42501';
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

-- Transactions (replaces the phase 2 version):
-- * category kind matches the transaction type
-- * payment method fits the account: wallet → cash; checking → pix/debit; card → credit;
--   MÔNEY → shared
-- * cards take credit purchases, invoice payments, and pay shared expenses (card → MÔNEY transfer,
--   which belongs to an invoice like a purchase); no income, no other transfers out
-- * invoice_month is set exactly on credit purchases and transfers to or from a card
-- * anything touching a MÔNEY account comes from a shared entry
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
  if new.to_account_id is not null then
    select a.type into v_to_type from public.accounts a where a.id = new.to_account_id;
  end if;

  if (v_account_type = 'shared' or v_to_type = 'shared') and new.shared_expense_id is null then
    raise exception 'MÔNEY accounts only move through shared expenses' using errcode = '23514';
  end if;

  if new.type = 'expense' then
    if not (
      (v_account_type = 'wallet' and new.payment_method = 'cash')
      or (v_account_type = 'checking' and new.payment_method in ('pix', 'debit'))
      or (v_account_type = 'credit_card' and new.payment_method = 'credit')
      or (v_account_type = 'shared' and new.payment_method = 'shared')
    ) then
      raise exception 'payment method % is not allowed for % accounts', new.payment_method, v_account_type
        using errcode = '23514';
    end if;
    if new.payment_method <> 'credit' and new.invoice_month is not null then
      raise exception 'only credit purchases belong to an invoice' using errcode = '23514';
    end if;

  elsif new.type = 'income' then
    if v_account_type in ('credit_card', 'shared') then
      raise exception 'income cannot go to a % account', v_account_type using errcode = '23514';
    end if;
    if new.invoice_month is not null then
      raise exception 'income does not belong to an invoice' using errcode = '23514';
    end if;

  elsif new.type = 'transfer' then
    if v_account_type = 'credit_card' and v_to_type is distinct from 'shared' then
      raise exception 'transfers cannot leave a credit card' using errcode = '23514';
    end if;
    if (v_to_type = 'credit_card' or v_account_type = 'credit_card') is distinct from (new.invoice_month is not null) then
      raise exception 'transfers to or from a card must reference an invoice (and only those can)'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

-- Mirrored rows: only the RPCs insert or delete them; members may change their own account/card
-- (and its invoice) and category, never the MÔNEY side, amount, date or type.
create function public.protect_shared_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.in_shared_sync() then
    return case tg_op when 'DELETE' then old else new end;
  end if;

  if tg_op = 'INSERT' then
    if new.shared_expense_id is not null then
      raise exception 'MÔNEY entries are created in MÔNEY' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.shared_expense_id is null then
    if tg_op = 'UPDATE' and new.shared_expense_id is not null then
      raise exception 'MÔNEY entries are created in MÔNEY' using errcode = '42501';
    end if;
    return case tg_op when 'DELETE' then old else new end;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'this transaction comes from MÔNEY: delete it there' using errcode = '42501';
  end if;

  if new.shared_expense_id is distinct from old.shared_expense_id
    or new.type is distinct from old.type
    or new.amount is distinct from old.amount
    or new.date is distinct from old.date
    or new.description is distinct from old.description
    or new.purchase_id is distinct from old.purchase_id
    or new.recurring_id is distinct from old.recurring_id
    or (old.payment_method = 'shared' and new.account_id is distinct from old.account_id)
    or (old.type = 'transfer' and exists (
          select 1 from public.accounts a
          where a.type = 'shared'
            and ((a.id = old.account_id and new.account_id is distinct from old.account_id)
              or (a.id = old.to_account_id and new.to_account_id is distinct from old.to_account_id))))
  then
    raise exception 'this transaction comes from MÔNEY: only the account and category can change here'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger transactions_protect_shared
  before insert or update or delete on public.transactions
  for each row execute function public.protect_shared_transaction();

-- Card purchases include card → MÔNEY transfers (shared expenses paid with a card).
create or replace view public.invoice_totals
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
  join public.accounts a on a.id = t.account_id
  where t.invoice_month is not null and a.type = 'credit_card'
  union all
  select t.to_account_id, t.user_id, t.invoice_month, 0::bigint, t.amount
  from public.transactions t
  join public.accounts a on a.id = t.to_account_id
  where t.type = 'transfer' and t.invoice_month is not null and a.type = 'credit_card'
) movements
group by card_id, user_id, invoice_month;

-- Recurring expenses shared in MÔNEY are generated as shared entries (save_shared_expense), not here.
create or replace function public.generate_recurring(p_rows jsonb)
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
      and re.space_id is null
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
    and re.space_id is null
    and (re.generated_through is null or m.last_period > re.generated_through);

  return v_count;
end;
$$;

-- A recurring expense can only be shared in the owner's own space.
create or replace function public.validate_recurring_expense()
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

  if new.space_id is not null and not exists (
    select 1 from public.space_members m where m.space_id = new.space_id and m.user_id = new.user_id
  ) then
    raise exception 'recurring expenses can only be shared in your own MÔNEY space' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPCs (security definer: they write both members' rows, so each one checks membership first)
-- ---------------------------------------------------------------------------

-- The user's MÔNEY account, created on first use.
create function public.ensure_money_account(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select a.id into v_id from public.accounts a where a.user_id = p_user_id and a.type = 'shared' limit 1;
  if v_id is null then
    perform set_config('grana.shared_sync', 'on', true);
    insert into public.accounts (user_id, name, type, color)
    values (p_user_id, 'MÔNEY', 'shared', '#db2777')
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create function public.create_space(p_display_name text, p_default_account_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_space uuid;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.space_members m where m.user_id = v_uid) then
    raise exception 'you are already in a MÔNEY space' using errcode = '23505';
  end if;

  insert into public.spaces (created_by) values (v_uid) returning id into v_space;
  insert into public.space_members (space_id, user_id, display_name, money_account_id, default_account_id)
  values (v_space, v_uid, btrim(p_display_name), public.ensure_money_account(v_uid), p_default_account_id);
  return v_space;
end;
$$;

-- Invites someone by e-mail (replacing a pending invite). No e-mail is sent: the app shows the
-- invite when that person signs in with this address.
create function public.invite_to_space(p_email text)
returns public.space_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_member public.space_members;
  v_invite public.space_invites;
begin
  select * into v_member from public.space_members m where m.user_id = v_uid;
  if v_member.space_id is null then
    raise exception 'create a MÔNEY space first' using errcode = '42501';
  end if;
  if (select count(*) from public.space_members m where m.space_id = v_member.space_id) >= 2 then
    raise exception 'this MÔNEY space is already complete' using errcode = '23514';
  end if;
  if lower(btrim(p_email)) = lower((select auth.jwt()) ->> 'email') then
    raise exception 'invite someone else' using errcode = '23514';
  end if;

  delete from public.space_invites i where i.space_id = v_member.space_id and i.accepted_at is null;
  insert into public.space_invites (space_id, email, invited_by, invited_by_name)
  values (v_member.space_id, lower(btrim(p_email)), v_uid, v_member.display_name)
  returning * into v_invite;
  return v_invite;
end;
$$;

create function public.accept_space_invite(p_invite_id uuid, p_display_name text, p_default_account_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.space_invites;
begin
  select * into v_invite from public.space_invites i
  where i.id = p_invite_id and i.accepted_at is null
    and lower(i.email) = lower((select auth.jwt()) ->> 'email');
  if v_invite.id is null then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.space_members m where m.user_id = v_uid) then
    raise exception 'you are already in a MÔNEY space' using errcode = '23505';
  end if;
  if (select count(*) from public.space_members m where m.space_id = v_invite.space_id) >= 2 then
    raise exception 'this MÔNEY space is already complete' using errcode = '23514';
  end if;

  insert into public.space_members (space_id, user_id, display_name, money_account_id, default_account_id)
  values (v_invite.space_id, v_uid, btrim(p_display_name), public.ensure_money_account(v_uid), p_default_account_id);
  update public.space_invites set accepted_at = now() where id = v_invite.id;
  return v_invite.space_id;
end;
$$;

-- The member's expense category named p_name: reactivated if archived, created if missing.
create function public.category_for_member(p_user_id uuid, p_name text, p_color text, p_icon text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select c.id into v_id from public.categories c
  where c.user_id = p_user_id and c.kind = 'expense' and lower(btrim(c.name)) = lower(btrim(p_name));
  if v_id is null then
    insert into public.categories (user_id, name, kind, color, icon)
    values (p_user_id, btrim(p_name), 'expense', p_color, p_icon)
    returning id into v_id;
  else
    update public.categories set archived_at = null where id = v_id and archived_at is not null;
  end if;
  return v_id;
end;
$$;

-- Rewrites both members' ledger rows for a shared entry. p_my_account_id / p_my_invoice_month
-- pick the caller's paying (or receiving) account; otherwise each member keeps the account
-- already on their row, or their default account.
create function public.sync_shared_ledger(p_id uuid, p_my_account_id uuid, p_my_invoice_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_entry public.shared_expenses;
  v_member public.space_members;
  v_share public.shared_expense_shares;
  v_account uuid;
  v_invoice date;
  v_type public.account_type;
  v_description text;
begin
  select * into v_entry from public.shared_expenses where id = p_id;
  v_description := coalesce(nullif(btrim(v_entry.description), ''), v_entry.category_name, 'Acerto MÔNEY');
  perform set_config('grana.shared_sync', 'on', true);

  for v_member in select * from public.space_members m where m.space_id = v_entry.space_id loop
    -- The member's own side of their transfer, if any, to keep it across edits.
    v_account := null;
    v_invoice := null;
    select case when t.account_id = v_member.money_account_id then t.to_account_id else t.account_id end,
           t.invoice_month
      into v_account, v_invoice
    from public.transactions t
    where t.shared_expense_id = p_id and t.user_id = v_member.user_id and t.type = 'transfer'
    limit 1;

    if v_member.user_id = v_uid and p_my_account_id is not null then
      v_account := p_my_account_id;
      v_invoice := p_my_invoice_month;
    end if;

    select a.type into v_type from public.accounts a
    where a.id = v_account and a.user_id = v_member.user_id and a.archived_at is null;
    -- Unknown, archived, or a card where a card can't be used (receiving, settlements): default.
    if v_type is null
      or (v_type = 'credit_card' and (v_entry.kind = 'settlement' or v_member.user_id <> v_entry.paid_by))
      or (v_type = 'credit_card' and v_invoice is null)
      or v_type = 'shared'
    then
      v_account := v_member.default_account_id;
      v_invoice := null;
    elsif v_type <> 'credit_card' then
      v_invoice := null;
    end if;

    delete from public.transactions t where t.shared_expense_id = p_id and t.user_id = v_member.user_id;

    if v_member.user_id = v_entry.paid_by then
      insert into public.transactions (user_id, type, amount, date, description, account_id, to_account_id, invoice_month, shared_expense_id)
      values (v_member.user_id, 'transfer', v_entry.total, v_entry.date, v_description, v_account, v_member.money_account_id, v_invoice, p_id);
    elsif v_entry.kind = 'settlement' then
      insert into public.transactions (user_id, type, amount, date, description, account_id, to_account_id, shared_expense_id)
      values (v_member.user_id, 'transfer', v_entry.total, v_entry.date, v_description, v_member.money_account_id, v_account, p_id);
    end if;

    select * into v_share from public.shared_expense_shares s where s.shared_expense_id = p_id and s.user_id = v_member.user_id;
    if v_entry.kind = 'expense' and v_share.amount > 0 then
      insert into public.transactions (user_id, type, amount, date, description, account_id, category_id, payment_method, shared_expense_id)
      values (v_member.user_id, 'expense', v_share.amount, v_entry.date, v_description, v_member.money_account_id, v_share.category_id, 'shared', p_id);
    end if;
  end loop;
end;
$$;

-- Creates (p_id null) or updates a shared entry and both members' ledgers.
-- p_shares: [{ "user_id": ..., "amount": ... }] for both members, summing to p_total (expenses;
-- settlements always give the total to the receiver). p_category_id: the caller's own category.
-- With p_recurring_id (the caller's shared recurring expense) the call is idempotent per period.
create function public.save_shared_expense(
  p_kind public.shared_kind,
  p_date date,
  p_description text,
  p_total bigint,
  p_paid_by uuid,
  p_shares jsonb default null,
  p_category_id uuid default null,
  p_id uuid default null,
  p_my_account_id uuid default null,
  p_my_invoice_month date default null,
  p_recurring_id uuid default null,
  p_recurring_period date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_space uuid;
  v_other uuid;
  v_entry public.shared_expenses;
  v_category public.categories;
  v_old_category_name text;
  v_id uuid := p_id;
  v_sum bigint;
  v_count int;
  v_share record;
  v_member_category uuid;
  v_my_type public.account_type;
begin
  select m.space_id into v_space from public.space_members m where m.user_id = v_uid;
  if v_space is null then
    raise exception 'you are not in a MÔNEY space' using errcode = '42501';
  end if;
  select m.user_id into v_other from public.space_members m where m.space_id = v_space and m.user_id <> v_uid;
  if v_other is null then
    raise exception 'invite your partner before recording shared expenses' using errcode = '23514';
  end if;
  if p_paid_by not in (v_uid, v_other) then
    raise exception 'paid_by must be a member of the space' using errcode = '23514';
  end if;

  if p_id is not null then
    select * into v_entry from public.shared_expenses e where e.id = p_id and e.space_id = v_space;
    if v_entry.id is null then
      raise exception 'shared expense not found' using errcode = 'P0002';
    end if;
    v_old_category_name := v_entry.category_name;
  end if;

  if p_recurring_id is not null then
    if not exists (
      select 1 from public.recurring_expenses r
      where r.id = p_recurring_id and r.user_id = v_uid and r.space_id = v_space
    ) then
      raise exception 'recurring expense not found' using errcode = 'P0002';
    end if;
    select e.id into v_id from public.shared_expenses e
    where e.recurring_id = p_recurring_id and e.recurring_period = p_recurring_period;
    if v_id is not null then
      return v_id; -- already generated
    end if;
  end if;

  if p_kind = 'expense' then
    select * into v_category from public.categories c
    where c.id = p_category_id and c.user_id = v_uid and c.kind = 'expense';
    if v_category.id is null then
      raise exception 'choose one of your expense categories' using errcode = '23514';
    end if;

    if p_shares is null or jsonb_typeof(p_shares) <> 'array' or jsonb_array_length(p_shares) <> 2 then
      raise exception 'shares must cover both members and add up to the total' using errcode = '23514';
    end if;
    select count(distinct (s ->> 'user_id')::uuid) filter (where (s ->> 'user_id')::uuid in (v_uid, v_other)),
           coalesce(sum((s ->> 'amount')::bigint), 0)
      into v_count, v_sum
    from jsonb_array_elements(p_shares) s;
    if v_count <> 2 or v_sum <> p_total
      or exists (select 1 from jsonb_array_elements(p_shares) s where (s ->> 'amount')::bigint < 0)
    then
      raise exception 'shares must cover both members and add up to the total' using errcode = '23514';
    end if;
  end if;

  -- The caller's own account: checking/wallet, or a card (with its invoice) to pay an expense.
  if p_my_account_id is not null then
    select a.type into v_my_type from public.accounts a
    where a.id = p_my_account_id and a.user_id = v_uid and a.archived_at is null;
    if v_my_type is null or not (
      v_my_type in ('checking', 'wallet')
      or (v_my_type = 'credit_card' and p_kind = 'expense' and p_paid_by = v_uid and p_my_invoice_month is not null)
    ) then
      raise exception 'choose one of your accounts (a card only to pay an expense, with its invoice)' using errcode = '23514';
    end if;
  end if;

  if v_id is null then
    insert into public.shared_expenses (space_id, kind, date, description, total, paid_by, category_name, created_by, recurring_id, recurring_period)
    values (v_space, p_kind, p_date, btrim(coalesce(p_description, '')), p_total, p_paid_by,
            case when p_kind = 'expense' then v_category.name end, v_uid, p_recurring_id, p_recurring_period)
    returning id into v_id;
  else
    update public.shared_expenses
    set kind = p_kind, date = p_date, description = btrim(coalesce(p_description, '')), total = p_total,
        paid_by = p_paid_by, category_name = case when p_kind = 'expense' then v_category.name end
    where id = v_id;
  end if;

  -- Shares (keep the other member's category unless the category name changed).
  for v_share in
    select m.user_id,
           case
             when p_kind = 'settlement' then case when m.user_id = p_paid_by then 0 else p_total end
             else (select (s ->> 'amount')::bigint from jsonb_array_elements(p_shares) s where (s ->> 'user_id')::uuid = m.user_id)
           end as amount
    from public.space_members m where m.space_id = v_space
  loop
    v_member_category := null;
    if p_kind = 'expense' then
      if v_share.user_id = v_uid then
        v_member_category := v_category.id;
      else
        select s.category_id into v_member_category from public.shared_expense_shares s
        where s.shared_expense_id = v_id and s.user_id = v_share.user_id
          and lower(btrim(v_old_category_name)) = lower(btrim(v_category.name));
        if v_member_category is null then
          v_member_category := public.category_for_member(v_share.user_id, v_category.name, v_category.color, v_category.icon);
        end if;
      end if;
    end if;

    insert into public.shared_expense_shares (shared_expense_id, space_id, user_id, amount, category_id)
    values (v_id, v_space, v_share.user_id, v_share.amount, v_member_category)
    on conflict (shared_expense_id, user_id)
      do update set amount = excluded.amount, category_id = excluded.category_id;
  end loop;

  perform public.sync_shared_ledger(v_id, p_my_account_id, p_my_invoice_month);

  if p_recurring_id is not null then
    update public.recurring_expenses
    set generated_through = p_recurring_period
    where id = p_recurring_id and (generated_through is null or generated_through < p_recurring_period);
  end if;

  return v_id;
end;
$$;

create function public.delete_shared_expense(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.shared_expenses e
    where e.id = p_id and public.is_space_member(e.space_id)
  ) then
    raise exception 'shared expense not found' using errcode = 'P0002';
  end if;
  perform set_config('grana.shared_sync', 'on', true);
  delete from public.shared_expenses where id = p_id;
end;
$$;

-- Internal helpers are not callable from the API.
revoke execute on function public.ensure_money_account(uuid) from public, anon, authenticated;
revoke execute on function public.category_for_member(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.sync_shared_ledger(uuid, uuid, date) from public, anon, authenticated;

revoke execute on function public.is_space_member(uuid) from public, anon;
revoke execute on function public.create_space(text, uuid) from public, anon;
revoke execute on function public.invite_to_space(text) from public, anon;
revoke execute on function public.accept_space_invite(uuid, text, uuid) from public, anon;
revoke execute on function public.save_shared_expense(public.shared_kind, date, text, bigint, uuid, jsonb, uuid, uuid, uuid, date, uuid, date) from public, anon;
revoke execute on function public.delete_shared_expense(uuid) from public, anon;

grant execute on function public.is_space_member(uuid) to authenticated;
grant execute on function public.create_space(text, uuid) to authenticated;
grant execute on function public.invite_to_space(text) to authenticated;
grant execute on function public.accept_space_invite(uuid, text, uuid) to authenticated;
grant execute on function public.save_shared_expense(public.shared_kind, date, text, bigint, uuid, jsonb, uuid, uuid, uuid, date, uuid, date) to authenticated;
grant execute on function public.delete_shared_expense(uuid) to authenticated;
