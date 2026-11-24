-- Read-only verification for the owner after manually pushing the reviewed
-- migration. Returns only routine metadata and role privilege booleans.
with expected(schema_name, function_name, identity_arguments) as (
  values
    ('private', 'archive_mockup_generation', 'bigint, bigint, bigint, bigint, text, text'),
    ('api', 'archive_mockup_generation', 'bigint, bigint, bigint, bigint, text, text'),
    ('private', 'restore_mockup_generation', 'bigint, bigint, bigint, bigint, text, text'),
    ('api', 'restore_mockup_generation', 'bigint, bigint, bigint, bigint, text, text')
)
select expected.schema_name,
  expected.function_name,
  procedure.oid is not null as exists,
  coalesce(procedure.prosecdef, false) as security_definer,
  coalesce(procedure.proconfig @> array['search_path=""'], false) as empty_search_path,
  coalesce(has_function_privilege('authenticated', procedure.oid, 'EXECUTE'), false) as authenticated_can_execute,
  coalesce(has_function_privilege('anon', procedure.oid, 'EXECUTE'), false) as anon_can_execute,
  coalesce(has_function_privilege('service_role', procedure.oid, 'EXECUTE'), false) as service_role_can_execute
from expected
left join lateral (
  select routine.oid, routine.prosecdef, routine.proconfig
  from pg_catalog.pg_proc as routine
  join pg_catalog.pg_namespace as namespace on namespace.oid = routine.pronamespace
  where namespace.nspname = expected.schema_name
    and routine.proname = expected.function_name
    and pg_catalog.pg_get_function_identity_arguments(routine.oid) = expected.identity_arguments
) as procedure on true
order by expected.schema_name, expected.function_name;
