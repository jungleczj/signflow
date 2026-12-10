-- source: supabase/schemas/164_billing_plan_scale_price.sql
-- OUR DESIGN: forward-only catalog correction for the Scale sandbox price.
-- Scoped single-row UPDATE (environment=sandbox, plan_key=scale); deployed
-- migrations are never edited. Idempotent by the paddle_price_id guard.
-- SaaS plan catalog correction (ADR-0003): Scale sandbox price.
-- Migration 161 seeded one shared sandbox price ID as a placeholder for all
-- three plans. The Product Owner supplied the real Scale price ID; the
-- displayed price was already $1,499/month (149900 cents) and is unchanged.
-- This forward-only row correction is the authoritative catalog value from
-- now on; deployed migrations are never edited.

update app.billing_plans
   set paddle_price_id = 'pri_01m9et2jffzjz1b5vmvhxj1v4d',
       display_monthly_cents = 149900,
       updated_at = now()
 where environment = 'sandbox'
   and plan_key = 'scale'
   and paddle_price_id <> 'pri_01m9et2jffzjz1b5vmvhxj1v4d';
