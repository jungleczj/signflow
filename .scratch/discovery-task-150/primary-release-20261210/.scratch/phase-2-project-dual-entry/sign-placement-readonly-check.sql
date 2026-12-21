-- Read-only production catalog check. Run in the Supabase SQL Editor for the
-- one approved production project; share only the boolean result and the PATCH
-- response's databaseCode/resource (never a function body or tenant data).
-- A migration-history entry alone does not prove the live function definition.
-- After manual forward migration 20261002161321, all returned flags must be true
-- except legacy_ambiguous_conflict_present, which must be false.
with target as (
  select
    to_regprocedure(
      'api.upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)'
    ) as api_function,
    to_regprocedure(
      'private.authenticated_upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)'
    ) as runtime_function
), definition as (
  select
    target.api_function,
    target.runtime_function,
    case when target.api_function is not null
      then lower(pg_get_functiondef(target.api_function))
    end as api_sql,
    case when target.runtime_function is not null
      then lower(pg_get_functiondef(target.runtime_function))
    end as runtime_sql
  from target
)
select
  api_function is not null as placement_rpc_present,
  runtime_function is not null as placement_runtime_present,
  coalesce(
    position('private.authenticated_upsert_project_sign_placement(' in api_sql) > 0,
    false
  ) as placement_rpc_calls_runtime,
  coalesce(
    position('on conflict (organization_id, sign_id, map_id)' in runtime_sql) > 0,
    false
  ) as legacy_ambiguous_conflict_present,
  coalesce(
    position('on conflict on constraint sign_map_pins_sign_map_unique' in runtime_sql) > 0,
    false
  ) as placement_runtime_fix_present,
  exists (
    select 1
    from pg_constraint as constraint_row
    where constraint_row.conrelid = to_regclass('signage.sign_map_pins')
      and constraint_row.conname = 'sign_map_pins_sign_map_unique'
      and constraint_row.contype = 'u'
      and constraint_row.convalidated
      and pg_get_constraintdef(constraint_row.oid, true)
        = 'UNIQUE (organization_id, sign_id, map_id)'
  ) as placement_unique_constraint_present,
  case when api_function is not null
    then has_function_privilege('authenticated', api_function, 'EXECUTE')
    else false
  end as authenticated_can_execute_rpc,
  case when runtime_function is not null
    then has_function_privilege('authenticated', runtime_function, 'EXECUTE')
    else false
  end as authenticated_can_execute_runtime,
  case when to_regnamespace('api') is not null
    then has_schema_privilege('authenticated', 'api', 'USAGE')
    else false
  end as authenticated_has_api_usage,
  case when to_regnamespace('private') is not null
    then has_schema_privilege('authenticated', 'private', 'USAGE')
    else false
  end as authenticated_has_private_usage
from definition;
