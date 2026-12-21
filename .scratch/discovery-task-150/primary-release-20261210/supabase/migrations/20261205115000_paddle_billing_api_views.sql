-- source: supabase/schemas/155_paddle_billing_api_views.sql
-- OUR DESIGN: the server-only Paddle projection tables live in `app`, but the
-- deployed PostgREST instance exposes only `api` (and `public`). Expose narrow
-- auto-updatable views in `api` so the service-role admin client can write
-- verified webhook projections without granting direct table access to browsers.
create or replace view api.paddle_purchase_intents as
select * from app.paddle_purchase_intents;

create or replace view api.paddle_provider_events as
select * from app.paddle_provider_events;

create or replace view api.paddle_subscriptions as
select * from app.paddle_subscriptions;

create or replace view api.paddle_entitlements as
select * from app.paddle_entitlements;

grant all on api.paddle_purchase_intents to service_role;
grant all on api.paddle_provider_events to service_role;
grant all on api.paddle_subscriptions to service_role;
grant all on api.paddle_entitlements to service_role;

-- Tenant reads of subscriptions/entitlements keep using the RLS-protected
-- `app` tables through the existing SELECT grants; no new anon surface here.
revoke all on api.paddle_purchase_intents from public, anon, authenticated;
revoke all on api.paddle_provider_events from public, anon, authenticated;
revoke all on api.paddle_subscriptions from public, anon, authenticated;
revoke all on api.paddle_entitlements from public, anon, authenticated;
