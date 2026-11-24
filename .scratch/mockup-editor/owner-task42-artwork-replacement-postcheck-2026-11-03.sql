-- Read-only catalog postcheck. No assets, identities, prompts, or secrets.
with functions as (
  select namespace.nspname as schema_name, proc.proname as function_name,
    proc.oid, proc.prosecdef,
    coalesce(proc.proconfig, array[]::text[]) as configuration,
    pg_catalog.pg_get_functiondef(proc.oid) as definition
  from pg_catalog.pg_proc as proc
  join pg_catalog.pg_namespace as namespace on namespace.oid = proc.pronamespace
  where (namespace.nspname = 'api' and proc.proname = 'upload_artwork_to_photo')
    or (namespace.nspname = 'private' and proc.proname in (
      'complete_mockup_generation', 'mockup_artwork_is_active_for_photo',
      'enforce_current_mockup_active_artwork'
    ))
)
select schema_name, function_name, prosecdef as security_definer,
  exists (select 1 from unnest(configuration) setting
    where setting in ('search_path=""', 'search_path=')) as empty_search_path,
  case when function_name = 'upload_artwork_to_photo' then
    definition like '%expectedCurrentGenerationId%'
    and definition like '%REPLACE_ASSIGNMENT%'
    and definition like '%MOCKUP_GENERATION_CURRENT_CONFLICT%'
    and definition like '%MOCKUP_JOB_ALREADY_RUNNING%'
    and definition like '%v_archived_job_id%'
  when function_name = 'complete_mockup_generation' then
    definition like '%pg_advisory_xact_lock%'
    and definition like '%mockup_artwork_is_active_for_photo%'
  else definition like '%superseded_at is null%'
    or definition like '%mockup_artwork_is_active_for_photo%' end as task42_guard_present,
  has_function_privilege('anon', oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', oid, 'EXECUTE') as member_can_execute,
  has_function_privilege('service_role', oid, 'EXECUTE') as service_can_execute
from functions
order by schema_name, function_name;

select exists (
  select 1 from pg_catalog.pg_trigger as db_trigger
  join pg_catalog.pg_class as relation on relation.oid = db_trigger.tgrelid
  join pg_catalog.pg_namespace as namespace on namespace.oid = relation.relnamespace
  where namespace.nspname = 'signage'
    and relation.relname = 'mockup_generation_current'
    and db_trigger.tgname = 'mockup_generation_current_active_artwork'
    and not db_trigger.tgisinternal and db_trigger.tgenabled = 'O'
) as current_pointer_artwork_guard_enabled;
