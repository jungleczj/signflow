-- source: supabase/schemas/161_billing_plan_catalog.sql
-- OUR DESIGN: server-side SaaS plan catalog. Display prices are parsed from
-- the frozen landing artifact; the sandbox price ID is a placeholder baseline
-- until three plan-specific Paddle prices are supplied (then a new forward
-- migration updates rows; deployed migrations are never edited).
-- SaaS plan catalog: the server-side source of truth for plan display prices
-- and Paddle price IDs (ADR-0003). Paddle remains authoritative for actual
-- charged amounts; this table is only what SignFlow *offers* and *verifies*.
--
-- The public landing page reads display values server-side, and the checkout
-- intent reads the price ID server-side. A browser never supplies a price or
-- a price ID: it sends only a plan key from a fixed allow-list. The webhook
-- then checks the provider-billed item against the price ID stored on the
-- intent, so a tampered client price cannot grant entitlements.

create table app.billing_plans (
  id bigint generated always as identity primary key,
  environment text not null,
  plan_key text not null,
  display_monthly_cents integer not null,
  display_annual_cents integer not null,
  paddle_price_id text not null,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint billing_plans_environment_check
    check (environment in ('sandbox', 'live')),
  constraint billing_plans_plan_key_check
    check (plan_key in ('starter', 'growth', 'scale')),
  constraint billing_plans_monthly_positive
    check (display_monthly_cents > 0),
  constraint billing_plans_annual_positive
    check (display_annual_cents > 0),
  constraint billing_plans_price_id_not_blank
    check (btrim(paddle_price_id) <> ''),
  constraint billing_plans_environment_plan_unique
    unique (environment, plan_key)
);

create index billing_plans_lookup_idx
  on app.billing_plans (environment, plan_key) where active;

alter table app.billing_plans enable row level security;
alter table app.billing_plans force row level security;

-- No direct client access. Reads and writes go through the service-role-only
-- `api` view below using the server-side admin client.
revoke all on app.billing_plans from public, anon, authenticated, service_role;
revoke all on app.billing_plans_id_seq from public, anon, authenticated, service_role;

-- PostgREST exposes only `api`; expose a narrow service-role view.
create view api.billing_plans as
select
  environment,
  plan_key,
  display_monthly_cents,
  display_annual_cents,
  paddle_price_id,
  active,
  updated_at
from app.billing_plans;

grant select, insert, update on api.billing_plans to service_role;
revoke all on api.billing_plans from public, anon, authenticated;


-- Initial catalog rows. Idempotent by unique (environment, plan_key).
insert into app.billing_plans
  (environment, plan_key, display_monthly_cents, display_annual_cents, paddle_price_id, active)
values
  ('sandbox', 'starter', 24900, 22400, 'pri_01m92zfqa3a5tm6yzhgzyey19h', true),
  ('sandbox', 'growth', 64900, 58400, 'pri_01m92zfqa3a5tm6yzhgzyey19h', true),
  ('sandbox', 'scale', 149900, 134900, 'pri_01m92zfqa3a5tm6yzhgzyey19h', true)
on conflict (environment, plan_key) do nothing;
