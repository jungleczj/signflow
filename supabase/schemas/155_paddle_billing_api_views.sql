-- OUR DESIGN: the server-only Paddle projection tables live in `app`, but the
-- deployed PostgREST instance exposes only `api` (and `public`). Expose narrow
-- auto-updatable views in `api` so the service-role admin client can write
-- verified webhook projections without granting direct table access to browsers.
create or replace view api.bill_purchase_intents as
select * from app.bill_purchase_intents;

create or replace view api.bill_provider_events as
select * from app.bill_provider_events;

create or replace view api.bill_subscriptions as
select * from app.bill_subscriptions;

create or replace view api.bill_entitlements as
select * from app.bill_entitlements;

grant all on api.bill_purchase_intents to service_role;
grant all on api.bill_provider_events to service_role;
grant all on api.bill_subscriptions to service_role;
grant all on api.bill_entitlements to service_role;

-- Tenant reads of subscriptions/entitlements keep using the RLS-protected
-- `app` tables through the existing SELECT grants; no new anon surface here.
revoke all on api.bill_purchase_intents from public, anon, authenticated;
revoke all on api.bill_provider_events from public, anon, authenticated;
revoke all on api.bill_subscriptions from public, anon, authenticated;
revoke all on api.bill_entitlements from public, anon, authenticated;
