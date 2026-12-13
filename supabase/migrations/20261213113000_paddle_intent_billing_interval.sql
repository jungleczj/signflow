-- Record the server-chosen billing interval on a purchase intent so the
-- webhook can require the provider-billed quantity to match (1 for monthly,
-- 12 for annual). Paddle prices fixed at quantity 12 show a monthly-equivalent
-- unit price at checkout while charging one year per cycle.
alter table app.paddle_purchase_intents
  add column if not exists billing_interval text;

comment on column app.paddle_purchase_intents.billing_interval is
  'Server-owned billing interval chosen at checkout; month bills quantity 1, year bills quantity 12.';

alter table app.paddle_purchase_intents
  drop constraint if exists paddle_intents_billing_interval_check;
alter table app.paddle_purchase_intents
  add constraint paddle_intents_billing_interval_check
  check (billing_interval is null or billing_interval in ('month', 'year'));

-- A `select *` view does not expand automatically when a base column is added.
-- Recreate it so the service-role webhook can read and write the new column.
create or replace view api.paddle_purchase_intents as
select * from app.paddle_purchase_intents;
grant all on api.paddle_purchase_intents to service_role;
