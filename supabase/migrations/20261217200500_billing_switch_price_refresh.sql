-- Switch-time price refresh (ADR-0016 follow-up).
--
-- Changing app.billing_runtime_settings.billing_mode used to broadcast only
-- {mode, provider, environment} as `environment_updated`. The public landing
-- page uses that event solely to update its expected-environment label; it
-- never repainted prices. Display prices live in app.billing_plans, not on the
-- settings row, so a provider switch left the visible prices stale.
--
-- Fix: attach a price snapshot to the switch broadcast, in the SAME shape as
-- private.broadcast_billing_plan_prices() (186), and make the client apply it.
-- Two events are emitted in order on one channel: `environment_updated` first
-- so label-gating clients accept the following `prices_updated`. The client
-- also applies snapshot.plans on `environment_updated` as an ordering safety
-- net. Both handlers are idempotent, so applying twice is harmless.
--
-- All sends are best-effort: a Realtime partition miss must never block or
-- roll back the committed configuration change.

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
        'monthlyCents', display_monthly_cents,
        'annualCents', display_annual_cents,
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

create or replace function private.broadcast_billing_environment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_environment text;
  v_prices jsonb;
begin
  if NEW.key <> 'billing_mode' then
    return null;
  end if;

  v_environment := split_part(NEW.value, '_', 2);
  v_prices := private.billing_plan_price_snapshot(v_environment);

  begin
    perform realtime.send(
      payload => jsonb_build_object(
        'mode', NEW.value,
        'provider', split_part(NEW.value, '_', 1),
        'environment', v_environment,
        'plans', v_prices
      ),
      event => 'environment_updated',
      topic => 'signflow_plan_prices',
      private => false
    );
    perform realtime.send(
      payload => jsonb_build_object(
        'environment', v_environment,
        'plans', v_prices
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

-- Deploy-time bootstrap: push one snapshot for the CURRENT mode so a page that
-- is already open refreshes immediately, without waiting for another switch.
do $$
declare
  v_mode text;
  v_environment text;
  v_prices jsonb;
begin
  select value into v_mode
  from app.billing_runtime_settings
  where key = 'billing_mode';
  if v_mode is null then
    return;
  end if;

  v_environment := split_part(v_mode, '_', 2);
  v_prices := private.billing_plan_price_snapshot(v_environment);

  begin
    perform realtime.send(
      payload => jsonb_build_object(
        'mode', v_mode,
        'provider', split_part(v_mode, '_', 1),
        'environment', v_environment,
        'plans', v_prices
      ),
      event => 'environment_updated',
      topic => 'signflow_plan_prices',
      private => false
    );
    perform realtime.send(
      payload => jsonb_build_object(
        'environment', v_environment,
        'plans', v_prices
      ),
      event => 'prices_updated',
      topic => 'signflow_plan_prices',
      private => false
    );
  exception when others then
    null;
  end;
end;
$$;
