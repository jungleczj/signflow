-- Read-only verification for Task 44. Returns booleans only; no prompt, image,
-- user, job or storage values are exposed. Missing functions resolve to NULL
-- OIDs and every related result is explicitly false instead of raising.
with target_functions as (
  select
    to_regprocedure(
      'private.read_mockup_generation(bigint,bigint,bigint,bigint)'
    )::oid as private_fn,
    to_regprocedure(
      'api.read_mockup_generation(bigint,bigint,bigint,bigint)'
    )::oid as api_fn
)
select
  private_fn is not null as private_read_function_exists,
  private_fn is not null and exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.oid = private_fn
      and n.nspname = 'private'
      and p.proname = 'read_mockup_generation'
      and pg_get_functiondef(p.oid) ilike '%''spec'', v_job.manifest->''spec''%'
      and pg_get_functiondef(p.oid) ilike '%''nightView'', v_job.manifest->''nightView''%'
      and pg_get_functiondef(p.oid) ilike '%''artworkVersionId'', v_job.artwork_version_id::text%'
      and pg_get_functiondef(p.oid) ilike '%mockup_generation_source_is_current%'
  ) as saved_composition_readback_present,
  private_fn is not null and coalesce(
    has_function_privilege('authenticated', private_fn, 'EXECUTE'), false
  ) as authenticated_can_read,
  private_fn is not null and not coalesce(
    has_function_privilege('anon', private_fn, 'EXECUTE'), false
  ) as anonymous_cannot_read,
  private_fn is not null and not coalesce(
    has_function_privilege('service_role', private_fn, 'EXECUTE'), false
  ) as service_role_grant_unchanged,
  api_fn is not null as api_wrapper_exists,
  api_fn is not null and exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.oid = api_fn
      and n.nspname = 'api'
      and p.proname = 'read_mockup_generation'
      and not p.prosecdef
      and pg_get_functiondef(p.oid) ilike '%select private.read_mockup_generation(%'
  ) as api_wrapper_delegates_as_invoker,
  api_fn is not null and coalesce(
    has_function_privilege('authenticated', api_fn, 'EXECUTE'), false
  ) as authenticated_can_call_api_wrapper,
  api_fn is not null and not coalesce(
    has_function_privilege('anon', api_fn, 'EXECUTE'), false
  ) as anonymous_cannot_call_api_wrapper,
  api_fn is not null and not coalesce(
    has_function_privilege('service_role', api_fn, 'EXECUTE'), false
  ) as service_role_cannot_call_api_wrapper
from target_functions;
