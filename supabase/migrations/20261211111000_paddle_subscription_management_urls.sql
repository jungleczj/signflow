-- Store Paddle's subscription management URLs on the local subscription row so
-- the "Manage or cancel subscription" action can redirect straight to Paddle
-- without an API key or a portal-session round trip.
--
-- Paddle returns these in the subscription entity on subscription.* events:
--   management_urls: {
--     cancel, update_payment_method, view_subscription
--   }
-- They are Paddle-hosted links. We keep the raw object so future link kinds
-- need no new column. Writes happen only in the verified webhook projection.

alter table app.paddle_subscriptions
  add column if not exists management_urls jsonb;

comment on column app.paddle_subscriptions.management_urls is
  'Paddle subscription management_urls (cancel / update_payment_method / view_subscription), captured from verified subscription.* webhook events.';
