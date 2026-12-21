-- Read-only structural diagnosis. Never append DDL or DML.
select jsonb_build_object(
  'workspace_projection', (
    select jsonb_build_object(
      'uses_decided_at', pg_get_functiondef(proc.oid) like '%decision.decided_at%',
      'uses_created_at', pg_get_functiondef(proc.oid) like '%decision.created_at%'
    )
    from pg_proc as proc
    join pg_namespace as namespace on namespace.oid = proc.pronamespace
    where namespace.nspname = 'api'
      and proc.proname = 'project_mockup_workspace'
  ),
  'project_assets_bucket', (
    select jsonb_build_object(
      'id', id,
      'public', public,
      'file_size_limit', file_size_limit,
      'allowed_mime_types', allowed_mime_types
    )
    from storage.buckets
    where id = 'project-assets'
  )
) as runtime_structure;
