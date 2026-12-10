-- Phase 2: credit cards. Enum values live in their own migration because a value added with
-- ALTER TYPE cannot be used in the same transaction that adds it.

alter type public.account_type add value if not exists 'credit_card';
alter type public.payment_method add value if not exists 'credit';
