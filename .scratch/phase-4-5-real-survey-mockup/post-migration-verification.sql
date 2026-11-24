-- Read-only structural verification. Do not append DDL or DML.

select expected.relation_name,
       to_regclass(expected.relation_name) is not null as exists
from (values
  ('signage.photo_versions'),
  ('signage.measurement_versions'),
  ('signage.artwork_versions'),
  ('signage.cleanup_versions'),
  ('signage.sign_spec_versions'),
  ('signage.placement_versions'),
  ('signage.sign_concept_versions'),
  ('signage.render_jobs'),
  ('signage.render_assets'),
  ('signage.concept_decisions')
) as expected(relation_name)
order by expected.relation_name;

select ns.nspname as schema_name,
       cls.relname as table_name,
       cls.relrowsecurity as rls_enabled,
       cls.relforcerowsecurity as rls_forced
from pg_class as cls
join pg_namespace as ns on ns.oid = cls.relnamespace
where ns.nspname = 'signage'
  and cls.relname in (
    'photo_versions', 'measurement_versions', 'artwork_versions',
    'cleanup_versions', 'sign_spec_versions', 'placement_versions',
    'sign_concept_versions', 'render_jobs', 'render_assets', 'concept_decisions'
  )
order by cls.relname;

select routine.routine_name,
       has_function_privilege(
         'authenticated',
         routine.specific_name::regprocedure,
         'EXECUTE'
       ) as authenticated_execute,
       has_function_privilege(
         'anon',
         routine.specific_name::regprocedure,
         'EXECUTE'
       ) as anon_execute
from (
  select proc.proname as routine_name,
         proc.oid::regprocedure::text as specific_name
  from pg_proc as proc
  join pg_namespace as ns on ns.oid = proc.pronamespace
  where ns.nspname = 'api'
    and proc.proname in (
      'apply_mockup_command',
      'project_mockup_workspace',
      'complete_mockup_cleanup',
      'add_project_sign'
    )
) as routine
order by routine.routine_name;

select pg_get_functiondef('api.project_mockup_workspace(uuid,bigint)'::regprocedure)
         like '%decision.decided_at%' as uses_decided_at,
       pg_get_functiondef('api.project_mockup_workspace(uuid,bigint)'::regprocedure)
         like '%cleanup_version_id%' as exposes_cleanup_version;

select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'project-assets';

select route_key, provider, model_id, status, evaluated_at
from private.ai_model_registry
where route_key in ('image.cleanup.primary', 'image.cleanup.fallback')
order by route_key;
