-- Workspace member management commands. All actions require an active admin
-- (or owner) actor and are scoped to the actor's organization.

create or replace function private.workspace_admin_organization_id()
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v_organization_id bigint; v_role text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select member.organization_id, member.role into v_organization_id, v_role
  from app.organization_members as member
  where member.user_id = auth.uid() and member.status = 'active'
    and member.role in ('owner', 'admin')
  order by case when member.role = 'owner' then 0 else 1 end, member.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ADMIN_ACCESS_REQUIRED';
  end if;
  return v_organization_id;
end;
$$;

create or replace function api.update_workspace_member_role(
  p_target_user_id uuid, p_role text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_organization_id bigint; v_target_role text;
begin
  v_organization_id := private.workspace_admin_organization_id();
  if p_target_user_id is null or p_role is null
    or p_role not in ('owner','admin','sales','estimator','designer','surveyor','viewer') then
    raise exception using errcode = '22023', message = 'MEMBER_ROLE_INVALID';
  end if;
  if p_target_user_id = auth.uid() then
    raise exception using errcode = '22023', message = 'MEMBER_SELF_ROLE_FORBIDDEN';
  end if;
  select member.role into v_target_role
  from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_target_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'MEMBER_NOT_FOUND';
  end if;
  if v_target_role = 'owner' and p_role <> 'owner' then
    raise exception using errcode = '22023', message = 'MEMBER_OWNER_ROLE_LOCKED';
  end if;
  update app.organization_members as member set role = p_role, updated_at = now()
  where member.organization_id = v_organization_id and member.user_id = p_target_user_id;
  return jsonb_build_object('userId', p_target_user_id::text, 'role', p_role);
end;
$$;

create or replace function api.remove_workspace_member(p_target_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_organization_id bigint; v_target_role text;
begin
  v_organization_id := private.workspace_admin_organization_id();
  if p_target_user_id is null then
    raise exception using errcode = '22023', message = 'MEMBER_ID_INVALID';
  end if;
  if p_target_user_id = auth.uid() then
    raise exception using errcode = '22023', message = 'MEMBER_SELF_REMOVE_FORBIDDEN';
  end if;
  select member.role into v_target_role
  from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_target_user_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'MEMBER_NOT_FOUND';
  end if;
  if v_target_role = 'owner' then
    raise exception using errcode = '22023', message = 'MEMBER_OWNER_REMOVE_FORBIDDEN';
  end if;
  delete from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_target_user_id;
  return jsonb_build_object('userId', p_target_user_id::text);
end;
$$;

-- Add an already-existing auth user to the actor's organization (used after
-- an invite creates the account). Re-adding an active member is idempotent.
create or replace function api.add_workspace_member(
  p_user_id uuid, p_role text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_organization_id bigint; v_existing text;
begin
  v_organization_id := private.workspace_admin_organization_id();
  if p_user_id is null or p_role is null
    or p_role not in ('owner','admin','sales','estimator','designer','surveyor','viewer') then
    raise exception using errcode = '22023', message = 'MEMBER_ROLE_INVALID';
  end if;
  select member.status into v_existing
  from app.organization_members as member
  where member.organization_id = v_organization_id and member.user_id = p_user_id;
  if found then
    if v_existing = 'active' then
      return jsonb_build_object('userId', p_user_id::text, 'reused', true);
    end if;
    update app.organization_members as member set status = 'active', role = p_role, updated_at = now()
    where member.organization_id = v_organization_id and member.user_id = p_user_id;
    return jsonb_build_object('userId', p_user_id::text, 'reactivated', true);
  end if;
  insert into app.organization_members (organization_id, user_id, role, status)
  values (v_organization_id, p_user_id, p_role, 'active');
  return jsonb_build_object('userId', p_user_id::text, 'added', true);
end;
$$;

-- Update the signed-in user's own display name (profile + auth metadata is
-- handled at the API layer via auth.updateUser).
create or replace function api.update_workspace_profile(p_display_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  v_name := btrim(coalesce(p_display_name, ''));
  if v_name = '' or length(v_name) > 120 then
    raise exception using errcode = '22023', message = 'PROFILE_NAME_INVALID';
  end if;
  insert into app.profiles (id, display_name)
  values (auth.uid(), v_name)
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now();
  return jsonb_build_object('displayName', v_name);
end;
$$;

revoke all on function private.workspace_admin_organization_id() from public, anon, service_role;
revoke all on function api.update_workspace_member_role(uuid, text) from public, anon, service_role;
revoke all on function api.remove_workspace_member(uuid) from public, anon, service_role;
revoke all on function api.add_workspace_member(uuid, text) from public, anon, service_role;
revoke all on function api.update_workspace_profile(text) from public, anon, service_role;
grant execute on function private.workspace_admin_organization_id() to authenticated;
grant execute on function api.update_workspace_member_role(uuid, text) to authenticated;
grant execute on function api.remove_workspace_member(uuid) to authenticated;
grant execute on function api.add_workspace_member(uuid, text) to authenticated;
grant execute on function api.update_workspace_profile(text) to authenticated;
