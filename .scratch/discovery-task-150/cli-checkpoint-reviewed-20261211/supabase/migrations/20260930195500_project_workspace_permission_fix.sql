-- source: supabase/schemas/48_project_workspace_permission_fix.sql
alter function api.project_workspace_without_roster(uuid, bigint)
set schema private;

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
        'email', roster.normalized_email,
        'status', roster.status,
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
  where surveyor.organization_id = v_organization_id
    and surveyor.project_id = p_project_id
    and surveyor.removed_at is null;

  return jsonb_set(v_workspace, '{surveyors}', v_surveyors, true);
end;
$$;

revoke all on function private.project_workspace_without_roster(uuid, bigint)
from public, anon, service_role;
revoke all on function private.project_workspace_without_roster(uuid, bigint)
from authenticated;
grant execute on function private.project_workspace_without_roster(uuid, bigint)
to authenticated;

revoke all on function api.project_workspace(uuid, bigint)
from public, anon, service_role;
grant execute on function api.project_workspace(uuid, bigint)
to authenticated;
