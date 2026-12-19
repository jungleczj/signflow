-- Runtime-switchable Merchant of Record (ADR-0016).
-- The active vendor is a single allow-listed database row; changing it affects
-- the next checkout-intent request without a redeploy. Both vendors keep using
-- the normalized purchase-intent, verified-event, subscription and entitlement
-- projections. No existing row is deleted, reset or rewritten.

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_key_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_key_check
  check (key in ('paddle_environment', 'payment_provider'));

alter table app.billing_runtime_settings
  drop constraint if exists billing_runtime_settings_value_check;
alter table app.billing_runtime_settings
  add constraint billing_runtime_settings_value_check
  check (
    (key = 'paddle_environment' and value in ('sandbox', 'live'))
    or (key = 'payment_provider' and value in ('paddle', 'creem'))
  );

insert into app.billing_runtime_settings (key, value)
values ('payment_provider', 'paddle')
on conflict (key) do nothing;

-- Reuse the existing best-effort broadcast topic so an open page can observe a
-- provider switch as well as an environment/price change.
create or replace function private.broadcast_billing_environment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  payload jsonb;
  event_name text;
begin
  if NEW.key = 'payment_provider' then
    payload := jsonb_build_object('provider', NEW.value);
    event_name := 'provider_updated';
  else
    payload := jsonb_build_object('environment', NEW.value);
    event_name := 'environment_updated';
  end if;

  begin
    perform realtime.send(
      payload => payload,
      event => event_name,
      topic => 'signflow_plan_prices',
      private => false
    );
  exception when others then
    null;
  end;
  return null;
end;
$$;

-- CREEM checkout uses product IDs instead of Paddle price IDs. They are
-- server-owned catalog data, never accepted from the browser.
alter table app.billing_plans
  add column if not exists creem_monthly_product_id text,
  add column if not exists creem_annual_product_id text;

alter table app.billing_plans
  drop constraint if exists billing_plans_creem_monthly_product_id_check;
alter table app.billing_plans
  add constraint billing_plans_creem_monthly_product_id_check
  check (creem_monthly_product_id is null or btrim(creem_monthly_product_id) <> '');
alter table app.billing_plans
  drop constraint if exists billing_plans_creem_annual_product_id_check;
alter table app.billing_plans
  add constraint billing_plans_creem_annual_product_id_check
  check (creem_annual_product_id is null or btrim(creem_annual_product_id) <> '');

-- CREATE OR REPLACE VIEW may only append columns at the end. Keep every
-- column of the deployed view (186_billing_plan_price_sync) in its exact
-- order, then append the two CREEM catalog columns. Dropping or reordering
-- columns here would raise 42P16 "cannot drop columns from view".
create or replace view api.billing_plans as
select
  environment,
  plan_key,
  display_monthly_cents,
  display_annual_cents,
  paddle_price_id,
  active,
  updated_at,
  paddle_monthly_price_id,
  paddle_annual_price_id,
  paddle_price_updated_at,
  creem_monthly_product_id,
  creem_annual_product_id
from app.billing_plans;

-- Provider discriminator on the shared projection tables. Existing rows are
-- Paddle history by definition.
alter table app.paddle_purchase_intents
  add column if not exists provider text not null default 'paddle',
  add column if not exists provider_checkout_id text,
  add column if not exists provider_subscription_id text;
alter table app.paddle_purchase_intents
  drop constraint if exists paddle_intents_provider_check;
alter table app.paddle_purchase_intents
  add constraint paddle_intents_provider_check
  check (provider in ('paddle', 'creem'));
create index if not exists paddle_intents_provider_checkout_idx
  on app.paddle_purchase_intents (environment, provider_checkout_id)
  where provider_checkout_id is not null;
create index if not exists paddle_intents_provider_subscription_idx
  on app.paddle_purchase_intents (environment, provider_subscription_id)
  where provider_subscription_id is not null;
create or replace view api.paddle_purchase_intents as
select * from app.paddle_purchase_intents;

alter table app.paddle_provider_events
  add column if not exists provider text not null default 'paddle';
alter table app.paddle_provider_events
  drop constraint if exists paddle_events_provider_check;
alter table app.paddle_provider_events
  add constraint paddle_events_provider_check
  check (provider in ('paddle', 'creem'));
create or replace view api.paddle_provider_events as
select * from app.paddle_provider_events;

alter table app.paddle_subscriptions
  add column if not exists provider text not null default 'paddle';
alter table app.paddle_subscriptions
  drop constraint if exists paddle_subscriptions_provider_check;
alter table app.paddle_subscriptions
  add constraint paddle_subscriptions_provider_check
  check (provider in ('paddle', 'creem'));
create index if not exists paddle_subscriptions_provider_idx
  on app.paddle_subscriptions (environment, provider, organization_id);
create or replace view api.paddle_subscriptions as
select * from app.paddle_subscriptions;
