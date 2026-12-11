-- MÔNEY (phase 4): each member gets a "shared" account that holds their position with the couple,
-- and their share of a shared expense is an expense from that account with payment method 'shared'.
-- New enum values must be committed before use, hence their own migration.
alter type public.account_type add value if not exists 'shared';
alter type public.payment_method add value if not exists 'shared';
