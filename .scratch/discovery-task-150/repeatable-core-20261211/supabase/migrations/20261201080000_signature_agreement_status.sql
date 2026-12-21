-- source: supabase/schemas/142_signature_agreement_status.sql
-- Keep the Proposal milestone in sync with completed signature ceremonies.
-- The workflow RPC is the primary path, but it can fail transiently (or an
-- older environment may miss the EXECUTE_AGREEMENT forward patch). A trigger
-- on the ceremony status transition makes the stage event durable regardless
-- of which caller completed the ceremony, and the backfill repairs ceremonies
-- that were completed before this migration existed.
create or replace function private.sync_agreement_executed_from_ceremony(
  p_ceremony_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ceremony app.signature_ceremonies%rowtype;
  v_project app.projects%rowtype;
  v_trace_id text;
begin
  select ceremony.* into v_ceremony
  from app.signature_ceremonies as ceremony
  where ceremony.id = p_ceremony_id
    and ceremony.status = 'COMPLETED'
    and ceremony.content_hash ~ '^[0-9a-f]{64}$';
  if not found then
    return;
  end if;

  if not exists (
    select 1
    from app.signature_parties as party
    where party.ceremony_id = v_ceremony.id
      and party.role = 'SELLER'
      and party.signature_sha256 ~ '^[0-9a-f]{64}$'
  ) or not exists (
    select 1
    from app.signature_parties as party
    where party.ceremony_id = v_ceremony.id
      and party.role = 'CLIENT'
      and party.signature_sha256 ~ '^[0-9a-f]{64}$'
  ) then
    return;
  end if;

  select project.* into v_project
  from app.projects as project
  where project.organization_id = v_ceremony.organization_id
    and project.id = v_ceremony.project_id
  for update;
  if not found then
    return;
  end if;
  if v_project.current_milestone not in ('proposal_published', 'pricing_frozen') then
    return;
  end if;
  if exists (
    select 1
    from app.project_stage_events as event
    where event.organization_id = v_ceremony.organization_id
      and event.project_id = v_ceremony.project_id
      and event.milestone = 'agreement_executed'
  ) then
    return;
  end if;

  v_trace_id := 'signature-ceremony:' || v_ceremony.id::text;
  insert into app.project_stage_events (
    organization_id, project_id, milestone, actor_user_id, trace_id, metadata
  ) values (
    v_ceremony.organization_id,
    v_ceremony.project_id,
    'agreement_executed',
    v_ceremony.created_by,
    v_trace_id,
    jsonb_build_object(
      'ceremonyId', v_ceremony.id::text,
      'contentHash', v_ceremony.content_hash
    )
  );

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_ceremony.organization_id,
    v_ceremony.project_id,
    v_ceremony.created_by,
    'EXECUTE_AGREEMENT',
    jsonb_build_object(
      'milestone', v_project.current_milestone,
      'version', v_project.version
    ),
    jsonb_build_object(
      'milestone', 'agreement_executed',
      'version', v_project.version + 1
    ),
    v_trace_id
  );

  update app.projects as project
  set current_milestone = 'agreement_executed',
      version = project.version + 1,
      updated_at = now()
  where project.organization_id = v_ceremony.organization_id
    and project.id = v_ceremony.project_id;
exception when others then
  -- Signature evidence is already committed. A milestone sync must never roll
  -- back the client's signature; application read paths keep retrying too.
  return;
end;
$$;

revoke all on function private.sync_agreement_executed_from_ceremony(uuid)
  from public, anon, authenticated, service_role;

create or replace function private.sync_agreement_executed_from_ceremony_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.sync_agreement_executed_from_ceremony(new.id);
  return null;
end;
$$;

revoke all on function private.sync_agreement_executed_from_ceremony_trigger()
  from public, anon, authenticated, service_role;

drop trigger if exists signature_ceremonies_agreement_executed
  on app.signature_ceremonies;
create trigger signature_ceremonies_agreement_executed
after update of status on app.signature_ceremonies
for each row
when (new.status = 'COMPLETED' and old.status is distinct from new.status)
execute function private.sync_agreement_executed_from_ceremony_trigger();

do $$
declare
  v_ceremony_id uuid;
begin
  for v_ceremony_id in
    select ceremony.id
    from app.signature_ceremonies as ceremony
    where ceremony.status = 'COMPLETED'
    order by ceremony.completed_at nulls last, ceremony.created_at
  loop
    perform private.sync_agreement_executed_from_ceremony(v_ceremony_id);
  end loop;
end;
$$;
