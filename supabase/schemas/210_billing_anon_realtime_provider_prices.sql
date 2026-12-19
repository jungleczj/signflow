-- Two fixes for switch-time price refresh (ADR-0016 follow-up):
--
-- 1) anon receive permission. The public landing page subscribes to the
--    `signflow_plan_prices` broadcast channel with the anon key. Supabase
--    Realtime enforces SELECT on realtime.messages for broadcast delivery;
--    without a policy, anon can SUBSCRIBE and even send, but receives nothing.
--    The other channels in this project grant SELECT only to authenticated,
--    which is why the public price channel was silently dead. This policy is
--    scoped to extension=broadcast and exactly this topic; it grants no table
--    access and no send/insert right (only the DB trigger publishes).
--
-- 2) provider-scoped display prices. display_monthly_cents/annual_cents stay
--    the Paddle-owned columns (unchanged, projected by price.* webhooks).
--    Two new Creem-owned columns hold the mirrored CREEM product prices. The
--    broadcast payload picks the active provider's columns, so a switch shows
--    that provider's prices. Price values themselves are written by an
--    operator/script; this migration only adds nullable columns and never
--    overwrites an existing display price.

-- (1) anon may receive public broadcasts on the single pricing channel.
drop policy if exists billing_plan_prices_broadcast_read on realtime.messages;
create policy billing_plan_prices_broadcast_read
on realtime.messages for select to anon
using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) = 'signflow_plan_prices'
);

-- (2) Creem display price columns, owned by the operator (not a webhook).
alter table app.billing_plans
  add column if not exists creem_display_monthly_cents integer,
  add column if not exists creem_display_annual_cents integer;

-- CREATE OR REPLACE VIEW may only append columns at the end. Keep the exact
-- prior column order from 207 (12 columns) and append the two Creem columns.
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
  creem_display_annual_cents
from app.billing_plans;

-- Rebuild the price snapshot so it selects the active provider's columns.
-- The active provider is the first half of billing_mode (e.g. creem_sandbox).
-- A scalar subquery (not CROSS JOIN) keeps the snapshot non-empty even if the
-- settings row is momentarily absent; a missing mode then behaves as Paddle.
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
               then coalesce(creem_display_monthly_cents, display_monthly_cents)
               else display_monthly_cents end,
        'annualCents',
          case when (
            select split_part(value, '_', 1)
            from app.billing_runtime_settings
            where key = 'billing_mode'
          ) = 'creem'
               then coalesce(creem_display_annual_cents, display_annual_cents)
               else display_annual_cents end,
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
