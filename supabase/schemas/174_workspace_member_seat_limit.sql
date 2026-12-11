-- Enforce the plan's seat quota when adding/reactivating a workspace member.
--
-- Seat limit is read from the webhook-projected quota in
-- app.paddle_entitlements (the single server-owned source), not hardcoded per
-- plan. Rules:
--   * No entitlement row (unsubscribed workspace) -> allow, so existing users
--     are never locked out (commercial spec no-lockout rule / shadow semantics).
--   * UNLIMITED sentinel (Scale seats, 2147483647) -> allow.
--   * Re-adding an already active member is idempotent and consumes no seat.
--   * Reactivating a removed member or inserting a new member consumes a seat
--     and is rejected with SEAT_LIMIT_REACHED when the active count is full.
--
-- Owners can still remove members (api.remove_workspace_member) to free a seat.

create or replace function api.add_workspace_member(
  p_user_id uuid, p_role text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_existing_status text;
  v_has_existing boolean;
  v_seat_quota integer;
  v_active_seats bigint;
begin
  v_organization_id := private.workspace_admin_organization_id();
  if p_user_id is null or p_role is null
    or p_role not in ('owner','admin','sales','estimator','designer','surveyor','viewer') then
    raise exception using errcode = '22023', message = 'MEMBER_ROLE_INVALID';
  end if;

  -- Capture existence deterministically. FOUND is deliberately NOT used:
  -- later SELECT INTO statements (quota lookup, COUNT) would overwrite it
  -- and make the INSERT below unreachable for brand-new invitees.
  select member.status into v_existing_status
  from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_user_id;
  v_has_existing := v_existing_status is not null;

  -- Already active: idempotent reuse, does not consume a new seat.
  if v_has_existing and v_existing_status = 'active' then
    return jsonb_build_object('userId', p_user_id::text, 'reused', true);
  end if;

  -- Any operation that adds one active member must respect the seat quota.
  -- Latest entitlement projection wins; no row => unsubscribed => fail open.
  select entitlement.quota into v_seat_quota
  from app.paddle_entitlements as entitlement
  where entitlement.organization_id = v_organization_id
    and entitlement.metric_key = 'seats'
  order by entitlement.updated_at desc
  limit 1;

  if v_seat_quota is not null and v_seat_quota <> 2147483647 then
    select count(*) into v_active_seats
    from app.organization_members as member
    where member.organization_id = v_organization_id
      and member.status = 'active';

    if v_active_seats >= v_seat_quota then
      raise exception using errcode = '22023', message = 'SEAT_LIMIT_REACHED';
    end if;
  end if;

  if v_has_existing then
    update app.organization_members as member
    set status = 'active', role = p_role, updated_at = now()
    where member.organization_id = v_organization_id and member.user_id = p_user_id;
    return jsonb_build_object('userId', p_user_id::text, 'reactivated', true);
  end if;

  insert into app.organization_members (organization_id, user_id, role, status)
  values (v_organization_id, p_user_id, p_role, 'active');
  return jsonb_build_object('userId', p_user_id::text, 'added', true);
end;
$$;

-- create/replace rebuilds the function; re-assert the exact ACL so owner
-- invites keep working (same class of regression fixed in 173).
revoke all on function api.add_workspace_member(uuid, text) from public, anon, service_role;
grant execute on function api.add_workspace_member(uuid, text) to authenticated;
