-- SignFlow Phase 2 Project Dual Entry 迁移后只读结构核验
-- 固定项目：cqgahycxekkmjgowwldo
-- 仅查询 catalog 与 migration tracking；不读取业务行，不执行 DDL/DML。

with expected(schema_name, object_name) as (
  values
    ('app', 'clients'),
    ('app', 'contacts'),
    ('app', 'client_locations'),
    ('app', 'projects'),
    ('app', 'project_sites'),
    ('app', 'project_contacts'),
    ('app', 'project_opportunity_links'),
    ('app', 'project_stage_events'),
    ('app', 'project_maps'),
    ('signage', 'project_surveyors'),
    ('signage', 'signs'),
    ('signage', 'sign_map_pins'),
    ('private', 'idempotency_keys'),
    ('private', 'project_audit_events'),
    ('private', 'project_outbox_messages')
)
select expected.schema_name, expected.object_name
from expected
where to_regclass(format('%I.%I', expected.schema_name, expected.object_name)) is null
order by expected.schema_name, expected.object_name;

with expected(schema_name, object_name) as (
  values
    ('app', 'clients'),
    ('app', 'contacts'),
    ('app', 'client_locations'),
    ('app', 'projects'),
    ('app', 'project_sites'),
    ('app', 'project_contacts'),
    ('app', 'project_opportunity_links'),
    ('app', 'project_stage_events'),
    ('app', 'project_maps'),
    ('signage', 'project_surveyors'),
    ('signage', 'signs'),
    ('signage', 'sign_map_pins'),
    ('private', 'idempotency_keys'),
    ('private', 'project_audit_events'),
    ('private', 'project_outbox_messages')
)
select expected.schema_name, expected.object_name
from expected
join pg_namespace as namespace on namespace.nspname = expected.schema_name
join pg_class as relation
  on relation.relnamespace = namespace.oid
 and relation.relname = expected.object_name
where relation.relkind in ('r', 'p')
  and not (relation.relrowsecurity and relation.relforcerowsecurity)
order by expected.schema_name, expected.object_name;

with expected(function_name) as (
  values
    ('create_project'),
    ('link_project_opportunity'),
    ('unlink_project_opportunity'),
    ('projects_page'),
    ('project_workspace'),
    ('advance_project_workflow')
)
select expected.function_name
from expected
where not exists (
  select 1
  from pg_proc
  join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
  where pg_namespace.nspname = 'api'
    and pg_proc.proname = expected.function_name
)
order by expected.function_name;

with approved(function_name) as (
  values
    ('create_project'),
    ('link_project_opportunity'),
    ('unlink_project_opportunity'),
    ('projects_page'),
    ('project_workspace'),
    ('advance_project_workflow')
)
select
  procedure.proname as function_name,
  case when privilege.grantee = 0 then 'public' else grantee.rolname end as grantee
from pg_proc as procedure
join pg_namespace as namespace on namespace.oid = procedure.pronamespace
cross join lateral aclexplode(
  coalesce(procedure.proacl, acldefault('f', procedure.proowner))
) as privilege
left join pg_roles as grantee on grantee.oid = privilege.grantee
where namespace.nspname = 'api'
  and procedure.proname in (select function_name from approved)
  and privilege.privilege_type = 'EXECUTE'
  and (privilege.grantee = 0 or grantee.rolname in ('anon', 'service_role'))
order by procedure.proname, grantee.rolname;

