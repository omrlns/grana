-- Recurring expenses repeating every N months (e.g. family plans paid twice a year).
--   The series is anchored on `starts_at`: occurrences fall in starts_at + k × interval_months.
--   Generation stays in the app (rule 6); generate_recurring and generated_through are unchanged.

alter table public.recurring_expenses
  add column interval_months smallint not null default 1
    check (interval_months in (1, 2, 3, 6, 12));

comment on column public.recurring_expenses.interval_months is
  'Months between occurrences: 1 = monthly, 6 = twice a year, 12 = yearly. Counted from starts_at.';
