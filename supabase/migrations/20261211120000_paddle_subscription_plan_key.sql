-- source: supabase/schemas/177_paddle_subscription_plan_key.sql
-- Store the server-owned plan key on the local subscription row so each
-- subscription can be reported as Starter / Growth / Scale without resolving
-- it from a price id at read time. The value comes from the verified webhook's
-- purchase intent (never from client custom_data), the same authoritative
-- source that supplies the entitlement quotas.
--
-- Nullable: legacy subscription rows predate this column and may have no
-- resolvable intent, so they keep null rather than being guessed from a
-- possibly shared placeholder price id. New writes always carry a plan key.

alter table app.paddle_subscriptions
  add column if not exists plan_key text;

alter table app.paddle_subscriptions
  drop constraint if exists paddle_subscriptions_plan_key_check;

alter table app.paddle_subscriptions
  add constraint paddle_subscriptions_plan_key_check
    check (plan_key is null or plan_key in ('starter', 'growth', 'scale'));

comment on column app.paddle_subscriptions.plan_key is
  'Server-owned plan key (starter/growth/scale) resolved from the verified purchase intent, never from client-supplied data. Null for legacy rows with no resolvable intent.';
