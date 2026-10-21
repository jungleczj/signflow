-- source: supabase/schemas/26_source_sync_state.sql
create function private.authenticated_source_sync_state(
  p_organization_id bigint,
  p_actor_user_id uuid
)
returns table (
  source_definition_id bigint,
  source_key text,
  current_cursor text,
  source_status text,
  health_status text
)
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

  return query
  select
    definition.id,
    definition.source_key,
    cursor_row.current_cursor,
    definition.status,
    health.status
  from app.source_definitions as definition
  join app.source_health as health
    on health.organization_id = definition.organization_id
   and health.source_definition_id = definition.id
  left join private.source_cursors as cursor_row
    on cursor_row.organization_id = definition.organization_id
   and cursor_row.source_definition_id = definition.id
  where definition.organization_id = p_organization_id
    and definition.status = 'enabled'
    and definition.license_decision in ('PUBLIC_DOMAIN', 'APPROVED')
  order by definition.id;
end;
$$;

create function api.source_sync_state(
  p_organization_id bigint,
  p_actor_user_id uuid
)
returns table (
  source_definition_id bigint,
  source_key text,
  current_cursor text,
  source_status text,
  health_status text
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_source_sync_state(
    p_organization_id, p_actor_user_id
  );
$$;

-- source: supabase/schemas/95_source_sync_state_grants.sql
revoke all on function private.authenticated_source_sync_state(bigint, uuid)
from public, anon;
revoke all on function api.source_sync_state(bigint, uuid)
from public, anon;

grant execute on function private.authenticated_source_sync_state(bigint, uuid)
to authenticated;
grant execute on function api.source_sync_state(bigint, uuid)
to authenticated;
