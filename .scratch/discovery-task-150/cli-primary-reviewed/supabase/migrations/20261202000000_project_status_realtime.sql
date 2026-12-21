-- source: supabase/schemas/143_project_status_realtime.sql
-- Authorized project members need an immediate wake-up when the project
-- milestone changes from a different browser/device (for example when a
-- client completes a signature ceremony). The broadcast carries only the
-- project id; subscribers still re-read the authorized server projection.
create or replace function private.can_subscribe_project_artifact_topic(
  p_topic text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id_text text;
begin
  if p_topic is null
    or p_topic !~ '^project-artifacts:[1-9][0-9]{0,18}$'
  then
    return false;
  end if;

  v_id_text := pg_catalog.substr(p_topic, 19);
  if v_id_text::numeric > 9223372036854775807 then
    return false;
  end if;

  return exists (
    select 1
    from app.projects as project
    where project.id = v_id_text::bigint
      and private.has_active_membership(project.organization_id)
  );
end;
$$;

revoke all on function private.can_subscribe_project_artifact_topic(text)
  from public, anon, authenticated, service_role;
grant execute on function private.can_subscribe_project_artifact_topic(text)
  to authenticated;

-- Realtime authorizes private subscribers with this SELECT policy. No INSERT
-- policy is granted to clients: only the database trigger publishes events.
drop policy if exists project_artifacts_broadcast_read on realtime.messages;
create policy project_artifacts_broadcast_read
on realtime.messages for select to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.can_subscribe_project_artifact_topic((select realtime.topic()))
);

create or replace function private.broadcast_project_artifact_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    payload => pg_catalog.jsonb_build_object('projectId', new.id::text),
    event => 'project-updated',
    topic => 'project-artifacts:' || new.id::text,
    private => true
  );
  return new;
exception when others then
  -- Realtime is a wake-up hint. A transport failure must never roll back a
  -- milestone or signature write.
  raise warning 'PROJECT_ARTIFACT_BROADCAST_UNAVAILABLE';
  return new;
end;
$$;

revoke all on function private.broadcast_project_artifact_change()
  from public, anon, authenticated, service_role;

drop trigger if exists project_artifacts_status_broadcast on app.projects;
create trigger project_artifacts_status_broadcast
after update of current_milestone, version on app.projects
for each row
when (
  old.current_milestone is distinct from new.current_milestone
  or old.version is distinct from new.version
)
execute function private.broadcast_project_artifact_change();
