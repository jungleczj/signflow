-- Owner-run, read-only check after the placement-readback migration is pushed.
-- This returns function metadata and a boolean only; no user, image, or asset data.
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_functiondef(p.oid) ilike '%placement%' as returns_placement,
  has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute,
  has_function_privilege('anon', p.oid, 'execute') as anon_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'private'
  and p.proname = 'read_mockup_generation'
  and pg_get_function_identity_arguments(p.oid) =
      'p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint';
