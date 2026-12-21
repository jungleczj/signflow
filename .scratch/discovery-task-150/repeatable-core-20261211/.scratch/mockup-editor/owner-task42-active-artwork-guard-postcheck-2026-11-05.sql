-- Read-only catalog postcheck for migration 20261105110000.
-- Returns function names and boolean guards only; no project, asset, prompt,
-- identity, secret, or user data is read.
with functions as (
  select namespace.nspname as schema_name, proc.proname as function_name,
    proc.oid, proc.prosecdef,
  coalesce(proc.proconfig, array[]::text[]) as configuration,
    pg_catalog.lower(pg_catalog.pg_get_functiondef(proc.oid)) as definition
  from pg_catalog.pg_proc as proc
  join pg_catalog.pg_namespace as namespace on namespace.oid = proc.pronamespace
  where namespace.nspname = 'private'
    and proc.proname in ('start_mockup_generation','claim_mockup_generation')
)
select schema_name, function_name,
  prosecdef as security_definer,
  exists (select 1 from unnest(configuration) as setting
    where setting in ('search_path=""', 'search_path=')) as empty_search_path,
  pg_catalog.has_function_privilege('service_role', oid, 'EXECUTE') as service_can_execute,
  pg_catalog.has_function_privilege('anon', oid, 'EXECUTE') as anon_can_execute,
  pg_catalog.has_function_privilege('authenticated', oid, 'EXECUTE') as member_can_execute,
  pg_catalog.strpos(definition, 'mockup_artwork_is_active_for_photo') > 0 as active_artwork_guard_present,
  case when function_name = 'start_mockup_generation' then
    pg_catalog.strpos(definition, 'mockup_artwork_is_active_for_photo')
      < pg_catalog.strpos(definition, 'insert into signage.mockup_generation_jobs')
    else pg_catalog.strpos(definition, 'mockup-photo:')
      < pg_catalog.strpos(definition, 'for update')
      and pg_catalog.strpos(definition, 'mockup_artwork_assignment_stale')
      < pg_catalog.strpos(definition, 'set status = ''running''')
  end as guard_order_valid
from functions
order by function_name;
