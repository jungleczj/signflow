-- Task 40: a new installation may use the selected Survey photo directly.
-- NULL cleanup_version_id records that the immutable photo version is the
-- source. A non-NULL value still requires the active succeeded Cleanup plate.
alter table signage.mockup_generation_jobs
  alter column cleanup_version_id drop not null;

-- Artwork binaries and their photo associations remain for provenance. Only
-- the active selection for one photo changes when Upload Artwork replaces it.
alter table signage.photo_artwork_assignments
  add column superseded_at timestamptz;

create function private.mockup_generation_source_is_current(
  p_organization_id bigint,
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_cleanup_version_id bigint
) returns boolean
language sql
stable
set search_path = ''
as $$
  select private.cleanup_photo_is_current(
    p_organization_id, p_project_id, p_sign_id, p_photo_version_id
  ) and case when p_cleanup_version_id is null then not exists (
    select 1 from signage.cleanup_sessions as session
    where session.organization_id = p_organization_id
      and session.project_id = p_project_id
      and session.sign_id = p_sign_id
      and session.baseline_photo_version_id = p_photo_version_id
      and session.active_cleanup_version_id is not null
  ) else exists (
    select 1 from signage.cleanup_sessions as session
    join signage.cleanup_versions as cleanup
      on cleanup.organization_id = session.organization_id
      and cleanup.project_id = session.project_id
      and cleanup.sign_id = session.sign_id
      and cleanup.photo_version_id = session.baseline_photo_version_id
      and cleanup.id = session.active_cleanup_version_id
    where session.organization_id = p_organization_id
      and session.project_id = p_project_id
      and session.sign_id = p_sign_id
      and session.baseline_photo_version_id = p_photo_version_id
      and session.active_cleanup_version_id = p_cleanup_version_id
      and cleanup.status = 'SUCCEEDED'
      and cleanup.clean_plate_hash is not null
  ) end
$$;
revoke all on function private.mockup_generation_source_is_current(
  bigint,bigint,bigint,bigint,bigint
) from public, anon, authenticated, service_role;

