-- Catalog-only check for the photo-scoped artwork upload path.
-- Returns booleans only; does not read tenant, image, or identity rows.
with routines as (
  select
    to_regclass('signage.photo_artwork_assignments') as assignments_table,
    to_regprocedure(
      'api.upload_artwork_to_photo(bigint,bigint,bigint,jsonb,text,text,text)'
    ) as upload_rpc,
    to_regprocedure(
      'private.authenticated_apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)'
    ) as command_runtime
)
select
  assignments_table is not null as assignments_table_exists,
  upload_rpc is not null as upload_rpc_exists,
  case
    when upload_rpc is null then false
    else has_function_privilege('authenticated', upload_rpc, 'EXECUTE')
  end as authenticated_can_upload,
  case
    when upload_rpc is null then false
    else (
      select p.prosecdef
      from pg_proc as p
      where p.oid = upload_rpc
    )
  end as upload_rpc_is_security_definer,
  command_runtime is not null as command_runtime_exists,
  case
    when upload_rpc is null or command_runtime is null then false
    else (
      select has_function_privilege(
        pg_get_userbyid(upload.proowner), command_runtime, 'EXECUTE'
      )
      from pg_proc as upload
      where upload.oid = upload_rpc
    )
  end as upload_rpc_owner_can_call_runtime
from routines;
