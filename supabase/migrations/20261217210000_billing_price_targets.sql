-- Operator-owned target prices for both merchants of record (ADR-0016 follow-up).
--
-- The public plan cards must repaint only after the selected provider has
-- accepted a price change. Writing app.billing_plans directly broadcasts
-- immediately from the existing row trigger, so it cannot express "pending".
-- This table holds the desired prices; the sync script pushes them to CREEM or
-- Paddle first and only then writes app.billing_plans, whose trigger performs
-- the realtime broadcast. The script never writes a live price on failure.
--
-- One row per environment/provider/plan. No api view and no anon/authenticated
-- privileges: only the service role used by the sync script may read or write.

create table if not exists app.billing_plan_price_targets (
  environment text not null
    check (environment in ('sandbox', 'live')),
  provider text not null
    check (provider in ('creem', 'paddle')),
  plan_key text not null
    check (plan_key in ('starter', 'growth', 'scale')),
  monthly_cents integer not null
    check (monthly_cents > 0),
  annual_cents integer not null
    check (annual_cents > 0),
  synced_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (environment, provider, plan_key)
);

alter table app.billing_plan_price_targets enable row level security;

revoke all on table app.billing_plan_price_targets from public, anon, authenticated;
grant select, insert, update, delete on table app.billing_plan_price_targets to service_role;

comment on table app.billing_plan_price_targets is
  'Desired catalog prices. The sync script pushes to the provider and only then updates app.billing_plans.';
