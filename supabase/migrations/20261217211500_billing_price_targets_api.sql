-- Forward fix for 211: the Data API resolves `billing_plans` through the api
-- schema view, not the private app table. The sync script needs the same read
-- and write path for the operator-owned target prices. Expose a view to the
-- service role only; no anon/authenticated access and no public write.

create or replace view api.billing_plan_price_targets as
select
  environment,
  provider,
  plan_key,
  monthly_cents,
  annual_cents,
  synced_at,
  updated_at
from app.billing_plan_price_targets;

revoke all on table api.billing_plan_price_targets from public, anon, authenticated;
grant select, insert, update, delete on table api.billing_plan_price_targets to service_role;
