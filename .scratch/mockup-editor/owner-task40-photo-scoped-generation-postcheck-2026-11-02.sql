-- 第 40 项只读后检：只返回迁移、列、函数和授权布尔值。
-- 不读取租户业务行、图片、提示词、身份或密钥。
with objects as (
  select
    to_regclass('signage.mockup_generation_jobs') as jobs,
    to_regclass('signage.photo_artwork_assignments') as assignments,
    to_regprocedure('private.mockup_generation_source_is_current(bigint,bigint,bigint,bigint,bigint)') as source_check,
    to_regprocedure('private.claim_mockup_generation(bigint)') as claim_job,
    to_regprocedure('private.project_mockup_workspace_with_generated_mockups(uuid,bigint)') as workspace,
    to_regprocedure('private.project_mockup_workspace_with_photo_scoped_artwork(uuid,bigint)') as artwork_workspace,
    to_regprocedure('api.upload_artwork_to_photo(bigint,bigint,bigint,jsonb,text,text,text)') as upload_rpc,
    to_regprocedure('api.archive_mockup_generation(bigint,bigint,bigint,bigint,text,text)') as archive_rpc,
    to_regprocedure('api.restore_mockup_generation(bigint,bigint,bigint,bigint,text,text)') as restore_rpc
)
select
  exists (select 1 from supabase_migrations.schema_migrations where version::text = '20261031150000') as photo_scope_base_recorded,
  exists (select 1 from supabase_migrations.schema_migrations where version::text = '20261101130000') as lifecycle_recorded,
  exists (select 1 from supabase_migrations.schema_migrations where version::text = '20261102100000') as projection_repair_recorded,
  exists (select 1 from supabase_migrations.schema_migrations where version::text = '20261102110000') as task40_recorded,
  exists (
    select 1 from pg_attribute
    where attrelid = jobs and attname = 'cleanup_version_id'
      and not attnotnull and not attisdropped
  ) as cleanup_version_nullable,
  exists (
    select 1 from pg_attribute
    where attrelid = assignments and attname = 'superseded_at'
      and not attisdropped
  ) as artwork_superseded_column_exists,
  source_check is not null as source_check_exists,
  case when source_check is null then false else position(
    'when p_cleanup_version_id is null' in lower(pg_get_functiondef(source_check))
  ) > 0 end as raw_photo_source_allowed,
  case when claim_job is null then false else position(
    'v_photo.storage_object_name' in lower(pg_get_functiondef(claim_job))
  ) > 0 end as worker_reads_selected_photo,
  case when workspace is null then false else position(
    'is not distinct from session.active_cleanup_version_id'
    in lower(pg_get_functiondef(workspace))
  ) > 0 end as workspace_reads_raw_photo_jobs,
  case when artwork_workspace is null then false else position(
    'assignment.superseded_at is null'
    in lower(pg_get_functiondef(artwork_workspace))
  ) > 0 end as workspace_hides_replaced_artwork,
  case when upload_rpc is null then false else position(
    'uploadmode' in lower(pg_get_functiondef(upload_rpc))
  ) > 0 end as upload_modes_installed,
  case when upload_rpc is null then false else (
    select procedure.prosecdef
    from pg_proc as procedure
    where procedure.oid = upload_rpc
  ) end as upload_rpc_is_security_definer,
  case when upload_rpc is null then false else (
    select procedure.proconfig @> array['search_path=""']
    from pg_proc as procedure
    where procedure.oid = upload_rpc
  ) end as upload_rpc_uses_empty_search_path,
  case when upload_rpc is null then false else
    has_function_privilege('authenticated', upload_rpc, 'EXECUTE')
    and not has_function_privilege('anon', upload_rpc, 'EXECUTE')
  end as upload_authorization_preserved,
  archive_rpc is not null and restore_rpc is not null as lifecycle_api_present
from objects;
