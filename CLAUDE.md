# CLAUDE.md

GRANA is a personal finance PWA (Brazil, BRL) replacing spreadsheets, with a shared "MÔNEY" module for couples.
**Read [PRD.md](PRD.md) before implementing any feature** — it is the source of truth for product behavior.

## Stack

- **Frontend:** Vite + React + TypeScript (strict), React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS + shadcn/ui, date-fns, `vite-plugin-pwa`.
- **Backend:** Supabase only (Postgres, Auth, Row Level Security, `pg_cron` / Edge Functions when server-side jobs are needed). No custom server.
- **Tests:** Vitest for domain logic; pgTAP or SQL tests for RLS and database functions when relevant.
- **Hosting:** static deploy (Vercel / Cloudflare Pages). Must fit Supabase free tier.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 (port matches `auth.site_url` in `supabase/config.jsonc`). |
| `npm run build` | Typecheck + production build (with service worker). |
| `npm run typecheck` / `npm run lint` / `npm test` | TypeScript, oxlint, Vitest. |
| `npx supabase migration new <name>` | New migration in `supabase/migrations/`. |
| `npx supabase db push --remote` | Apply migrations to the linked remote project (without `--remote` the CLI targets the local Docker stack). |
| `npm run db:types` | Regenerate `src/lib/database.types.ts` from the linked project (after `db push --remote`). |

Env: copy `.env.example` to `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).

## Project layout

- `src/app/` — router and app shell (header nav on desktop, bottom nav + "+" button on mobile).
- `src/features/<feature>/` — pages, `api.ts` (TanStack Query hooks over Supabase) and forms per feature: auth, home, accounts (incl. cards), invoices, budgets, recurring, money (MÔNEY), categories, transactions, settings, profile.
- The transaction dialog is global: open it with `useQuickAdd()` (`openNew` / `openEdit`) from `transactions/quick-add-context`.
- `src/domain/` — pure business rules + tests (`accounts`, `calendar`, `financial-month`, `money`, `transactions`, `card-cycle`, `installments`, `invoices`, `recurring`, `budgets`, `shared-expenses`).
- `src/lib/` — Supabase client, DB types, `unwrap`/`dbErrorMessage`, utils. `src/components/` — shared app components; `src/components/ui/` — shadcn (generated; add with `npx shadcn add <name>`).
- Dates are `YYYY-MM-DD` strings handled by `domain/calendar` (no `Date` math); "today" is `todayInSaoPaulo()`.
- Forms use native `<select>` (`SelectField`) for better pickers on phones.
- Routes and UI copy are pt-BR (`/entrar`, `/cadastro`, `/lancamentos`, `/contas`, `/categorias`, `/configuracoes`…).
- No Docker locally: to check a migration, apply it on PGlite with a stub `auth` schema (`auth.users`, `auth.uid()`, `auth.jwt()`, roles `anon`/`authenticated`) before `db push --remote`.

## Git

- Commits authored by the user only — **no `Co-Authored-By` / Claude attribution** in commits or PRs.
- Split commits by category with conventional prefixes: `chore(setup)`, `feat(db)`, `feat(auth)`, `feat(frontend)`, `feat(domain)`, `test(...)`, `docs`, `feat(money)`…

## Conventions

- **Code in English** (tables, columns, variables, files). **UI text in pt-BR.**
- **Money is always integer cents** (`bigint` in Postgres, `number` in TS). Never use floats for money. Format only at the UI edge with `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- Dates for transactions are `date` (no time). Timezone: `America/Sao_Paulo`.
- Database changes only via migrations in `supabase/migrations/`. Regenerate TS types (`supabase gen types`) after each migration.
- Every user-owned table has `user_id` (or `space_id` for MÔNEY) and **RLS enabled with explicit policies**. Never ship a table without RLS.
- Used entities (accounts, categories, cards) are **archived** (`archived_at`), never hard-deleted.
- Keep domain rules (invoice cycle, financial month, installments, budget rollover, split) as **pure, unit-tested functions** in `src/domain/`, independent of React and Supabase.
- Mobile-first layouts; the quick-add ("+") flow must stay fast and short.

## Domain model (initial)

