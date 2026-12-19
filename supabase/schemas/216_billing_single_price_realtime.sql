-- Single price column + realtime published only after provider success.
--
-- 215 introduced published-price columns and made every display read and every
-- realtime snapshot depend on them. Operator feedback: there must be exactly
-- ONE price per provider, and the public page must not repaint until the
-- provider has accepted the change.
--
-- Forward-only (project rule forbids DROP): the four published columns from
-- 215 remain as inert, unused columns; no code reads or writes them.
--
-- Restored contract:
--   * display_monthly_cents/annual_cents (Paddle) and
--     creem_display_monthly_cents/annual_cents (Creem) are the single prices.
--   * Editing either pair marks its *_price_sync_pending flag BEFORE UPDATE
--     (214), and the broadcast trigger below returns early while pending, so
--     the open page is NOT repainted by the edit itself.
--   * The sync script pushes to CREEM/Paddle first, then clears pending; that
--     committed row update is the only moment a price broadcast is emitted.

-- Restore the provider-aware snapshot to the single display columns.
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

-- Suppress broadcasts while any provider price is awaiting confirmation.
-- Only the sync script's pending-clearing update (or a verified Paddle price
-- webhook that explicitly clears pending) can emit a price broadcast.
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