select
  array(
    select qualified_name
    from unnest(array[
      'app.clients',
      'app.contacts',
      'app.client_locations',
      'app.projects',
      'app.project_sites',
      'app.project_contacts',
      'app.project_opportunity_links',
      'app.project_stage_events',
      'app.project_maps',
      'signage.project_surveyors',
      'signage.signs',
      'signage.sign_map_pins',
      'private.idempotency_keys',
      'private.project_audit_events',
      'private.project_outbox_messages'
    ]::text[]) as expected(qualified_name)
    where to_regclass(qualified_name) is null
    order by qualified_name
  ) as missing_tables,
  array(
    select namespace.nspname || '.' || relation.relname
    from pg_class as relation
    join pg_namespace as namespace on namespace.oid = relation.relnamespace
    where namespace.nspname in ('app', 'signage', 'private')
      and relation.relname in (
        'clients', 'contacts', 'client_locations', 'projects', 'project_sites',
        'project_contacts', 'project_opportunity_links', 'project_stage_events',
        'project_maps', 'project_surveyors', 'signs', 'sign_map_pins',
        'idempotency_keys', 'project_audit_events', 'project_outbox_messages'
      )
      and relation.relkind in ('r', 'p')
      and not (relation.relrowsecurity and relation.relforcerowsecurity)
    order by namespace.nspname, relation.relname
  ) as bad_rls_tables,
  array(
    select function_name
    from unnest(array[
      'create_project',
      'link_project_opportunity',
      'unlink_project_opportunity',
      'projects_page',
      'project_workspace',
      'advance_project_workflow'
    ]::text[]) as expected(function_name)
    where not exists (
      select 1
      from pg_proc
      join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
      where pg_namespace.nspname = 'api'
        and pg_proc.proname = function_name
    )
    order by function_name
  ) as missing_functions,
  array(
    select procedure.proname || ':' ||
      case when privilege.grantee = 0 then 'public' else grantee.rolname end
    from pg_proc as procedure
    join pg_namespace as namespace on namespace.oid = procedure.pronamespace
    cross join lateral aclexplode(
      coalesce(procedure.proacl, acldefault('f', procedure.proowner))
    ) as privilege
    left join pg_roles as grantee on grantee.oid = privilege.grantee
    where namespace.nspname = 'api'
      and procedure.proname in (
        'create_project', 'link_project_opportunity',
        'unlink_project_opportunity', 'projects_page', 'project_workspace',
        'advance_project_workflow'
      )
      and privilege.privilege_type = 'EXECUTE'
      and (privilege.grantee = 0 or grantee.rolname in ('anon', 'service_role'))
    order by procedure.proname, grantee.rolname
  ) as bad_grants,
  to_regclass('supabase_migrations.schema_migrations') is not null
    as migration_history_table_present,
  case
    when to_regclass('supabase_migrations.schema_migrations') is null then false
    else cardinality(xpath(
      '/table/row/version[text()="20260918123807"]',
      query_to_xml(
        'select version::text as version from supabase_migrations.schema_migrations',
        false,
        true,
        ''
      )
    )) > 0
  end as project_migration_present,
  case
    when to_regclass('supabase_migrations.schema_migrations') is null then false
    else cardinality(xpath(
      '/table/row/version[text()="20260919111000"]',
      query_to_xml(
        'select version::text as version from supabase_migrations.schema_migrations',
        false,
        true,
        ''
      )
    )) > 0
  end as workflow_migration_present,
  case
    when to_regclass('supabase_migrations.schema_migrations') is null then false
    else cardinality(xpath(
      '/table/row/version[text()="20260919143000"]',
      query_to_xml(
        'select version::text as version from supabase_migrations.schema_migrations',
        false,
        true,
        ''
      )
    )) > 0
  end as map_asset_migration_present,
  exists (
    select 1
    from storage.buckets
    where id = 'project-maps'
      and public = false
      and file_size_limit = 6291456
      and allowed_mime_types @> array['image/png', 'image/jpeg', 'image/webp']::text[]
  ) as private_map_bucket_configured,
  (
    select count(*) = 2
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname in ('project_map_assets_select', 'project_map_assets_insert')
  ) as map_asset_policies_present,
  exists (
    select 1
    from pg_constraint
    where conrelid = 'app.project_maps'::regclass
      and conname = 'project_maps_asset_hash_format_check'
  ) and exists (
    select 1
    from pg_trigger
    where tgrelid = 'app.project_maps'::regclass
      and tgname = 'project_maps_asset_exists'
      and not tgisinternal
  ) as map_asset_integrity_present;
