-- Card purchases count in their invoice's month (PRD §6.2, revised): budgets, monthly totals and
-- the transactions list follow the card, not the purchase date. Each installment already carries
-- its own invoice_month (1st of the month), which always falls inside the financial month with
-- the same name, whatever the start day. Everything else keeps counting on its date.
-- Mirrors competenceDate() in src/domain/transactions.ts.

alter table public.transactions
  add column competence_date date generated always as (
    case when type = 'expense' and invoice_month is not null then invoice_month else date end
  ) stored;

create index transactions_user_competence_date_idx on public.transactions (user_id, competence_date);

comment on column public.transactions.competence_date is
  'Date the transaction counts on in monthly totals and budgets: invoice_month for card purchases, else date.';

-- Spending per category and day, now on the competence date (column name kept for the app).
create or replace view public.daily_expenses
with (security_invoker = true)
as
select t.user_id, t.category_id, t.competence_date as date, sum(t.amount)::bigint as amount
from public.transactions t
where t.type = 'expense'
group by t.user_id, t.category_id, t.competence_date;
