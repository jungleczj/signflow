-- Read-only verification in sole production project cqgahycxekkmjgowwldo.
select
  to_regclass('app.proposal_budget_estimates') is not null as price_table,
  to_regprocedure('api.read_proposal_budget_estimate(bigint,text,text,text)') is not null as price_read,
  to_regprocedure('api.save_proposal_budget_estimate(bigint,text,text,text,bigint,text,jsonb,uuid,text)') is not null as price_save,
  to_regprocedure('private.require_mockup_card_parent(bigint,bigint,bigint,bigint,bigint,jsonb,boolean)') is not null as card_parent,
  to_regprocedure('private.mockup_image_fallback_snapshot(private.ai_model_registry)') is not null as image_fallback,
  to_regclass('signage.mockup_ai_visual_reviews') is not null as ai_review_table,
  to_regprocedure('private.mockup_ai_review_profile(bigint,uuid)') is not null as ai_review_profile,
  to_regprocedure('api.mark_mockup_generation_ready(bigint,bigint,uuid,text,text)') is not null as queue_ready,
  to_regprocedure('api.list_ready_mockup_generation(integer)') is not null as queue_list,
  exists(select 1 from information_schema.columns where table_schema='signage' and table_name='mockup_generation_jobs' and column_name='ready_at') as ready_column,
  exists(select 1 from pg_trigger where tgrelid='signage.mockup_generation_jobs'::regclass and tgname='mockup_job_terminal_broadcast' and not tgisinternal) as notification_trigger,
  exists(select 1 from pg_policies where schemaname='realtime' and tablename='messages' and policyname='mockup_job_terminal_broadcast_read' and cmd='SELECT') as private_realtime_policy;

select p.proname, md5(p.prosrc) as body_md5
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='private' and p.proname in ('start_mockup_generation','claim_mockup_generation','read_mockup_generation')
order by p.proname;

select route_key, status, evaluated_at is not null as evaluated
from private.ai_model_registry where route_key='image.mockup.visual_review';