create or replace function private.start_mockup_generation(
  p_actor_user_id uuid, p_project_id bigint, p_sign_id bigint, p_photo_version_id bigint,
  p_cleanup_version_id bigint, p_artwork_version_id bigint,
  p_manifest jsonb, p_day_prompt text, p_night_prompt text,
  p_prompt_version text, p_idempotency_key text, p_command_hash text,
  p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := p_actor_user_id;
  v_job signage.mockup_generation_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_START_DENIED'; end if;
  if v_actor is null then raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED'; end if;
  if p_project_id is null or p_sign_id is null or p_photo_version_id is null
    or p_artwork_version_id is null
    or p_manifest is null or jsonb_typeof(p_manifest) <> 'object'
    or p_command_hash !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key,'')) not between 1 and 200
    or char_length(coalesce(p_day_prompt,'')) not between 1 and 12000
    or (p_night_prompt is not null and char_length(p_night_prompt) not between 1 and 12000)
    or p_prompt_version <> 'mockup-sign-v1' or btrim(coalesce(p_trace_id,'')) = ''
  then raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID'; end if;
  select project.organization_id into v_org from app.projects as project
    join app.organization_members as member on member.organization_id = project.organization_id
      and member.user_id = v_actor and member.status = 'active'
    join app.organizations as organization on organization.id = member.organization_id
      and organization.status = 'active'
    where project.id = p_project_id
      and member.role in ('owner','admin','sales','estimator','designer','surveyor')
    for share of member, organization;
  if not found then raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org || ':' || p_project_id || ':' || p_sign_id || ':' || p_photo_version_id, 0));
  -- A queued callback that never claimed the job could not have submitted a
  -- paid model request. Release it to a terminal state before idempotency and
  -- the one-active-photo index are checked.
  update signage.mockup_generation_jobs set status = 'FAILED',
    error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
    where organization_id = v_org and project_id = p_project_id
      and sign_id = p_sign_id and photo_version_id = p_photo_version_id
      and status = 'QUEUED' and created_at < now() - interval '2 minutes';
  update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
    error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
    where organization_id = v_org and project_id = p_project_id
      and sign_id = p_sign_id and photo_version_id = p_photo_version_id
      and status = 'RUNNING' and started_at < now() - interval '6 minutes';
  select * into v_job from signage.mockup_generation_jobs
    where organization_id = v_org and idempotency_key = p_idempotency_key;
  if found then
    if v_job.command_hash <> p_command_hash or v_job.actor_user_id <> v_actor
    then raise exception using errcode = '23505', message = 'MOCKUP_IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('id', v_job.id::text, 'organizationId',v_org::text,
      'status', v_job.status, 'replayed', true);
  end if;
  -- An expired claimed request may have been charged or completed externally.
  -- A new key must not create another paid request until that result is
  -- reconciled by an operator.
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status = 'MANUAL_REVIEW'
    and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS';
  if found then raise exception using errcode = '55000',
    message = 'MOCKUP_PREVIOUS_RESULT_UNCONFIRMED'; end if;
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status in ('QUEUED','RUNNING');
  if found then raise exception using errcode = '23505', message = 'MOCKUP_JOB_ALREADY_RUNNING'; end if;
  perform 1 from signage.signs where organization_id = v_org and project_id = p_project_id
    and id = p_sign_id and deleted_at is null;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_SIGN_NOT_FOUND'; end if;
  perform 1 from signage.photo_versions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and id = p_photo_version_id;
  if not found or not private.mockup_generation_source_is_current(
    v_org,p_project_id,p_sign_id,p_photo_version_id,p_cleanup_version_id
  ) then raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE'; end if;
  perform 1 from signage.artwork_versions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and id = p_artwork_version_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_ARTWORK_NOT_FOUND'; end if;
  perform 1 from private.ai_model_registry where route_key = 'image.mockup.generate'
    and provider = 'GOOGLE' and purpose = 'SIGN_MOCKUP'
    and model_id = 'gemini-nano-banana-2.1'
    and request_limits->>'endpoint' =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent'
    and ((status = 'APPROVED' and evaluated_at is not null)
      or status = 'PENDING_EVALUATION');
  if not found then raise exception using errcode = '55000', message = 'MOCKUP_MODEL_NOT_APPROVED'; end if;
  insert into signage.mockup_generation_jobs (
    organization_id,project_id,sign_id,photo_version_id,cleanup_version_id,
    artwork_version_id,actor_user_id,idempotency_key,command_hash,prompt_version,
    manifest,day_prompt,night_prompt,trace_id
  ) values (
    v_org,p_project_id,p_sign_id,p_photo_version_id,p_cleanup_version_id,
    p_artwork_version_id,v_actor,p_idempotency_key,p_command_hash,p_prompt_version,
    p_manifest,p_day_prompt,p_night_prompt,p_trace_id
  ) returning * into v_job;
  return jsonb_build_object('id', v_job.id::text, 'organizationId',v_org::text,
    'status', v_job.status, 'replayed', false);
end;
$$;

