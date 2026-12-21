-- source: supabase/schemas/30_source_sync_failure.sql
create function private.authenticated_record_source_sync_failure(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_definition_id bigint,
  p_source_key text,
  p_error_code text,
  p_trace_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if not private.has_organization_role(
    p_organization_id, array['owner', 'admin']
  ) then
    raise exception using errcode = '42501', message = 'SOURCE_ADMIN_ROLE_REQUIRED';
  end if;
  if btrim(coalesce(p_source_key, '')) = ''
     or btrim(coalesce(p_error_code, '')) = ''
     or length(p_error_code) > 120
     or btrim(coalesce(p_trace_id, '')) = ''
     or length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SOURCE_FAILURE_INVALID';
  end if;
  if not exists (
    select 1
    from app.source_definitions as definition
    where definition.organization_id = p_organization_id
      and definition.id = p_source_definition_id
      and definition.source_key = p_source_key
      and definition.status = 'enabled'
  ) then
    raise exception using errcode = '55000', message = 'SOURCE_NOT_ENABLED';
  end if;

  insert into app.source_health as health (
    organization_id,
    source_definition_id,
    status,
    last_attempt_at,
    last_trace_id,
    consecutive_failures,
    last_error_code,
    updated_at
  ) values (
    p_organization_id,
    p_source_definition_id,
    'DEGRADED',
    pg_catalog.now(),
    p_trace_id,
    1,
    p_error_code,
    pg_catalog.now()
  )
  on conflict (organization_id, source_definition_id) do update
  set status = 'DEGRADED',
      last_attempt_at = excluded.last_attempt_at,
      last_trace_id = excluded.last_trace_id,
      consecutive_failures = health.consecutive_failures + 1,
      last_error_code = excluded.last_error_code,
      updated_at = excluded.updated_at;
end;
$$;

create function api.record_source_sync_failure(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_definition_id bigint,
  p_source_key text,
  p_error_code text,
  p_trace_id text
)
returns void
language sql
set search_path = ''
as $$
  select private.authenticated_record_source_sync_failure(
    p_organization_id,
    p_actor_user_id,
    p_source_definition_id,
    p_source_key,
    p_error_code,
    p_trace_id
  );
$$;

-- source: supabase/schemas/98_source_sync_failure_grants.sql
revoke all on function private.authenticated_record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) from public, anon;
revoke all on function api.record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) from public, anon;

grant execute on function private.authenticated_record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) to authenticated;
grant execute on function api.record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) to authenticated;
