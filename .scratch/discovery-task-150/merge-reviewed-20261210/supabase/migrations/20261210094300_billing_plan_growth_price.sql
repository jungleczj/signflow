-- source: supabase/schemas/163_billing_plan_growth_price.sql
-- OUR DESIGN: forward-only catalog correction for the Growth sandbox price.
-- Scoped single-row UPDATE (environment=sandbox, plan_key=growth); deployed
-- migration 161 is never edited. Idempotent by the paddle_price_id guard.
-- SaaS plan catalog correction (ADR-0003): Growth sandbox price.
-- Migration 161 seeded one shared sandbox price ID as a placeholder for all
-- three plans. The Product Owner supplied the real Growth price ID; the
-- displayed price was already $649/month (64900 cents) and is unchanged.
-- This forward-only row correction is the authoritative catalog value from
-- now on; migration 161 is never edited.

update app.billing_plans
   set paddle_price_id = 'pri_01m9essswg9ywe161fxbjqav0b',
       display_monthly_cents = 64900,
       updated_at = now()
 where environment = 'sandbox'
   and plan_key = 'growth'
   and paddle_price_id <> 'pri_01m9essswg9ywe161fxbjqav0b';
