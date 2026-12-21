-- Read-only usage counts for the Account tab's plan & usage card.
-- Scoped to the caller's active organization via auth.uid(); no client-supplied
-- organization id is accepted. Returns the two quotas that have no ledger
-- events yet: active team seats and shop locations.

create or replace function api.workspace_usage()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_seats bigint;
  v_locations bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = auth.uid()
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select count(*) into v_seats
  from app.organization_members as member
  where member.organization_id = v_organization_id
    and member.status = 'active';

  select count(*) into v_locations
  from app.client_locations as location
  where location.organization_id = v_organization_id;

  return jsonb_build_object(
    'seats', v_seats,
    'shop_locations', v_locations
  );
end;
$$;

revoke all on function api.workspace_usage() from public, anon, service_role;
grant execute on function api.workspace_usage() to authenticated;