create or replace function private.claim_mockup_generation(p_job_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_cleanup signage.cleanup_versions%rowtype;
  v_photo signage.photo_versions%rowtype;
  v_artwork signage.artwork_versions%rowtype;
  v_registry private.ai_model_registry%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
    update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
      error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.status = 'QUEUED' and v_job.created_at < now() - interval '2 minutes' then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.status <> 'QUEUED' then return null; end if;
  select * into v_photo from signage.photo_versions
  where organization_id = v_job.organization_id and project_id = v_job.project_id
    and sign_id = v_job.sign_id and id = v_job.photo_version_id;
  if v_job.cleanup_version_id is not null then
    select * into v_cleanup from signage.cleanup_versions
    where organization_id = v_job.organization_id
      and project_id = v_job.project_id and sign_id = v_job.sign_id
      and photo_version_id = v_job.photo_version_id
      and id = v_job.cleanup_version_id and status = 'SUCCEEDED';
  end if;
  select * into v_artwork from signage.artwork_versions
  where organization_id = v_job.organization_id and project_id = v_job.project_id
    and sign_id = v_job.sign_id and id = v_job.artwork_version_id;
  if v_photo.id is null or v_artwork.id is null
    or (v_job.cleanup_version_id is not null and v_cleanup.id is null)
    or not private.mockup_generation_source_is_current(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.cleanup_version_id
    ) then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_SOURCE_STALE', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  select * into v_registry from private.ai_model_registry where route_key = 'image.mockup.generate'
    and provider = 'GOOGLE' and purpose = 'SIGN_MOCKUP'
    and model_id = 'gemini-nano-banana-2.1'
    and request_limits->>'endpoint' =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent'
    and ((status = 'APPROVED' and evaluated_at is not null)
      or status = 'PENDING_EVALUATION');
  if not found then raise exception using errcode = '55000', message = 'MOCKUP_MODEL_NOT_APPROVED'; end if;
  update signage.mockup_generation_jobs set status = 'RUNNING',
    lease_token = gen_random_uuid(), started_at = now(),
    profile_snapshot = jsonb_build_object('routeKey',v_registry.route_key,
      'provider',v_registry.provider,'modelId',v_registry.model_id,
      'status',v_registry.status,'evaluatedAt',v_registry.evaluated_at,
      'endpoint',v_registry.request_limits->>'endpoint',
      'timeoutMs',(v_registry.request_limits->>'timeout_ms')::integer,
      'maxInputBytes',(v_registry.request_limits->>'max_input_bytes')::integer,
      'maxOutputBytes',(v_registry.request_limits->>'max_output_bytes')::integer,
      'unitCostMicros',v_registry.unit_cost_micros)
    where id = p_job_id returning * into v_job;
  return jsonb_build_object('jobId',v_job.id::text,'leaseToken',v_job.lease_token::text,
    'organizationId',v_job.organization_id::text,'projectId',v_job.project_id::text,
    'signId',v_job.sign_id::text,'photoVersionId',v_job.photo_version_id::text,
    'cleanupVersionId',v_job.cleanup_version_id::text,
    'artworkVersionId',v_job.artwork_version_id::text,
    'cleanPlate',case when v_job.cleanup_version_id is null then
      jsonb_build_object('path',v_photo.storage_object_name,
        'hash',v_photo.content_hash,'mimeType',v_photo.mime_type)
      else jsonb_build_object('path',v_cleanup.clean_plate_storage_object_name,
        'hash',v_cleanup.clean_plate_hash,'mimeType','image/png') end,
    'artwork',jsonb_build_object('path',v_artwork.storage_object_name,
      'hash',v_artwork.content_hash,'mimeType',v_artwork.mime_type),
    'spec',v_job.manifest->'spec','placement',v_job.manifest->'placement',
    'dayPrompt',v_job.day_prompt,'nightPrompt',v_job.night_prompt,
    'profile',v_job.profile_snapshot);
end;

$$;

create or replace function private.complete_mockup_generation(
  p_job_id bigint, p_lease_token uuid, p_status text,
  p_day jsonb, p_night jsonb, p_error_code text, p_trace_id text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  if p_status is null or p_status not in ('SUCCEEDED','FAILED','MANUAL_REVIEW')
    or (p_status = 'SUCCEEDED' and
      (p_day is null or jsonb_typeof(p_day) <> 'object'
        or coalesce(p_day->>'hash','') !~ '^[0-9a-f]{64}$'
        or coalesce(p_day->>'path','') <> (v_job.organization_id::text || '/project-assets/' || (p_day->>'hash'))
        or coalesce(p_day->>'mimeType','') <> 'image/png'
        or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
        or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
        or (p_night is not null and
          (jsonb_typeof(p_night) <> 'object'
            or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
            or coalesce(p_night->>'path','') <> (v_job.organization_id::text || '/project-assets/' || (p_night->>'hash'))
            or coalesce(p_night->>'mimeType','') <> 'image/png'
            or coalesce(p_night->>'widthPixels','') !~ '^[1-9][0-9]*$'
            or coalesce(p_night->>'heightPixels','') !~ '^[1-9][0-9]*$'))))
  then raise exception using errcode = '22023', message = 'MOCKUP_RESULT_INVALID'; end if;
  if v_job.status = p_status and v_job.lease_token = p_lease_token
    and v_job.day_result is not distinct from p_day
    and v_job.night_result is not distinct from p_night then return; end if;
  if v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token
  then raise exception using errcode = '40001', message = 'MOCKUP_JOB_STALE'; end if;
  if p_status = 'SUCCEEDED' and ((v_job.night_prompt is null) <> (p_night is null))
  then raise exception using errcode = '22023', message = 'MOCKUP_NIGHT_RESULT_INVALID'; end if;
  if p_status = 'SUCCEEDED' and not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;
  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,
    night_result = p_night, error_code = p_error_code,
    completed_at = now(), trace_id = p_trace_id where id = p_job_id;
  if p_status = 'SUCCEEDED' then
    insert into signage.mockup_generation_current (
      organization_id,project_id,sign_id,photo_version_id,job_id
    ) values (
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,v_job.id
    ) on conflict (organization_id,project_id,sign_id,photo_version_id)
      do update set job_id = excluded.job_id, updated_at = now()
      where signage.mockup_generation_current.job_id < excluded.job_id;
  end if;
end;
$$;

create or replace function private.read_mockup_generation(
  p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_job signage.mockup_generation_jobs%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select organization_id into v_org from app.projects where id = p_project_id
    and private.has_active_membership(organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  if p_job_id is not null then
    select * into v_job from signage.mockup_generation_jobs
    where organization_id = v_org and project_id = p_project_id and id = p_job_id
    for update;
    if v_job.status = 'QUEUED' and v_job.created_at < now() - interval '2 minutes' then
      update signage.mockup_generation_jobs set status = 'FAILED',
        error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
    if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
      update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
        error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
  elsif p_sign_id is not null and p_photo_version_id is not null then
    select job.* into v_job from signage.mockup_generation_current as current
      join signage.mockup_generation_jobs as job
        on job.organization_id = current.organization_id and job.id = current.job_id
      where current.organization_id = v_org and current.project_id = p_project_id
        and current.sign_id = p_sign_id and current.photo_version_id = p_photo_version_id
        and job.status = 'SUCCEEDED'
        and private.mockup_generation_source_is_current(
          v_org,p_project_id,p_sign_id,p_photo_version_id,job.cleanup_version_id
        );
  end if;
  if v_job.id is null then return null; end if;
  return jsonb_build_object(
    'id', v_job.id::text,
    'organizationId', v_org::text,
    'cleanupVersionId', v_job.cleanup_version_id::text,
    'status', v_job.status,
    'dayHash', v_job.day_result->>'hash',
    'nightHash', v_job.night_result->>'hash',
    'placement', v_job.manifest->'placement',
    'errorCode', v_job.error_code
  );
end;
$$;

create or replace function private.project_mockup_workspace_with_generated_mockups(
  p_actor_user_id uuid,
  p_project_id bigint
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace jsonb;
  v_signs jsonb;
  v_org bigint;
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  -- The previous projection retains project access checks, Survey photo data,
  -- and the existing immutable Concept fields.
  v_workspace := private.project_mockup_workspace_before_generated_mockups(
    p_actor_user_id, p_project_id
  );
  v_org := (v_workspace->>'organizationId')::bigint;

  select coalesce(jsonb_agg(
    sign.value || jsonb_build_object(
      'generatedMockups', coalesce((
        select jsonb_agg(jsonb_build_object(
          'photoVersionId', photo.value->>'id',
          'activeCleanupVersionId', session.active_cleanup_version_id::text,
          'latestJobId', latest.id::text,
          'latestStatus', latest.status,
          'latestCreatedAt', latest.created_at,
          'currentJobId', current_job.id::text,
          'currentCleanupVersionId', current_job.cleanup_version_id::text,
          'currentAt', case when current_job.id is null then null else current_pointer.updated_at end,
          'faceColor', case
            when current_job.id is null then null
            when current_job.manifest->'spec'->'face'->'color'->>'source' = 'CUSTOM'
              and current_job.manifest->'spec'->'face'->'color'->>'srgb' ~ '^#[0-9A-Fa-f]{6}$'
              then current_job.manifest->'spec'->'face'->'color'->>'srgb'
            else null
          end,
          'dayAsset', case when current_job.id is null then null else jsonb_build_object(
            'contentHash', current_job.day_result->>'hash',
            'mimeType', current_job.day_result->>'mimeType',
            'widthPixels', current_job.day_result->'widthPixels',
            'heightPixels', current_job.day_result->'heightPixels',
            'createdAt', current_job.completed_at
          ) end,
          'nightAsset', case when current_job.id is null or current_job.night_result is null
            then null else jsonb_build_object(
              'contentHash', current_job.night_result->>'hash',
              'mimeType', current_job.night_result->>'mimeType',
              'widthPixels', current_job.night_result->'widthPixels',
              'heightPixels', current_job.night_result->'heightPixels',
              'createdAt', current_job.completed_at
            ) end
        ) order by photo.ordinality)
        from jsonb_array_elements(coalesce(sign.value->'photos', '[]'::jsonb))
          with ordinality as photo(value, ordinality)
        left join signage.cleanup_sessions as session
          on session.organization_id = v_org
          and session.project_id = p_project_id
          and session.sign_id = (sign.value->>'id')::bigint
          and session.baseline_photo_version_id = (photo.value->>'id')::bigint
        cross join lateral (
          select job.id, job.status, job.created_at, job.cleanup_version_id
          from signage.mockup_generation_jobs as job
          where job.organization_id = v_org
            and job.project_id = p_project_id
            and job.sign_id = (sign.value->>'id')::bigint
            and job.photo_version_id = (photo.value->>'id')::bigint
            and job.cleanup_version_id is not distinct from session.active_cleanup_version_id
            and job.status in ('QUEUED','RUNNING','SUCCEEDED','FAILED','MANUAL_REVIEW')
          order by job.created_at desc, job.id desc
          limit 1
        ) as latest
        left join signage.mockup_generation_current as current_pointer
          on current_pointer.organization_id = v_org
          and current_pointer.project_id = p_project_id
          and current_pointer.sign_id = (sign.value->>'id')::bigint
          and current_pointer.photo_version_id = (photo.value->>'id')::bigint
        left join signage.mockup_generation_jobs as current_job
          on current_job.organization_id = current_pointer.organization_id
          and current_job.project_id = current_pointer.project_id
          and current_job.sign_id = current_pointer.sign_id
          and current_job.photo_version_id = current_pointer.photo_version_id
          and current_job.id = current_pointer.job_id
          and current_job.cleanup_version_id is not distinct from session.active_cleanup_version_id
          and current_job.status = 'SUCCEEDED'
        where private.mockup_generation_source_is_current(
          v_org, p_project_id, (sign.value->>'id')::bigint,
          (photo.value->>'id')::bigint, latest.cleanup_version_id
        )
      ), '[]'::jsonb)
    ) order by sign.ordinality
  ), '[]'::jsonb)
  into v_signs
  from jsonb_array_elements(coalesce(v_workspace->'signs', '[]'::jsonb))
    with ordinality as sign(value, ordinality);

  return jsonb_set(v_workspace, '{signs}', v_signs);
end;
$$;

create or replace function private.current_mockup_activity_by_project(p_organization_id bigint)
returns table (project_id bigint, last_mockup_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_organization_id is null
    or not private.has_active_membership(p_organization_id) then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  return query
  select current_pointer.project_id, max(current_pointer.updated_at)
  from signage.mockup_generation_current as current_pointer
  join signage.mockup_generation_jobs as job
    on job.organization_id = current_pointer.organization_id
    and job.project_id = current_pointer.project_id
    and job.sign_id = current_pointer.sign_id
    and job.photo_version_id = current_pointer.photo_version_id
    and job.id = current_pointer.job_id
    and job.status = 'SUCCEEDED'
  where current_pointer.organization_id = p_organization_id
    and private.mockup_generation_source_is_current(
      p_organization_id, current_pointer.project_id,
      current_pointer.sign_id, current_pointer.photo_version_id, job.cleanup_version_id
    )
  group by current_pointer.project_id;
end;
$$;

create or replace function private.archive_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_org bigint;
  v_job signage.mockup_generation_jobs%rowtype;
  v_stored private.idempotency_keys%rowtype;
  v_current_job_id bigint;
  v_had_current boolean := false;
  v_command_hash text;
  v_result jsonb;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_project_id is null or p_project_id < 1
    or p_sign_id is null or p_sign_id < 1
    or p_photo_version_id is null or p_photo_version_id < 1
    or p_job_id is null or p_job_id < 1
    or btrim(coalesce(p_idempotency_key, '')) = ''
    or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = ''
    or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_LIFECYCLE_COMMAND_INVALID';
  end if;

  v_org := private.survey_photo_write_organization(p_project_id);
  v_command_hash := 'ARCHIVE|' || p_project_id::text || '|' || p_sign_id::text
    || '|' || p_photo_version_id::text || '|' || p_job_id::text;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org::text || ':' || p_project_id::text || ':'
      || p_sign_id::text || ':' || p_photo_version_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text || ':ARCHIVE_MOCKUP_GENERATION:' || p_idempotency_key, 0));

  select * into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_org
    and stored.command_scope = 'ARCHIVE_MOCKUP_GENERATION'
    and stored.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> v_command_hash
      or v_stored.actor_user_id <> v_actor
      or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_stored.result_payload || jsonb_build_object('replayed', true);
  end if;

  perform 1 from signage.photo_versions as photo
  where photo.organization_id = v_org and photo.project_id = p_project_id
    and photo.sign_id = p_sign_id and photo.id = p_photo_version_id
  for update;
  if not found or not private.cleanup_photo_is_current(
    v_org, p_project_id, p_sign_id, p_photo_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;

  select * into v_job from signage.mockup_generation_jobs as job
  where job.organization_id = v_org and job.project_id = p_project_id
    and job.sign_id = p_sign_id and job.photo_version_id = p_photo_version_id
    and job.id = p_job_id
  for update;
  if not found then
    raise exception using errcode = '23503', message = 'MOCKUP_GENERATION_JOB_NOT_FOUND';
  end if;
  if v_job.status <> 'SUCCEEDED' then
    raise exception using errcode = '55000', message = 'MOCKUP_GENERATION_NOT_READY';
  end if;
  if not private.mockup_generation_source_is_current(
    v_org, p_project_id, p_sign_id, p_photo_version_id, v_job.cleanup_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;

  perform 1 from signage.mockup_generation_jobs as active_job
  where active_job.organization_id = v_org and active_job.project_id = p_project_id
    and active_job.sign_id = p_sign_id
    and active_job.photo_version_id = p_photo_version_id
    and active_job.status in ('QUEUED', 'RUNNING')
  for update;
  if found then
    raise exception using errcode = '55000', message = 'MOCKUP_JOB_ALREADY_RUNNING';
  end if;

  select current_pointer.job_id into v_current_job_id
  from signage.mockup_generation_current as current_pointer
  where current_pointer.organization_id = v_org
    and current_pointer.project_id = p_project_id
    and current_pointer.sign_id = p_sign_id
    and current_pointer.photo_version_id = p_photo_version_id
  for update;
  v_had_current := found;
  if v_had_current and v_current_job_id <> p_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_NOT_CURRENT';
  end if;
  if v_had_current then
    delete from signage.mockup_generation_current as current_pointer
    where current_pointer.organization_id = v_org
      and current_pointer.project_id = p_project_id
      and current_pointer.sign_id = p_sign_id
      and current_pointer.photo_version_id = p_photo_version_id
      and current_pointer.job_id = p_job_id;
    if not found then
      raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_NOT_CURRENT';
    end if;
  end if;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_org, p_project_id, v_actor, 'MOCKUP_GENERATION_ARCHIVED',
    jsonb_build_object('jobId', p_job_id::text, 'wasCurrent', v_had_current),
    jsonb_build_object('jobId', p_job_id::text, 'archived', true), p_trace_id
  );
  v_result := jsonb_build_object('jobId', p_job_id::text, 'archived', true);
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_org, 'ARCHIVE_MOCKUP_GENERATION', p_idempotency_key, v_command_hash,
    v_actor, p_project_id, v_result, p_trace_id
  );
  return v_result || jsonb_build_object('replayed', false);
end;
$$;

create or replace function private.restore_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_org bigint;
  v_job signage.mockup_generation_jobs%rowtype;
  v_stored private.idempotency_keys%rowtype;
  v_current_job_id bigint;
  v_had_current boolean := false;
  v_command_hash text;
  v_result jsonb;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_project_id is null or p_project_id < 1
    or p_sign_id is null or p_sign_id < 1
    or p_photo_version_id is null or p_photo_version_id < 1
    or p_job_id is null or p_job_id < 1
    or btrim(coalesce(p_idempotency_key, '')) = ''
    or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = ''
    or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_LIFECYCLE_COMMAND_INVALID';
  end if;

  v_org := private.survey_photo_write_organization(p_project_id);
  v_command_hash := 'RESTORE|' || p_project_id::text || '|' || p_sign_id::text
    || '|' || p_photo_version_id::text || '|' || p_job_id::text;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org::text || ':' || p_project_id::text || ':'
      || p_sign_id::text || ':' || p_photo_version_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text || ':RESTORE_MOCKUP_GENERATION:' || p_idempotency_key, 0));

  select * into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_org
    and stored.command_scope = 'RESTORE_MOCKUP_GENERATION'
    and stored.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> v_command_hash
      or v_stored.actor_user_id <> v_actor
      or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_stored.result_payload || jsonb_build_object('replayed', true);
  end if;

  perform 1 from signage.photo_versions as photo
  where photo.organization_id = v_org and photo.project_id = p_project_id
    and photo.sign_id = p_sign_id and photo.id = p_photo_version_id
  for update;
  if not found or not private.cleanup_photo_is_current(
    v_org, p_project_id, p_sign_id, p_photo_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;

  select * into v_job from signage.mockup_generation_jobs as job
  where job.organization_id = v_org and job.project_id = p_project_id
    and job.sign_id = p_sign_id and job.photo_version_id = p_photo_version_id
    and job.id = p_job_id
  for update;
  if not found then
    raise exception using errcode = '23503', message = 'MOCKUP_GENERATION_JOB_NOT_FOUND';
  end if;
  if v_job.status <> 'SUCCEEDED' then
    raise exception using errcode = '55000', message = 'MOCKUP_GENERATION_NOT_READY';
  end if;
  if not private.mockup_generation_source_is_current(
    v_org, p_project_id, p_sign_id, p_photo_version_id, v_job.cleanup_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;

  perform 1 from signage.mockup_generation_jobs as active_job
  where active_job.organization_id = v_org and active_job.project_id = p_project_id
    and active_job.sign_id = p_sign_id
    and active_job.photo_version_id = p_photo_version_id
    and active_job.status in ('QUEUED', 'RUNNING')
  for update;
  if found then
    raise exception using errcode = '55000', message = 'MOCKUP_JOB_ALREADY_RUNNING';
  end if;

  select current_pointer.job_id into v_current_job_id
  from signage.mockup_generation_current as current_pointer
  where current_pointer.organization_id = v_org
    and current_pointer.project_id = p_project_id
    and current_pointer.sign_id = p_sign_id
    and current_pointer.photo_version_id = p_photo_version_id
  for update;
  v_had_current := found;
  if v_had_current and v_current_job_id <> p_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  if not v_had_current then
    insert into signage.mockup_generation_current (
      organization_id, project_id, sign_id, photo_version_id, job_id
    ) values (v_org, p_project_id, p_sign_id, p_photo_version_id, p_job_id);
  end if;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_org, p_project_id, v_actor, 'MOCKUP_GENERATION_RESTORED',
    jsonb_build_object('jobId', p_job_id::text, 'wasCurrent', v_had_current),
    jsonb_build_object('jobId', p_job_id::text, 'restored', true), p_trace_id
  );
  v_result := jsonb_build_object('jobId', p_job_id::text, 'restored', true);
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_org, 'RESTORE_MOCKUP_GENERATION', p_idempotency_key, v_command_hash,
    v_actor, p_project_id, v_result, p_trace_id
  );
  return v_result || jsonb_build_object('replayed', false);
end;
$$;

-- Replays of an older Upload Artwork request must not replace a later logo.
-- A photo lock serializes REPLACE and APPEND, and the operation receipt records
-- successful selection changes even when content-addressing reuses an asset.
create or replace function api.upload_artwork_to_photo(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (artifact_id bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_organization_id bigint;
  v_artwork_id bigint;
  v_command_replayed boolean;
  v_mode text := coalesce(p_payload->>'uploadMode', 'REPLACE');
  v_asset_payload jsonb := p_payload - 'uploadMode';
  v_link signage.photo_artwork_assignments%rowtype;
  v_receipt private.idempotency_keys%rowtype;
  v_result jsonb;
begin
  if v_actor is null then
    raise exception using errcode = '28000', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_project_id is null or p_sign_id is null or p_photo_version_id is null
    or coalesce(jsonb_typeof(p_payload), '') <> 'object'
    or (p_payload ? 'uploadMode' and jsonb_typeof(p_payload->'uploadMode') <> 'string')
    or v_mode not in ('REPLACE','APPEND')
    or coalesce(p_command_hash, '') !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key, '')) not between 1 and 200
    or btrim(coalesce(p_trace_id, '')) = ''
  then
    raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID';
  end if;

  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  perform 1 from signage.photo_versions as photo
  where photo.organization_id = v_organization_id
    and photo.project_id = p_project_id
    and photo.sign_id = p_sign_id
    and photo.id = p_photo_version_id;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_organization_id::text || ':' || p_project_id::text
      || ':' || p_sign_id::text || ':' || p_photo_version_id::text, 0));

  select * into v_receipt from private.idempotency_keys as receipt
  where receipt.organization_id = v_organization_id
    and receipt.command_scope = 'UPLOAD_ARTWORK_TO_PHOTO'
    and receipt.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_receipt.command_hash <> p_command_hash
      or v_receipt.actor_user_id <> v_actor
      or v_receipt.result_project_id <> p_project_id
      or v_receipt.result_payload->>'signId' <> p_sign_id::text
      or v_receipt.result_payload->>'photoVersionId' <> p_photo_version_id::text
      or v_receipt.result_payload->>'mode' <> v_mode then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select (v_receipt.result_payload->>'artworkVersionId')::bigint, true;
    return;
  end if;

  -- Requests completed before this migration have association receipts only.
  -- Return their original result without changing the newer active selection.
  select * into v_link from signage.photo_artwork_assignments as link
  where link.organization_id = v_organization_id
    and link.idempotency_key = p_idempotency_key;
  if found then
    if v_link.project_id <> p_project_id or v_link.sign_id <> p_sign_id
      or v_link.photo_version_id <> p_photo_version_id
      or v_link.actor_user_id <> v_actor
      or v_link.command_hash <> p_command_hash then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_link.artwork_version_id, true;
    return;
  end if;

  select result.artifact_id, result.replayed
  into v_artwork_id, v_command_replayed
  from private.authenticated_apply_mockup_command(
    p_project_id, p_sign_id, 'UPLOAD_ARTWORK', v_asset_payload,
    p_idempotency_key, p_command_hash, p_trace_id
  ) as result;

  if v_mode = 'REPLACE' then
    update signage.photo_artwork_assignments as assignment
    set superseded_at = now()
    where assignment.organization_id = v_organization_id
      and assignment.project_id = p_project_id
      and assignment.sign_id = p_sign_id
      and assignment.photo_version_id = p_photo_version_id
      and assignment.artwork_version_id <> v_artwork_id
      and assignment.superseded_at is null;
  end if;
  insert into signage.photo_artwork_assignments (
    organization_id, project_id, sign_id, photo_version_id,
    artwork_version_id, actor_user_id, idempotency_key, command_hash
  ) values (
    v_organization_id, p_project_id, p_sign_id, p_photo_version_id,
    v_artwork_id, v_actor, p_idempotency_key, p_command_hash
  ) on conflict on constraint photo_artwork_assignments_pk
    do update set superseded_at = null;

  v_result := jsonb_build_object(
    'signId', p_sign_id::text,
    'photoVersionId', p_photo_version_id::text,
    'artworkVersionId', v_artwork_id::text,
    'mode', v_mode
  );
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'UPLOAD_ARTWORK_TO_PHOTO', p_idempotency_key,
    p_command_hash, v_actor, p_project_id, v_result, p_trace_id
  );
  return query select v_artwork_id, v_command_replayed;
