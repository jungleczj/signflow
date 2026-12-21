-- source: supabase/schemas/40_mockup_cleanup_finalizer.sql
create function api.complete_mockup_cleanup(
  p_cleanup_version_id bigint,
  p_status text,
  p_clean_plate_hash text,
  p_clean_plate_object_name text,
  p_trace_id text
)
returns table (cleanup_version_id bigint, status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_status text;
  v_organization_id bigint;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'CLEANUP_FINALIZER_DENIED';
  end if;
  if btrim(coalesce(p_trace_id, '')) = ''
    or p_status not in ('RUNNING', 'QA_PENDING', 'SUCCEEDED', 'REJECTED', 'FAILED') then
    raise exception using errcode = '22023', message = 'CLEANUP_FINALIZER_INVALID';
  end if;

  select cleanup.status, cleanup.organization_id
  into v_current_status, v_organization_id
  from signage.cleanup_versions as cleanup
  where cleanup.id = p_cleanup_version_id
  for update;
  if v_current_status is null then
    raise exception using errcode = '23503', message = 'CLEANUP_VERSION_NOT_FOUND';
  end if;
  if not (
    (v_current_status = 'QUEUED' and p_status in ('RUNNING', 'FAILED'))
    or (v_current_status = 'RUNNING' and p_status in ('QA_PENDING', 'FAILED'))
    or (v_current_status = 'QA_PENDING' and p_status in ('SUCCEEDED', 'REJECTED', 'FAILED'))
    or v_current_status = p_status
  ) then
    raise exception using errcode = '23514', message = 'CLEANUP_STATUS_TRANSITION_INVALID';
  end if;

  if p_status = 'SUCCEEDED' then
    if p_clean_plate_hash !~ '^[0-9a-f]{64}$'
      or p_clean_plate_object_name is distinct from
        v_organization_id::text || '/project-assets/' || p_clean_plate_hash then
      raise exception using errcode = '23514', message = 'CLEANUP_OUTPUT_INVALID';
    end if;
    perform 1
    from storage.objects as object
    where object.bucket_id = 'project-assets'
      and object.name = p_clean_plate_object_name;
    if not found then
      raise exception using errcode = '23503', message = 'CLEANUP_OUTPUT_NOT_FOUND';
    end if;
  elsif p_clean_plate_hash is not null or p_clean_plate_object_name is not null then
    raise exception using errcode = '23514', message = 'CLEANUP_OUTPUT_PREMATURE';
  end if;

  update signage.cleanup_versions as cleanup
  set status = p_status,
      clean_plate_hash = case when p_status = 'SUCCEEDED' then p_clean_plate_hash else null end,
      clean_plate_storage_object_name = case when p_status = 'SUCCEEDED' then p_clean_plate_object_name else null end
  where cleanup.id = p_cleanup_version_id;

  return query select p_cleanup_version_id, p_status;
end;
$$;

revoke all on function api.complete_mockup_cleanup(bigint, text, text, text, text)
from public, anon, authenticated;
grant execute on function api.complete_mockup_cleanup(bigint, text, text, text, text)
to service_role;
