-- SignFlow Phase 1 手动 migration 执行后只读验收
-- 目标项目：cqgahycxekkmjgowwldo
-- 本文件只执行 SELECT，不修改 schema、数据或 migration history。

-- 1. 必需扩展：期望 missing_extensions = 0
with expected(extension_name) as (
  values ('postgis'), ('pgtap')
)
select array_agg(expected.extension_name order by expected.extension_name)
  filter (where installed.extname is null) as missing_extensions
from expected
left join pg_extension as installed
  on installed.extname = expected.extension_name;

-- 2. 必需表：期望 missing_tables = 0 rows
with expected(schema_name, object_name) as (
  values
    ('app', 'profiles'),
    ('app', 'organizations'),
    ('app', 'organization_members'),
    ('app', 'source_definitions'),
    ('app', 'signals'),
    ('app', 'opportunities'),
    ('app', 'opportunity_signals'),
    ('app', 'opportunity_review_events'),
    ('app', 'source_health'),
    ('app', 'entity_match_candidates'),
    ('app', 'opportunity_score_versions'),
    ('app', 'entity_suppressions'),
    ('app', 'opportunity_operation_events'),
    ('private', 'raw_source_snapshots'),
    ('private', 'source_cursors'),
    ('private', 'ingestion_commands'),
    ('private', 'source_quarantine'),
    ('private', 'outbox_messages'),
    ('private', 'opportunity_score_policies'),
    ('private', 'organization_bootstrap_commands')
)
select expected.schema_name, expected.object_name
from expected
where to_regclass(format('%I.%I', expected.schema_name, expected.object_name)) is null
order by expected.schema_name, expected.object_name;

-- 3. API views：期望 missing_api_views = 0 rows，且全部 security_invoker = true
with expected(object_name) as (
  values
    ('active_memberships'),
    ('opportunities'),
    ('opportunity_evidence'),
    ('opportunity_scores'),
    ('entity_match_candidates'),
    ('source_health')
)
select
  expected.object_name,
  case
    when relation.relname is null then 'MISSING'
    when coalesce(relation.reloptions, array[]::text[]) @> array['security_invoker=true'] then 'OK'
    else 'SECURITY_INVOKER_MISSING'
  end as status
from expected
left join pg_namespace as namespace
  on namespace.nspname = 'api'
left join pg_class as relation
  on relation.relnamespace = namespace.oid
 and relation.relname = expected.object_name
 and relation.relkind = 'v'
order by expected.object_name;

-- 4. 租户表 RLS：期望 bad_rls_tables = 0 rows
select
  namespace.nspname as schema_name,
  relation.relname as table_name,
  relation.relrowsecurity as row_security,
  relation.relforcerowsecurity as force_row_security
from pg_class as relation
join pg_namespace as namespace
  on namespace.oid = relation.relnamespace
where namespace.nspname in ('app', 'private')
  and relation.relkind in ('r', 'p')
  and not (relation.relrowsecurity and relation.relforcerowsecurity)
order by namespace.nspname, relation.relname;

-- 5. 必需 API 函数：期望 missing_api_functions = 0 rows
with expected(function_name) as (
  values
    ('review_opportunity'),
    ('assign_opportunity'),
    ('set_opportunity_next_action'),
    ('suppress_opportunity'),
    ('bootstrap_organization'),
    ('ingest_source_page'),
    ('source_sync_state')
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

-- 6. 当前业务数据量：仅用于确认数据链路状态，不要求非零
select
  (select count(*) from auth.users) as auth_users,
  (select count(*) from app.organizations) as organizations,
  (select count(*) from app.organization_members where status = 'active') as active_memberships,
  (select count(*) from app.source_definitions) as source_definitions,
  (select count(*) from private.raw_source_snapshots) as raw_snapshots,
  (select count(*) from app.signals) as signals,
  (select count(*) from app.opportunities) as opportunities,
  (select count(*) from private.source_quarantine) as quarantined_records;

-- 7. 最终一行汇总；Supabase SQL Editor 只显示最后结果时复制此行即可。
-- 不直接引用可能不存在的 migration history relation。
select
  array(
    select extension_name
    from unnest(array['postgis', 'pgtap']::text[]) as expected(extension_name)
    where not exists (
      select 1 from pg_extension where extname = extension_name
    )
    order by extension_name
  ) as missing_extensions,
  array(
    select qualified_name
    from unnest(array[
      'app.profiles',
      'app.organizations',
      'app.organization_members',
      'app.source_definitions',
      'app.signals',
      'app.opportunities',
      'app.opportunity_signals',
      'app.opportunity_review_events',
      'app.source_health',
      'app.entity_match_candidates',
      'app.opportunity_score_versions',
      'app.entity_suppressions',
      'app.opportunity_operation_events',
      'private.raw_source_snapshots',
      'private.source_cursors',
      'private.ingestion_commands',
      'private.source_quarantine',
      'private.outbox_messages',
      'private.opportunity_score_policies',
      'private.organization_bootstrap_commands'
    ]::text[]) as expected(qualified_name)
    where to_regclass(qualified_name) is null
    order by qualified_name
  ) as missing_tables,
  array(
    select namespace.nspname || '.' || relation.relname
    from pg_class as relation
    join pg_namespace as namespace
      on namespace.oid = relation.relnamespace
    where namespace.nspname in ('app', 'private')
      and relation.relkind in ('r', 'p')
      and not (relation.relrowsecurity and relation.relforcerowsecurity)
    order by namespace.nspname, relation.relname
  ) as bad_rls_tables,
  array(
    select function_name
    from unnest(array[
      'review_opportunity',
      'assign_opportunity',
      'set_opportunity_next_action',
      'suppress_opportunity',
      'bootstrap_organization',
      'ingest_source_page',
      'source_sync_state'
    ]::text[]) as expected(function_name)
    where not exists (
      select 1
      from pg_proc
      join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
      where pg_namespace.nspname = 'api'
        and pg_proc.proname = function_name
    )
    order by function_name
  ) as missing_api_functions,
  jsonb_build_object(
    'auth_users', (select count(*) from auth.users),
    'organizations', (select count(*) from app.organizations),
    'active_memberships', (
      select count(*) from app.organization_members where status = 'active'
    ),
    'source_definitions', (select count(*) from app.source_definitions),
    'raw_snapshots', (select count(*) from private.raw_source_snapshots),
    'signals', (select count(*) from app.signals),
    'opportunities', (select count(*) from app.opportunities),
    'quarantined_records', (select count(*) from private.source_quarantine)
  ) as row_counts,
  case
    when to_regclass('supabase_migrations.schema_migrations') is null
      then 'MISSING'
    else 'PRESENT'
  end as migration_history_table;
