-- source: supabase/schemas/165_billing_usage_ledger.sql
-- OUR DESIGN: append-only usage ledger. No destructive statements;
-- force RLS with a service-role-only api view. Deployed migrations are
-- never edited; corrections go forward.
-- Append-only usage ledger for plan entitlements (ADR-0002/0003).
--
-- Every billable action writes one immutable event: RESERVE before a
-- high-cost call, SETTLE when the result is saved and passes QA, RELEASE on
-- provider failure / internal retry / QA rejection. Balance is DERIVED from
-- these events, never a mutable counter. Idempotency key is unique per
-- organization so a replay cannot double-count.
--
-- No direct client access: force RLS, no role granted on the base table, and
-- a service-role-only `api` view for server-verified use. The tenant reads
-- its own entitlement projection from `app.paddle_entitlements` (existing RLS).

create table app.billing_usage_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  metric_key text not null,
  event_kind text not null,
  quantity integer not null,
  idempotency_key text not null,
  source_object_id text,
  billing_period text not null,
  occurred_at timestamptz not null default now(),
  provider_cost_cents integer not null default 0,
  constraint billing_usage_metric_check
    check (metric_key in (
      'shop_locations', 'seats', 'new_projects_per_month',
      'ai_image_credits_per_month', 'raw_signals_per_month',
      'places_enrichments_per_month'
    )),
  constraint billing_usage_kind_check
    check (event_kind in ('RESERVE', 'SETTLE', 'RELEASE')),
  constraint billing_usage_quantity_positive check (quantity > 0),
  constraint billing_usage_cost_nonnegative check (provider_cost_cents >= 0),
  constraint billing_usage_period_check
    check (billing_period ~ '^[0-9]{4}-[0-9]{2}$'),
  constraint billing_usage_source_shape
    check (source_object_id is null or (btrim(source_object_id) <> '' and length(source_object_id) <= 200)),
  constraint billing_usage_idempotency_unique
    unique (organization_id, idempotency_key)
);

create index billing_usage_balance_idx
  on app.billing_usage_events (organization_id, metric_key, billing_period);

alter table app.billing_usage_events enable row level security;
alter table app.billing_usage_events force row level security;

revoke all on app.billing_usage_events from public, anon, authenticated, service_role;
revoke all on app.billing_usage_events_id_seq from public, anon, authenticated, service_role;

create view api.billing_usage_events as
select
  organization_id,
  metric_key,
  event_kind,
  quantity,
  idempotency_key,
  source_object_id,
  billing_period,
  occurred_at,
  provider_cost_cents
from app.billing_usage_events;

grant select, insert on api.billing_usage_events to service_role;
revoke all on api.billing_usage_events from public, anon, authenticated;
