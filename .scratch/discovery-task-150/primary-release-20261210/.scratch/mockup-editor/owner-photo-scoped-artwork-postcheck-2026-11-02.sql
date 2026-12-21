-- Read-only postcheck for photo-scoped artwork and the repaired workspace
-- projection. Returns catalog booleans only, never tenant/photo/artwork rows.
with objects as (
  select
    to_regclass('signage.photo_artwork_assignments') as assignments_table,
    to_regclass('signage.mockup_generation_jobs') as generation_jobs,
    to_regclass('signage.sign_concept_versions') as concept_versions,
    to_regclass('supabase_migrations.schema_migrations') as history_table,
    to_regprocedure(
      'api.upload_artwork_to_photo(bigint,bigint,bigint,jsonb,text,text,text)'
    ) as upload_rpc,
    to_regprocedure(
      'private.authenticated_apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)'
    ) as command_runtime,
    to_regprocedure('api.project_mockup_workspace(uuid,bigint)') as api_workspace,
    to_regprocedure(
      'private.project_mockup_workspace_with_photo_scoped_artwork(uuid,bigint)'
    ) as scoped_workspace,
    to_regprocedure(
      'private.project_mockup_workspace_with_generated_mockups(uuid,bigint)'
    ) as generated_workspace,
    to_regprocedure(
      'private.project_mockup_workspace_before_cleanup(uuid,bigint)'
    ) as cleanup_base_workspace,
    to_regprocedure('api.read_project_survey_photos(bigint)') as survey_reader
)
select
  assignments_table is not null as assignments_table_exists,
  case when assignments_table is null then false else exists (
    select 1 from pg_class c
    where c.oid = assignments_table and c.relrowsecurity and c.relforcerowsecurity
  ) end as assignments_rls_enabled_and_forced,
  upload_rpc is not null as upload_rpc_exists,
  case when upload_rpc is null then false
    else has_function_privilege('authenticated', upload_rpc, 'EXECUTE')
  end as authenticated_can_upload,
  case when upload_rpc is null then false
    else not has_function_privilege('anon', upload_rpc, 'EXECUTE')
  end as anonymous_cannot_upload,
  case when upload_rpc is null then false else (
    select p.prosecdef from pg_proc p where p.oid = upload_rpc
  ) end as upload_rpc_is_security_definer,
  case when upload_rpc is null or command_runtime is null then false else (
    select has_function_privilege(
      pg_get_userbyid(upload.proowner), command_runtime, 'EXECUTE'
    ) from pg_proc upload where upload.oid = upload_rpc
  ) end as upload_rpc_owner_can_call_runtime,
  case when generation_jobs is null then false else exists (
    select 1 from pg_trigger t
    where t.tgrelid = generation_jobs
      and t.tgname = 'mockup_generation_artwork_photo_scope'
      and not t.tgisinternal
  ) end as generation_photo_guard_exists,
  case when concept_versions is null then false else exists (
    select 1 from pg_trigger t
    where t.tgrelid = concept_versions
      and t.tgname = 'sign_concept_artwork_photo_scope'
      and not t.tgisinternal
  ) end as concept_photo_guard_exists,
  case when api_workspace is null then false else position(
    'project_mockup_workspace_with_photo_scoped_artwork'
    in pg_get_functiondef(api_workspace)
  ) > 0 end as api_uses_repaired_workspace,
  scoped_workspace is not null as repaired_workspace_exists,
  generated_workspace is not null as generated_mockup_projection_exists,
  case when cleanup_base_workspace is null then false else position(
    'read_project_survey_photos' in pg_get_functiondef(cleanup_base_workspace)
  ) > 0 end as current_survey_projection_is_preserved,
  case when survey_reader is null then false else position(
    'source_survey_photo_version_id is null'
    in lower(pg_get_functiondef(survey_reader))
  ) > 0 end as survey_reader_excludes_derived_photo_versions,
  history_table is not null as migration_history_table_exists,
  case when history_table is null then false else cardinality(xpath(
    '/table/row/version[text()="20261031150000"]',
    query_to_xml(
      'select version::text as version from supabase_migrations.schema_migrations',
      false,
      true,
      ''
    )
  )) > 0 end as task29_migration_recorded,
  case when history_table is null then false else cardinality(xpath(
    '/table/row/version[text()="20261102100000"]',
    query_to_xml(
      'select version::text as version from supabase_migrations.schema_migrations',
      false,
      true,
      ''
    )
  )) > 0 end as projection_repair_migration_recorded
from objects;
