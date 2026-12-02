create function private.authenticated_advance_project_workflow(
  p_project_id bigint,
  p_expected_version bigint,
  p_action text,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  milestone text,
  replayed boolean,
  event_id bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_current_version bigint;
  v_current_milestone text;
  v_target_milestone text;
  v_resulting_version bigint;
  v_event_id bigint;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id and active.status = 'active'
  order by active.organization_id limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_expected_version < 1
     or p_action not in ('SAVE_SURVEY', 'SELECT_CONCEPT', 'PUBLISH_PROPOSAL', 'EXECUTE_AGREEMENT', 'RELEASE_HANDOFF')
     or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_WORKFLOW_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':ADVANCE_PROJECT_WORKFLOW:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'ADVANCE_PROJECT_WORKFLOW'
    and stored.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.actor_user_id <> v_actor_user_id
       or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select
      v_stored.result_project_id,
      (v_stored.result_payload ->> 'version')::bigint,
      v_stored.result_payload ->> 'milestone',
      true,
      (v_stored.result_payload ->> 'eventId')::bigint;
    return;
  end if;

  select project.version, project.current_milestone
  into v_current_version, v_current_milestone
  from app.projects as project
  where project.organization_id = v_organization_id
    and project.id = p_project_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  if p_action = 'SAVE_SURVEY' then
    if v_current_milestone not in ('details_complete', 'codes_ready', 'survey_complete')
       or btrim(coalesce(p_payload ->> 'measurementReference', '')) = ''
       or btrim(coalesce(p_payload ->> 'conditions', '')) = '' then
      raise exception using errcode = '23514', message = 'SURVEY_ARTIFACT_INVALID';
    end if;
    v_target_milestone := 'survey_complete';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'SELECT_CONCEPT' then
    if v_current_milestone not in ('survey_complete', 'concept_selected')
       or btrim(coalesce(p_payload ->> 'conceptName', '')) = ''
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'survey_complete'
       ) then
      raise exception using errcode = '23514', message = 'CONCEPT_ARTIFACT_INVALID';
    end if;
    v_target_milestone := 'concept_selected';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'PUBLISH_PROPOSAL' then
    if v_current_milestone <> 'concept_selected'
       or coalesce((p_payload ->> 'priceCents')::bigint, 0) <= 0
       or coalesce((p_payload ->> 'published')::boolean, false) is not true
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'concept_selected'
       ) then
      raise exception using errcode = '23514', message = 'PROPOSAL_ARTIFACT_INVALID';
    end if;
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, 'pricing_frozen',
      v_actor_user_id, p_trace_id, p_payload
    );
    v_target_milestone := 'proposal_published';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'EXECUTE_AGREEMENT' then
    if v_current_milestone not in ('proposal_published', 'pricing_frozen')
       or btrim(coalesce(p_payload ->> 'ceremonyId', '')) = ''
       or btrim(coalesce(p_payload ->> 'contentHash', '')) = ''
       or (p_payload ->> 'ceremonyId') !~ '^[0-9a-f-]{36}$'
       or (p_payload ->> 'contentHash') !~ '^[0-9a-f]{64}$'
       or not exists (
         select 1
         from app.signature_ceremonies as ceremony
         where ceremony.id = (p_payload ->> 'ceremonyId')::uuid
           and ceremony.organization_id = v_organization_id
           and ceremony.project_id = p_project_id
           and ceremony.status = 'COMPLETED'
           and ceremony.content_hash = p_payload ->> 'contentHash'
           and exists (
             select 1 from app.signature_parties as party
             where party.ceremony_id = ceremony.id
               and party.role = 'SELLER'
               and party.signature_sha256 ~ '^[0-9a-f]{64}$'
           )
           and exists (
             select 1 from app.signature_parties as party
             where party.ceremony_id = ceremony.id
               and party.role = 'CLIENT'
               and party.signature_sha256 ~ '^[0-9a-f]{64}$'
           )
       ) then
      raise exception using errcode = '23514', message = 'EXECUTE_AGREEMENT_INVALID';
    end if;
    v_target_milestone := 'agreement_executed';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  else
    if v_current_milestone <> 'agreement_executed'
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'agreement_executed'
       ) then
      raise exception using errcode = '23514', message = 'EXECUTED_AGREEMENT_REQUIRED';
    end if;
    v_target_milestone := 'handoff_released';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  end if;

  v_resulting_version := v_current_version + 1;
  update app.projects
  set current_milestone = v_target_milestone,
      version = v_resulting_version,
      updated_at = now()
  where organization_id = v_organization_id and id = p_project_id;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_organization_id, p_project_id, v_actor_user_id, p_action,
    jsonb_build_object('milestone', v_current_milestone, 'version', v_current_version),
    jsonb_build_object('milestone', v_target_milestone, 'version', v_resulting_version),
    p_trace_id
  );

  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'ADVANCE_PROJECT_WORKFLOW', p_idempotency_key,
    p_command_hash, v_actor_user_id, p_project_id,
    jsonb_build_object(
      'version', v_resulting_version,
      'milestone', v_target_milestone,
      'eventId', v_event_id::text
    ),
    p_trace_id
  );

  return query select
    p_project_id, v_resulting_version, v_target_milestone, false, v_event_id;
end;
$$;

create function api.advance_project_workflow(
  p_project_id bigint,
  p_expected_version bigint,
  p_action text,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  milestone text,
  replayed boolean,
  event_id bigint
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_advance_project_workflow(
    p_project_id,
    p_expected_version,
    p_action,
    p_payload,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;
