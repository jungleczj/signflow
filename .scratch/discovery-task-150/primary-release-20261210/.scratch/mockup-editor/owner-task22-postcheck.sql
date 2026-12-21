-- Read-only, sanitized Task 22 post-deployment check. Run manually in Supabase SQL Editor.
select route_key, provider, purpose, status, evaluated_at is not null as evaluated,
  request_limits->>'endpoint' as endpoint
from private.ai_model_registry
where route_key = 'image.mockup.generate';

select n.nspname as schema_name, p.proname as function_name
from pg_catalog.pg_proc as p
join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
where n.nspname = 'api'
  and p.proname in ('start_mockup_generation','read_mockup_generation',
    'claim_mockup_generation','complete_mockup_generation')
order by function_name;

-- Safe before and after deployment: a missing table is reported as false
-- rather than aborting the whole SQL Editor run with 42P01.
select to_regclass('signage.mockup_generation_jobs') is not null as jobs_table_exists,
  to_regclass('signage.mockup_generation_current') is not null as current_table_exists;