end;
$$;

revoke all on function api.upload_artwork_to_photo(
  bigint, bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
grant execute on function api.upload_artwork_to_photo(
  bigint, bigint, bigint, jsonb, text, text, text
) to authenticated;

-- A superseded logo is no longer a valid generation source. Legacy artwork
-- versions without a photo assignment retain their prior sign-wide behavior.
create or replace function private.enforce_mockup_artwork_photo_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.artwork_version_id = new.artwork_version_id
  ) and not exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.photo_version_id = new.photo_version_id
      and assignment.artwork_version_id = new.artwork_version_id
      and assignment.superseded_at is null
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_ARTWORK_PHOTO_MISMATCH';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_mockup_artwork_photo_scope()
  from public, anon, authenticated, service_role;

-- The API workspace wrapper from schema 88 continues to call this function.
-- Omit superseded assignments so A-B-A navigation restores each photo's
-- durable active artwork set without depending on browser local storage.
create or replace function private.project_mockup_workspace_with_photo_scoped_artwork(
  p_actor_user_id uuid,
  p_project_id bigint
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace jsonb;
  v_signs jsonb;
  v_organization_id bigint;
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  v_workspace := private.project_mockup_workspace_with_generated_mockups(
    p_actor_user_id,
    p_project_id
  );
  v_organization_id := (v_workspace->>'organizationId')::bigint;

  select coalesce(jsonb_agg(
    sign.value || jsonb_build_object(
      'artworks', coalesce((
        select jsonb_agg(
          artwork.value || jsonb_build_object(
            'photo_version_id', assignment.photo_version_id::text
          ) order by artwork.ordinality, assignment.photo_version_id
        )
        from jsonb_array_elements(coalesce(sign.value->'artworks', '[]'::jsonb))
          with ordinality as artwork(value, ordinality)
        left join signage.photo_artwork_assignments as assignment
          on assignment.organization_id = v_organization_id
          and assignment.project_id = p_project_id
          and assignment.sign_id = (sign.value->>'id')::bigint
          and assignment.artwork_version_id = (artwork.value->>'id')::bigint
        where assignment.superseded_at is null
      ), '[]'::jsonb)
    ) order by sign.ordinality
  ), '[]'::jsonb)
  into v_signs
  from jsonb_array_elements(coalesce(v_workspace->'signs', '[]'::jsonb))
    with ordinality as sign(value, ordinality);

  return jsonb_set(v_workspace, '{signs}', v_signs);
end;
$$;

revoke all on function private.project_mockup_workspace_with_photo_scoped_artwork(uuid, bigint)
  from public, anon, service_role;
grant execute on function private.project_mockup_workspace_with_photo_scoped_artwork(uuid, bigint)
  to authenticated;
