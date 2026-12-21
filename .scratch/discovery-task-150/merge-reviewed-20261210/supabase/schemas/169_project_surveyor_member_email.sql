-- Surveyor assignments are moving from the organization_surveyors roster to
-- real organization members (app.organization_members, role surveyor/owner/etc).
-- The workspace projection already exposes `kind`/`user_id` for MEMBER rows,
-- but leaves `email` and `status` empty because it only joins the roster table.
-- This forward schema fills those from auth.users + organization_members so a
-- member-based surveyor assignment renders the same as a roster one did.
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
  v_workspace := api.project_workspace_without_roster(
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
        'email', coalesce(usr.email, roster.normalized_email),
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
  left join auth.users as usr
    on usr.id = surveyor.surveyor_user_id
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
