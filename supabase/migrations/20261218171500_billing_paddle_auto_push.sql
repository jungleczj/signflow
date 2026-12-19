-- Automatic PADDLE price push on database edit (no cron, no polling).
--
-- Symmetric to the CREEM auto-push trigger (217), but Paddle prices are edited
-- IN PLACE via PATCH /v1/prices/{price_id} — the officially supported way to
-- change a catalog price. The edited row's `environment` column selects the API
-- base and the Vault credential, exactly like the sync script's
-- `--environment sandbox|live`. A sandbox row can only touch the Paddle sandbox
-- account; a live row only production.
--
-- Flow: operator edits display_*_cents on app.billing_plans → the 214 BEFORE
-- trigger marks paddle_price_sync_pending=true → this AFTER UPDATE trigger
-- PATCHes BOTH the monthly and yearly price IDs in the SAME transaction, and
-- only if BOTH return HTTP 200 with the accepted amount does it clear pending.
-- Clearing pending fires the 216 realtime broadcast, so the public page
-- repaints strictly after Paddle accepted every change.
--
-- Failure policy: a non-200 response, an amount mismatch, or a missing price
-- ID is logged; pending stays true, the edited price remains staged, NO
-- broadcast fires. Retry by editing the row again or running the sync script.
--
-- Caveat (ADR-0016 decision 11): an in-place Paddle price edit also applies to
-- subscriptions already referencing that price ID. Operators must accept that
-- before changing an amount on a live plan.

/** Resolve the Paddle API base from the row's environment. */
create or replace function private.paddle_api_base(p_environment text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(p_environment, ''))
    when 'sandbox' then 'https://sandbox-api.paddle.com'
    when 'live' then 'https://api.paddle.com'
  end;
$$;

/** Credential read by environment; installed out-of-band (never in a migration). */
create or replace function private.paddle_api_key(p_environment text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = case lower(coalesce(p_environment, ''))
    when 'sandbox' then 'paddle_sandbox_api_key'
    when 'live' then 'paddle_live_api_key'
  end
  limit 1;
$$;

/**
 * Synchronously PATCH one Paddle price in place. Returns 'OK' only on HTTP 200
 * AND the returned unit_price.amount matching the requested amount; otherwise a
 * NON_200_* / MISMATCH / MISSING code. Never throws for provider errors so the
 * caller can keep the change pending.
 */
create or replace function private.paddle_push_price(
  p_price_id text,
  p_price_cents integer,
  p_environment text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_base text := private.paddle_api_base(p_environment);
  v_headers extensions.http_header[];
  v_resp extensions.http_response;
  v_body jsonb;
  v_expected text;
begin
  if v_base is null then
    return 'ENV_INVALID';
  end if;
  if p_price_id is null or btrim(p_price_id) = '' then
    return 'PRICE_ID_MISSING';
  end if;
  if p_price_cents is null or p_price_cents <= 0 then
    return 'PRICE_INVALID';
  end if;

  v_key := private.paddle_api_key(p_environment);
  if v_key is null then
    return 'KEY_MISSING';
  end if;

  v_headers := array[
    row('Authorization', 'Bearer ' || v_key)::extensions.http_header,
    row('Paddle-Version', '1')::extensions.http_header,
    row('Accept', 'application/json')::extensions.http_header
  ];

  -- Provider prices carry full amounts; the display columns hold monthly
  -- averages, so the caller passes annual values pre-multiplied by 12.
  v_expected := p_price_cents::text;
  v_body := jsonb_build_object(
    'unit_price', jsonb_build_object(
      'amount', v_expected,
      'currency_code', 'USD'
    )
  );

  v_resp := extensions.http(
    row(
      'PATCH',
      v_base || '/prices/' || p_price_id,
      array_append(v_headers, row('Content-Type', 'application/json')::extensions.http_header),
      'application/json',
      v_body::text
    )::extensions.http_request
  );
  if v_resp.status <> 200 then
    return 'PATCH_HTTP_' || v_resp.status;
  end if;
  if (v_resp.content::jsonb -> 'data' -> 'unit_price' ->> 'amount') is distinct from v_expected then
    return 'PATCH_AMOUNT_MISMATCH';
  end if;
  return 'OK';
end;
$$;

/**
 * AFTER UPDATE trigger body: push every pending plan's monthly AND yearly
 * Paddle price synchronously, then clear pending on full success.
 */
create or replace function private.auto_push_paddle_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan record;
  v_result text;
begin
  for v_plan in
    select plan_key,
           display_monthly_cents,
           display_annual_cents,
           paddle_monthly_price_id,
           paddle_annual_price_id
    from app.billing_plans
    where environment = NEW.environment
      and paddle_price_sync_pending = true
  loop
    v_result := private.paddle_push_price(
      v_plan.paddle_monthly_price_id,
      v_plan.display_monthly_cents,
      NEW.environment
    );
    if v_result <> 'OK' then
      raise log 'PADDLE_AUTO_PUSH_FAILED env=% plan=% interval=month result=%', NEW.environment, v_plan.plan_key, v_result;
      return null;
    end if;

    v_result := private.paddle_push_price(
      v_plan.paddle_annual_price_id,
      v_plan.display_annual_cents * 12,
      NEW.environment
    );
    if v_result <> 'OK' then
      raise log 'PADDLE_AUTO_PUSH_FAILED env=% plan=% interval=year result=%', NEW.environment, v_plan.plan_key, v_result;
      return null;
    end if;
  end loop;

  -- All pending plans accepted: clear flags. This UPDATE fires 216's
  -- broadcast, only after every provider call returned success.
  update app.billing_plans
  set paddle_price_sync_pending = false
  where environment = NEW.environment
    and paddle_price_sync_pending = true;

  return null;
end;
$$;

drop trigger if exists zzz_auto_push_paddle_prices on app.billing_plans;
create trigger zzz_auto_push_paddle_prices
  after update of display_monthly_cents, display_annual_cents
  on app.billing_plans
  for each row
  when (NEW.paddle_price_sync_pending = true)
  execute function private.auto_push_paddle_prices();
