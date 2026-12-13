-- Paddle catalog price projection: mirror price amounts and price IDs from
-- verified price.* webhooks, and broadcast the resulting catalog to the public
-- landing page over Supabase Realtime. Paddle stays the fact source; these
-- columns are a server-owned projection used for display and checkout routing.

alter table app.billing_plans
  add column if not exists paddle_monthly_price_id text,
  add column if not exists paddle_annual_price_id text,
  add column if not exists paddle_price_updated_at timestamptz;

comment on column app.billing_plans.paddle_monthly_price_id is
  'Paddle price ID projected from price.* custom_data.plan_key + month interval.';
comment on column app.billing_plans.paddle_annual_price_id is
  'Paddle price ID projected from price.* custom_data.plan_key + year interval.';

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
  paddle_price_updated_at
from app.billing_plans;

grant select, insert, update on api.billing_plans to service_role;
revoke all on api.billing_plans from public, anon, authenticated;

-- Public broadcast keeps the frozen landing artifact untouched: clients only
-- receive a JSON snapshot and update price text/dataset in place. Authorization
-- is not required because catalog prices and price IDs are public by design.
-- The broadcast is best-effort; a Realtime partition miss must never fail the
-- webhook that already committed the authoritative database row.
create or replace function private.broadcast_billing_plan_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  price_payload jsonb;
begin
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

do $$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'billing_plans_price_realtime_broadcast'
      and tgrelid = 'app.billing_plans'::regclass
  ) then
    create trigger billing_plans_price_realtime_broadcast
      after insert or update on app.billing_plans
      for each row execute function private.broadcast_billing_plan_prices();
  end if;
end;
$$;
