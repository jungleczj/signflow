-- Published prices: the public page and realtime snapshot only ever see
-- amounts the provider has already accepted.
--
-- app.billing_plans.display_* and creem_display_* remain the single,
-- operator-editable maintenance surface. Editing either pair sets the matching
-- *_price_sync_pending flag and is deliberately NOT published. The sync script
-- calls the provider first; only after success does it write *_published_* and
-- clear pending. That final row update is the sole trigger for a price
-- broadcast. Paddle price webhooks also publish directly because the provider
-- event itself is the success signal.
--
-- This stays inside app.billing_plans; no second table is introduced.

alter table app.billing_plans
  add column if not exists creem_published_monthly_cents integer,
  add column if not exists creem_published_annual_cents integer,
  add column if not exists paddle_published_monthly_cents integer,
  add column if not exists paddle_published_annual_cents integer;

-- Backfill from the currently displayed amounts. coalesce keeps any value a
-- prior deployment already published.
update app.billing_plans
set
  creem_published_monthly_cents = coalesce(
    creem_published_monthly_cents,
    creem_display_monthly_cents,
    display_monthly_cents
  ),
  creem_published_annual_cents = coalesce(
    creem_published_annual_cents,
    creem_display_annual_cents,
    display_annual_cents
  ),
  paddle_published_monthly_cents = coalesce(
    paddle_published_monthly_cents,
    display_monthly_cents
  ),
  paddle_published_annual_cents = coalesce(
    paddle_published_annual_cents,
    display_annual_cents
  )
where environment in ('sandbox', 'live');

-- CREATE OR REPLACE VIEW may only append columns. Preserve the exact 16-column
-- order deployed by 214, then append the four published-price columns.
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
  creem_annual_product_id,
  creem_display_monthly_cents,
  creem_display_annual_cents,
  creem_price_sync_pending,
  paddle_price_sync_pending,
  creem_published_monthly_cents,
  creem_published_annual_cents,
  paddle_published_monthly_cents,
  paddle_published_annual_cents
from app.billing_plans;

-- The realtime payload must use published prices, not editable targets.
create or replace function private.billing_plan_price_snapshot(p_environment text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(
      plan_key,
      jsonb_build_object(
        'monthlyCents',
          case when (
            select split_part(value, '_', 1)
            from app.billing_runtime_settings
            where key = 'billing_mode'
          ) = 'creem'
               then coalesce(creem_published_monthly_cents, display_monthly_cents)
               else coalesce(paddle_published_monthly_cents, display_monthly_cents) end,
        'annualCents',
          case when (
            select split_part(value, '_', 1)
            from app.billing_runtime_settings
            where key = 'billing_mode'
          ) = 'creem'
               then coalesce(creem_published_annual_cents, display_annual_cents)
               else coalesce(paddle_published_annual_cents, display_annual_cents) end,
        'monthlyPriceId', coalesce(paddle_monthly_price_id, paddle_price_id),
        'annualPriceId', paddle_annual_price_id,
        'active', active
      )
    ),
    '{}'::jsonb
  )
  from app.billing_plans
  where environment = p_environment
    and plan_key in ('starter', 'growth', 'scale');
$$;

-- Reuse the same snapshot for row-trigger broadcasts so SSR and realtime can
-- never disagree about what is safe to show.
create or replace function private.broadcast_billing_plan_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  price_payload jsonb;
begin
  if NEW.creem_price_sync_pending or NEW.paddle_price_sync_pending then
    return null;
  end if;

  price_payload := private.billing_plan_price_snapshot(NEW.environment);

  begin
    perform realtime.send(
      payload => jsonb_build_object(
        'environment', NEW.environment,
        'plans', coalesce(price_payload, '{}'::jsonb)
      ),
      event => 'prices_updated',
      topic => 'signflow_plan_prices',
      private => false
    );
  exception when others then
    null;
  end;

  return null;
end;
$$;
