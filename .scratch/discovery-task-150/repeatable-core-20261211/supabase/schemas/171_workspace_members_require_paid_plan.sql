-- Member management is a paid-plan capability. The guard lives in the same
-- security-definer helper used by every workspace member command, so direct
-- RPC calls cannot bypass the API-tier paid check.

create or replace function private.workspace_has_paid_plan(p_organization_id bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from app.paddle_purchase_intents as intent
    where intent.organization_id = p_organization_id
      and intent.environment = 'sandbox'
      and intent.status = 'COMPLETED'
  );
$$;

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
  if not private.workspace_has_paid_plan(v_organization_id) then
    raise exception using errcode = '42501', message = 'PAID_PLAN_REQUIRED';
  end if;
  return v_organization_id;
end;
$$;

revoke all on function private.workspace_has_paid_plan(bigint) from public, anon, authenticated, service_role;
