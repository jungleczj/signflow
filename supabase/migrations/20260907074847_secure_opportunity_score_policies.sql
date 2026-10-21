-- source: supabase/schemas/27_score_policy_security.sql
alter table private.opportunity_score_policies enable row level security;
alter table private.opportunity_score_policies force row level security;
