-- Let an operator edit the public CREEM display price directly in
-- app.billing_plans and still get the success-gated publish path.
--
-- 1. Editing a target price marks it pending (synced_at = NULL).
-- 2. Editing app.billing_plans.creem_display_* copies the new value into the
--    target row and marks it pending. This trigger is named with an `aaa_`
--    prefix so it runs BEFORE the existing price broadcast trigger.
-- 3. The broadcast trigger skips a plan while any CREEM target is pending, so
--    the public cards do not change before CREEM accepts the new price.
-- 4. sync-plan-prices.mjs marks targets synced AFTER the provider accepts and
--    BEFORE writing the live row; the live-row update then broadcasts normally.
--    Re-writing the same value keeps synced_at set, so no pending loop.

create or replace function private.mark_billing_price_target_pending()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.monthly_cents is distinct from OLD.monthly_cents
     or NEW.annual_cents is distinct from OLD.annual_cents then
    NEW.synced_at := null;
  end if;
  NEW.updated_at := now();
  return NEW;
end;
$$;

drop trigger if exists billing_price_targets_mark_pending on app.billing_plan_price_targets;
create trigger billing_price_targets_mark_pending
  before update on app.billing_plan_price_targets
  for each row execute function private.mark_billing_price_target_pending();

create or replace function private.sync_creem_price_targets_from_plans()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.creem_display_monthly_cents is not null
     and NEW.creem_display_annual_cents is not null
     and (
       NEW.creem_display_monthly_cents is distinct from OLD.creem_display_monthly_cents
       or NEW.creem_display_annual_cents is distinct from OLD.creem_display_annual_cents
     ) then
    insert into app.billing_plan_price_targets (
      environment, provider, plan_key, monthly_cents, annual_cents, synced_at, updated_at
    )
    values (
      NEW.environment, 'creem', NEW.plan_key,
      NEW.creem_display_monthly_cents, NEW.creem_display_annual_cents,
      null, now()
    )
    on conflict (environment, provider, plan_key) do update
      set monthly_cents = excluded.monthly_cents,
          annual_cents = excluded.annual_cents,
          synced_at = case
            when app.billing_plan_price_targets.monthly_cents is distinct from excluded.monthly_cents
              or app.billing_plan_price_targets.annual_cents is distinct from excluded.annual_cents
            then null
            else app.billing_plan_price_targets.synced_at
          end,
          updated_at = now();
  end if;
  return null;
end;
$$;

drop trigger if exists aaa_sync_creem_price_targets on app.billing_plans;
create trigger aaa_sync_creem_price_targets
  after update on app.billing_plans
  for each row execute function private.sync_creem_price_targets_from_plans();

-- Replace the 186 broadcast function with a pending-aware version. The payload
-- and topic are unchanged; only the pending guard is new.
create or replace function private.broadcast_billing_plan_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  price_payload jsonb;
begin
  if exists (
    select 1
    from app.billing_plan_price_targets t
    where t.environment = NEW.environment
      and t.plan_key = NEW.plan_key
      and t.provider = 'creem'
      and t.synced_at is null
  ) then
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