| Table | Purpose |
|---|---|
| `profiles` | User settings, incl. `financial_month_start_day` (1–28, default 1 = calendar month; the owner uses 1). Independent from each card's closing/due cycle. |
| `accounts` | `type`: `checking` \| `wallet` \| `credit_card` \| `shared` (type can't change; `shared` is the member's MÔNEY account, created only by the MÔNEY RPCs, hidden from forms and from "Saldo nas contas"). `initial_balance` (always 0 for cards). `include_in_total` (checking/wallet only; false = savings/investment pot left out of "Saldo nas contas", see `domain/accounts`). Cards have optional `credit_limit` and `default_payment_account_id` (a checking account). Composite FKs `(id, user_id)` keep transactions on the owner's own accounts/categories. View `account_balances` (security_invoker) gives each balance; a card's balance is −purchases + payments. Create/edit cards through RPC `save_card` (card + cycle in one call). |
| `card_cycles` | History of a card's `closing_day`/`due_day`, each valid from invoice month `starts_at` (1st of a month) onward. |
| `categories` | `kind`: `income` \| `expense`. Name, color, icon. No subcategories. |
| `transactions` | `type`: `income` \| `expense` \| `transfer`. `amount` (cents, positive), `date`, `account_id`, `to_account_id` (transfers), `category_id`, `payment_method` (`cash` \| `debit` \| `credit` \| `pix` \| `shared`; wallet→cash, checking→pix/debit, card→credit, MÔNEY account→shared). Card entries carry `invoice_month` (1st of the month the invoice closes in): credit purchases, transfers to a card (invoice payments) and card → MÔNEY transfers (shared expense paid with the card; counted as a card purchase). Credit purchases: one row per installment sharing `purchase_id`, with `installment_number`/`installment_count` (1 = à vista). `competence_date` (generated: `invoice_month` for card purchases, else `date`) is what monthly totals and `daily_expenses` use; never write it (use `asInput` when re-sending a saved row). `recurring_id`/`recurring_period` mark generated recurring expenses. `shared_expense_id` marks rows mirrored from MÔNEY: written only by its RPCs; a member may change only their own account/card and category there. Replace/delete a purchase as a group with RPC `replace_transactions`. |
| Invoices | **No table.** An invoice is (card, `invoice_month`); its dates come from `card_cycles` (`src/domain/card-cycle.ts`) and its totals from view `invoice_totals` (`total` purchases, `paid` payments). |
| `recurring_expenses` | Fixed expenses: description, amount, `day` (1–31, clamped), `interval_months` (1, 2, 3, 6, 12; occurrences in `starts_at` + k × interval), category, account, payment method, `starts_at` (first month), `active` (pause), `archived_at` (end), `generated_through` (last month generated). Generated transactions carry `recurring_id` + `recurring_period` (unique). RPC `generate_recurring` inserts occurrences computed by the app. `space_id` = shared in MÔNEY: generated as a 50/50 shared entry paid by the owner (`save_shared_expense` with `p_recurring_id`), not by `generate_recurring`. |
| `budgets` | Monthly amount per expense category, versioned by `starts_at` financial month (upsert on `(category_id, starts_at)`; past months keep their value; 0 = stop budgeting). Spending per financial month comes from view `daily_expenses` (expenses per category and day). |
| `spaces`, `space_members`, `space_invites` | MÔNEY space: at most 2 members, one space per user. A member has `display_name`, `money_account_id` (their `shared` account) and `default_account_id` (checking/wallet used when the other records something they paid or received). Invites are by e-mail but **no e-mail is sent**: the invitee sees it when signed in with that address (RLS via `auth.jwt() ->> 'email'`). RPCs `create_space`, `invite_to_space`, `accept_space_invite`; membership checks in policies use `is_space_member`. |
| `shared_expenses`, `shared_expense_shares` | MÔNEY entries: date, description, total, `paid_by`, `category_name`; `kind`: `expense` \| `settlement` (the receiver's share is the total). Each share holds the member's own `category_id`. Written only by RPCs `save_shared_expense` / `delete_shared_expense` (security definer, membership-checked), which mirror the entry into both ledgers: payer → transfer (account/card → MÔNEY account) of the total; each share of an expense → expense from the MÔNEY account; settlement receiver → transfer (MÔNEY account → account). So a member's MÔNEY account balance is their running balance. |

## Business rules (easy to get wrong — keep tests for each)

1. **No double counting on credit cards.** A card purchase is the expense. Paying the invoice is a `transfer` (checking → card) and is **never** counted as expense or in budgets. Card purchases count in their invoice month (see rule 2 and PRD §6.1 example).
2. **Financial month.** Starts on `financial_month_start_day` and is named after the month it ends in (26/11–25/12 = December). Budgets, monthly totals and the transactions list use the **competence date** (`competenceDate` / generated column `transactions.competence_date`): card purchases count in their **invoice month** (each installment in its own invoice; the 1st of the invoice month falls in the financial month of the same name); everything else on its date. Cash-flow view lives on the invoices screen. Changing the start day applies from the next financial month; the transition month stretches/shrinks to connect the periods; past months are never recalculated.
3. **Invoice assignment.** `day(purchase) <= closing_day` → invoice closing that month; else next month. Due date is in the closing month if `due_day > closing_day`, else the following month. Clamp days to the month's last day. Users may manually move a purchase to another invoice. Changing `closing_day`/`due_day` applies only from a user-chosen future invoice onward (keep the history of card date settings); existing invoices keep their dates. Don't enforce bank-specific rules for date changes.
4. **Installments.** Split total cents by N; rounding remainder goes to the first installment. Editing/deleting the purchase affects all installments.
5. **Budget rollover.** `balance(month) = budget(month) + balance(previous month) − spent(month)`. Positive and negative balances both carry over. `budget(month)` is the latest version with `starts_at <= month`.
6. **Recurring expenses** (monthly or every N months) are generated by the app when it opens (`useRecurringGenerator`), catching up missed months, idempotently (unique on `recurring_id` + period, and `generated_through` so a deleted occurrence never comes back). Pausing skips the months missed while paused; editing affects only future occurrences.
7. **Transfers** never affect income/expense totals.
8. **MÔNEY.** Default split 50/50, editable per entry. Settlements count 100% to the paid/received side. Running balance from the viewer's perspective: positive (green) = the other owes me; negative (red) = I owe. When I pay a shared expense from my account, the account loses the full amount but **only my share** counts in my budget. When the other member pays, no account of mine moves, but my share still counts in my budget under the **same category the payer chose** (matched by name in my categories; created for me if missing).
9. **Credit limit.** `available = credit_limit − unpaid card purchases (incl. future installments)`. Invoice payments free up the limit.

## Working agreements

- Follow the roadmap phases in PRD.md §8; don't build later-phase features early.
- Open questions are listed in PRD.md §9 — ask instead of assuming when touching those areas, and record the decision there.
- When a product decision changes, update PRD.md (and this file, if it affects conventions or rules) in the same change.
