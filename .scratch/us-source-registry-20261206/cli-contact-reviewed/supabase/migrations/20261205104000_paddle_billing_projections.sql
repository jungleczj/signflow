-- source: supabase/schemas/154_paddle_billing_projections.sql
-- Paddle Billing derived projections (ADR-0003).
--
-- Paddle remains the source of truth for customers, subscriptions,
-- transactions, adjustments and tax. These tables store only provider
-- identifiers, verified events and normalized projections. Card data never
-- enters SignFlow. Sandbox and live share schema but never share rows: every
-- row carries an explicit `environment` and projections are keyed by it.

-- Server-created purchase intent. A browser never supplies the organization
-- or entitlement values; it only receives an opaque checkout reference that
-- the webhook resolves here. This keeps client-controlled custom_data out of
-- the authorization path (see ADR-0003 trust boundary).
create table app.paddle_purchase_intents (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  environment text not null,
  checkout_ref text not null,
  price_id text not null,
  plan_key text not null,
  status text not null default 'PENDING',
  provider_transaction_id text,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint paddle_intents_environment_check check (environment in ('sandbox', 'live')),
  constraint paddle_intents_checkout_ref_format check (checkout_ref ~ '^pci_[0-9a-f]{32}$'),
  constraint paddle_intents_status_check check (status in ('PENDING', 'COMPLETED', 'EXPIRED')),
  constraint paddle_intents_plan_not_blank check (btrim(plan_key) <> ''),
  constraint paddle_intents_checkout_ref_unique unique (checkout_ref),
  constraint paddle_intents_transaction_unique unique (environment, provider_transaction_id)
);

create index paddle_intents_org_idx
  on app.paddle_purchase_intents (organization_id, environment, status);

create table app.paddle_provider_events (
  id bigint generated always as identity primary key,
  environment text not null,
  provider_event_id text not null,
  event_type text not null,
  payload_hash text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint paddle_events_environment_check check (environment in ('sandbox', 'live')),
  constraint paddle_events_event_id_not_blank check (btrim(provider_event_id) <> ''),
  constraint paddle_events_event_type_not_blank check (btrim(event_type) <> ''),
  constraint paddle_events_payload_hash_format check (payload_hash ~ '^sha256:[0-9a-f]{64}$'),
  -- ADR-0003 gate 4: one accepted event commits exactly once. Replays resolve
  -- to the same row instead of duplicating business effects.
  constraint paddle_events_provider_event_unique unique (environment, provider_event_id)
);

create index paddle_provider_events_occurred_idx
  on app.paddle_provider_events (environment, occurred_at);

create table app.paddle_subscriptions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  environment text not null,
  provider_subscription_id text not null,
  provider_customer_id text not null,
  price_id text not null,
  status text not null,
  current_period_end timestamptz,
  provider_event_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint paddle_subscriptions_environment_check check (environment in ('sandbox', 'live')),
  constraint paddle_subscriptions_org_positive check (organization_id > 0),
  constraint paddle_subscriptions_status_not_blank check (btrim(status) <> ''),
  constraint paddle_subscriptions_version_positive check (version > 0),
  constraint paddle_subscriptions_provider_unique unique (environment, provider_subscription_id)
);

create index paddle_subscriptions_org_idx
  on app.paddle_subscriptions (organization_id, environment, status);

create table app.paddle_entitlements (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  environment text not null,
  metric_key text not null,
  quota integer not null,
  provider_subscription_id text not null,
  provider_event_id text not null,
  updated_at timestamptz not null default now(),
  constraint paddle_entitlements_environment_check check (environment in ('sandbox', 'live')),
  constraint paddle_entitlements_org_positive check (organization_id > 0),
  constraint paddle_entitlements_metric_not_blank check (btrim(metric_key) <> ''),
  constraint paddle_entitlements_quota_nonnegative check (quota >= 0),
  -- entitlement is a local projection keyed by org + environment + metric;
  -- a single active subscription supplies each metric's quota.
  constraint paddle_entitlements_unique unique (environment, organization_id, metric_key)
);

create index paddle_entitlements_org_idx
  on app.paddle_entitlements (organization_id, environment);

alter table app.paddle_purchase_intents enable row level security;
alter table app.paddle_purchase_intents force row level security;
alter table app.paddle_provider_events enable row level security;
alter table app.paddle_provider_events force row level security;
alter table app.paddle_subscriptions enable row level security;
alter table app.paddle_subscriptions force row level security;
alter table app.paddle_entitlements enable row level security;
alter table app.paddle_entitlements force row level security;

-- Data API grants: tenant tables need explicit SELECT to active members.
-- Writes go only through server-side webhook processing with the service role;
-- no client is granted INSERT/UPDATE/DELETE.
grant select on app.paddle_subscriptions to authenticated;
grant select on app.paddle_entitlements to authenticated;

create policy paddle_subscriptions_select
  on app.paddle_subscriptions for select
  to authenticated
  using (
    exists (
      select 1 from app.organization_members m
      where m.organization_id = app.paddle_subscriptions.organization_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );

create policy paddle_entitlements_select
  on app.paddle_entitlements for select
  to authenticated
  using (
    exists (
      select 1 from app.organization_members m
      where m.organization_id = app.paddle_entitlements.organization_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    )
  );
