-- Automatic CREEM price push on database edit (no cron, no callback param).
--
-- Operator edits app.billing_plans.creem_display_*_cents directly. The 214
-- BEFORE UPDATE trigger marks creem_price_sync_pending=true. This migration
-- adds an AFTER UPDATE trigger that, in the SAME transaction, synchronously
-- pushes BOTH the monthly and yearly CREEM products, and — only if both return
-- HTTP 200 — clears the pending flag. Clearing pending fires the existing
-- realtime broadcast (216), so the public page repaints strictly after CREEM
-- accepted every change.
--
-- Environment is NOT hard-coded. The edited row's `environment` column
-- (sandbox | live) drives both the API base URL and the Vault credential,
-- exactly like `scripts/billing/sync-plan-prices.mjs --environment sandbox|live`.
-- A sandbox row can only push to the CREEM sandbox account; a live row only to
-- production. Install `creem_live_api_key` in Vault before live edits can
-- succeed; until then live rows stay pending and never broadcast.
--
-- Why synchronous `extensions.http()` and not pg_net: pg_net is async and has
-- no callback parameter in any version, so it cannot gate the broadcast on a
-- successful provider response. The `http` extension returns the response in
-- the same call — exactly the required "success first, then publish".
--
-- Failure policy: a non-200 response or missing product is logged; pending
-- stays true, the edited price remains staged, NO broadcast fires. Retry by
-- editing the row again or running scripts/billing/sync-plan-prices.mjs.

-- Retire the old sandbox-only signatures. `create or replace` cannot change an
-- argument list — it would leave the hard-coded sandbox version callable.
drop function if exists private.creem_api_key();
drop function if exists private.creem_push_price(text, integer);

/**
 * Resolve the CREEM API base from the row's environment. Mirrors the sync
 * script's `--environment sandbox|live`. Returns null for an unknown value so
 * the caller can fail soft (stay pending) instead of firing an invalid URL.
 */
create or replace function private.creem_api_base(p_environment text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case lower(coalesce(p_environment, ''))
    when 'sandbox' then 'https://test-api.creem.io/v1'
    when 'live' then 'https://api.creem.io/v1'
  end;
$$;

/** Credential read by name; installed out-of-band (never inside a migration). */
create or replace function private.creem_api_key(p_environment text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = case lower(coalesce(p_environment, ''))
    when 'sandbox' then 'creem_sandbox_api_key'
    when 'live' then 'creem_live_api_key'
  end
  limit 1;
$$;

/** Map (plan_key, interval) -> CREEM external_id. */
create or replace function private.creem_external_id(p_plan text, p_interval text)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'signflow-' || p_plan || case p_interval when 'year' then '-yearly' else '-monthly' end;
$$;

/**
 * Synchronously upsert one CREEM product price by external_id.
 * Returns 'OK' on HTTP 200, otherwise a NON_200_* code. Never throws for
 * provider errors so the caller can keep the change pending.
 */
create or replace function private.creem_push_price(
  p_external_id text,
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
  v_base text := private.creem_api_base(p_environment);
  v_headers extensions.http_header[];
  v_resp extensions.http_response;
  v_items jsonb;
  v_product jsonb;
  v_body jsonb;
begin
  if v_base is null then
    return 'ENV_INVALID';
  end if;
  v_key := private.creem_api_key(p_environment);
  if v_key is null then
    return 'KEY_MISSING';
  end if;
  v_headers := array[
    row('x-api-key', v_key)::extensions.http_header,
    row('Accept', 'application/json')::extensions.http_header
  ];

  -- Fetch the full existing product so name/description/metadata are preserved.
  v_resp := extensions.http(
    row(
      'GET',
      v_base || '/products/search?page_number=1&page_size=100',
      v_headers,
      null::varchar,
      null::varchar
    )::extensions.http_request
  );
  if v_resp.status <> 200 then
    return 'GET_HTTP_' || v_resp.status;
  end if;

  v_items := (v_resp.content::jsonb)->'items';
  select item into v_product
  from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) as item
  where item->>'external_id' = p_external_id
  limit 1;
  if v_product is null then
    return 'PRODUCT_NOT_FOUND';
  end if;

  -- Display annual column holds the monthly average; CREEM yearly products
  -- carry the full-year total (12x), matching scripts/sync-plan-prices.mjs.
  v_body := jsonb_build_object(
    'external_id', p_external_id,
    'name', v_product->>'name',
    'description', v_product->>'description',
    'price', p_price_cents,
    'currency', coalesce(v_product->>'currency', 'USD'),
    'billing_type', coalesce(v_product->>'billing_type', 'recurring'),
    'billing_period', v_product->>'billing_period',
    'tax_mode', coalesce(v_product->>'tax_mode', 'inclusive'),
    'tax_category', coalesce(v_product->>'tax_category', 'saas'),
    'metadata', coalesce(v_product->'metadata', '{}'::jsonb),
    'default_success_url', coalesce(
      v_product->>'default_success_url',
      'https://signflow.cn/billing?billing_refresh=1'
    )
  );

  v_resp := extensions.http(
    row(
      'POST',
      v_base || '/products',
      array_append(v_headers, row('Content-Type', 'application/json')::extensions.http_header),
      'application/json',
      v_body::text
    )::extensions.http_request
  );
  if v_resp.status <> 200 then
    return 'POST_HTTP_' || v_resp.status;
  end if;
  return 'OK';
end;
$$;

/**
 * AFTER UPDATE trigger body: push every pending plan's monthly AND yearly
 * CREEM products synchronously, then clear pending on full success. The
 * pending-clearing UPDATE fires 216's broadcast with the accepted prices.
 */
create or replace function private.auto_push_creem_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan record;
  v_result text;
begin
  -- The edited row's environment selects the API base and Vault key. Unknown
  -- values fail soft in creem_push_price (ENV_INVALID): no push, no broadcast.
  for v_plan in
    select plan_key,
           creem_display_monthly_cents,
           creem_display_annual_cents
    from app.billing_plans
    where environment = NEW.environment
      and creem_price_sync_pending = true
  loop
    v_result := private.creem_push_price(
      private.creem_external_id(v_plan.plan_key, 'month'),
      v_plan.creem_display_monthly_cents,
      NEW.environment
    );
    if v_result <> 'OK' then
      raise log 'CREEM_AUTO_PUSH_FAILED env=% plan=% interval=month result=%', NEW.environment, v_plan.plan_key, v_result;
      return null;
    end if;

    v_result := private.creem_push_price(
      private.creem_external_id(v_plan.plan_key, 'year'),
      v_plan.creem_display_annual_cents * 12,
      NEW.environment
    );
    if v_result <> 'OK' then
      raise log 'CREEM_AUTO_PUSH_FAILED env=% plan=% interval=year result=%', NEW.environment, v_plan.plan_key, v_result;
      return null;
    end if;
  end loop;

  -- All pending plans accepted: clear flags. This UPDATE fires 216's
  -- broadcast, only after every provider call returned success.
  update app.billing_plans
  set creem_price_sync_pending = false
  where environment = NEW.environment
    and creem_price_sync_pending = true;

  return null;
end;
$$;

drop trigger if exists zzz_auto_push_creem_prices on app.billing_plans;
create trigger zzz_auto_push_creem_prices
  after update of creem_display_monthly_cents, creem_display_annual_cents
  on app.billing_plans
  for each row
  when (NEW.creem_price_sync_pending = true)
  execute function private.auto_push_creem_prices();
