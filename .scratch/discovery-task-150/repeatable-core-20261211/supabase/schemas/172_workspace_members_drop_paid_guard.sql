-- Restore member management to role-based authorization.
-- The paid-plan gate incorrectly blocked owner/admin members from inviting,
-- changing roles, and removing members whenever the billing webhook had not
-- yet projected a subscription. Member management is gated by role only.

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

drop function if exists private.workspace_has_paid_plan(bigint);
