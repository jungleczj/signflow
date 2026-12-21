-- Read-only catalog probe for the Sign business-delete rollout.
-- Execute in the SAME Supabase project used by the running SignFlow app.
-- No tenant rows, credentials or migration-history tables are read.
with function_definition as (
  select pg_catalog.pg_get_functiondef(
    pg_catalog.to_regprocedure(
      'private.authenticated_delete_project_sign(bigint,bigint,bigint,text,text,text)'
    )
  ) as definition
)
select
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'signage'
      and table_name = 'signs'
      and column_name = 'deleted_at'
  ) as business_delete_column_present,
  coalesce(position('set deleted_at = now()' in definition) > 0, false)
    as business_delete_function_present,
  coalesce(position('delete from signage.signs' in definition) > 0, false)
    as legacy_physical_delete_function_present
from function_definition;
