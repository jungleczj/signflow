-- Single-table price maintenance: app.billing_plans is the ONLY surface.
--
-- 211/212/213 introduced a separate target-price table. It is no longer used.
-- Project rules forbid dropping tables, so it remains as an inert empty shell;
-- no code reads or writes it. Pending state now lives on the plan row itself.
--
-- Editing creem_display_* or display_* directly marks that provider's price as
-- pending, which suppresses the existing realtime broadcast. The sync script
-- pushes the new amount to the provider and then clears the flag; clearing the
-- flag updates the row and broadcasts the fresh snapshot. A caller that already
-- knows the provider accepted the change (the Paddle webhook, the sync script)
-- can set the flag false explicitly and the trigger respects it.

alter table app.billing_plans
  add column if not exists creem_price_sync_pending boolean not null default false,
  add column if not exists paddle_price_sync_pending boolean not null default false;

-- CREATE OR REPLACE VIEW may only append columns. Keep the exact 14-column
-- order deployed by 210, then append the two sync-state flags.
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
  paddle_price_sync_pending
from app.billing_plans;

create or replace function private.mark_billing_plan_price_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.creem_display_monthly_cents is distinct from OLD.creem_display_monthly_cents
     or NEW.creem_display_annual_cents is distinct from OLD.creem_display_annual_cents then
    if NEW.creem_price_sync_pending is not distinct from OLD.creem_price_sync_pending then
      NEW.creem_price_sync_pending := true;
    end if;
  end if;
  if NEW.display_monthly_cents is distinct from OLD.display_monthly_cents
     or NEW.display_annual_cents is distinct from OLD.display_annual_cents then
    if NEW.paddle_price_sync_pending is not distinct from OLD.paddle_price_sync_pending then
      NEW.paddle_price_sync_pending := true;
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists aaa_mark_billing_plan_price_pending on app.billing_plans;
create trigger aaa_mark_billing_plan_price_pending
  before update on app.billing_plans
  for each row execute function private.mark_billing_plan_price_pending();

-- Neutralize the 213 target mirroring: the target table is no longer part of
-- the publish path and must not accumulate state from plan edits.
create or replace function private.sync_creem_price_targets_from_plans()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  return null;
end;
$$;

-- Replace the 213 pending-aware broadcast function with the plan-row flag.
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

  select jsonb_object_agg(
    plan_key,
    jsonb_build_object(
      'monthlyCents', display_monthly_cents,
      'annualCents', display_annual_cents,
      'monthlyPriceId', coalesce(paddle_monthly_price_id, paddle_price_id),
      'annualPriceId', paddle_annual_price_id,
      'active', active
    )
  )
  into price_payload
  from app.billing_plans
  where environment = NEW.environment
    and plan_key in ('starter', 'growth', 'scale');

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
