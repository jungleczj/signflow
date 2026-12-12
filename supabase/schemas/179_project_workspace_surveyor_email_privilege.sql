-- Forward schema: schema 169 added a direct auth.users join to the
-- invoker-rights api.project_workspace function. Authenticated callers do not
-- have SELECT on auth.users, so every Project detail read failed with
-- "permission denied for table users". Read the email through a narrow
-- security-definer helper that only works for active members of the same
-- organization.
create or replace function private.project_surveyor_member_email(
  p_user_id uuid,
  p_organization_id bigint
)
returns text
language plpgsql
security definer
stable
set search_path = ''
as $$
declare
  v_email text;
begin
  if p_user_id is null or p_organization_id is null or auth.uid() is null then
    return null;
  end if;
  if not exists (
    select 1
    from api.active_memberships as active
    where active.user_id = auth.uid()
      and active.organization_id = p_organization_id
      and active.status = 'active'
  ) then
    return null;
  end if;
  if not exists (
    select 1
    from app.organization_members as member
    where member.organization_id = p_organization_id
      and member.user_id = p_user_id
      and member.status = 'active'
  ) then
    return null;
  end if;
  select usr.email into v_email from auth.users as usr where usr.id = p_user_id;
  return v_email;
end;
$$;

revoke all on function private.project_surveyor_member_email(uuid, bigint)
from public, anon;
grant execute on function private.project_surveyor_member_email(uuid, bigint)
to authenticated;

create or replace function api.project_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_workspace jsonb;
  v_organization_id bigint;
  v_surveyors jsonb;
begin
  v_workspace := private.project_workspace_without_roster(
    p_actor_user_id,
    p_project_id
  );
  v_organization_id := (v_workspace #>> '{project,organization_id}')::bigint;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', surveyor.id::text,
        'organization_id', surveyor.organization_id::text,
        'kind', case
          when surveyor.organization_surveyor_id is not null then 'ROSTER'
          else 'MEMBER'
        end,
        'roster_id', surveyor.organization_surveyor_id::text,
        'user_id', surveyor.surveyor_user_id::text,
        'email', coalesce(
          private.project_surveyor_member_email(
            surveyor.surveyor_user_id,
            surveyor.organization_id
          ),
          roster.normalized_email
        ),
        'status', coalesce(member.status, roster.status),
        'assigned_by_user_id', surveyor.assigned_by_user_id::text,
        'assigned_at', surveyor.assigned_at
      ) order by surveyor.id
    ),
    '[]'::jsonb
  ) into v_surveyors
  from signage.project_surveyors as surveyor
  left join signage.organization_surveyors as roster
    on roster.organization_id = surveyor.organization_id
   and roster.id = surveyor.organization_surveyor_id
  left join app.organization_members as member
    on member.organization_id = surveyor.organization_id
   and member.user_id = surveyor.surveyor_user_id
  where surveyor.organization_id = v_organization_id
    and surveyor.project_id = p_project_id
    and surveyor.removed_at is null;

  return jsonb_set(v_workspace, '{surveyors}', v_surveyors, true);
end;
$$;

revoke all on function api.project_workspace(uuid, bigint)
from public, anon;
grant execute on function api.project_workspace(uuid, bigint) to authenticated;
