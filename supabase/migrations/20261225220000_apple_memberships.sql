-- Apple in-app subscriptions, kept apart from the Stripe-owned `subscriptions`
-- table. Only the server writes here, after checking with Apple.
create table public.apple_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_token uuid not null unique default gen_random_uuid(),
  original_transaction_id text unique,
  product_id text,
  environment text check (environment in ('Production', 'Sandbox')),
  expires_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.apple_memberships enable row level security;
create policy apple_memberships_select_own on public.apple_memberships
  for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.apple_memberships from anon, authenticated;
grant select on public.apple_memberships to authenticated;
grant all on public.apple_memberships to service_role;
