-- source: supabase/schemas/193_mockup_orphaned_attempt_recovery.sql
-- Reconcile orphaned mockup attempts so a timed-out job cannot permanently
-- block new generation with MOCKUP_PREVIOUS_RESULT_UNCONFIRMED.
--
-- An attempt leaves CALL_STARTED and enters REVIEWED/QA_FAILED only through the
-- worker's review/fail calls, both of which require the job to still be RUNNING.
-- When a job times out it is flipped to MANUAL_REVIEW (MOCKUP_PAID_SUBMISSION_AMBIGUOUS),
-- leaving any already-inserted CALL_STARTED attempt orphaned forever. A subsequent
-- start then hits the MANUAL_REVIEW guard (or the CALL_STARTED guard inside
-- prepare) and can never proceed, deadlocking the photo.
--
-- This helper marks those orphaned attempts QA_FAILED (satisfying the
-- mockup_attempt_review_check constraint) so the photo is no longer blocked.
-- It only touches attempts whose owning job is already terminal (not QUEUED /
-- RUNNING), so a genuinely in-flight generation is never disturbed.
create function private.reconcile_orphaned_mockup_attempts(
  p_organization_id bigint,
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint
) returns integer language plpgsql security definer set search_path = '' as $$
declare v_reconciled integer := 0;
begin
  if coalesce(auth.jwt()->>'role','') not in ('service_role') then
    raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED';
  end if;
  update signage.mockup_generation_attempts as attempt
  set state = 'QA_FAILED',
      generation_cost_micros = 0,
      review_cost_micros = null,
      error_code = 'MOCKUP_ATTEMPT_ORPHANED',
      finished_at = now()
  from signage.mockup_generation_jobs as job
  where attempt.organization_id = job.organization_id
    and attempt.job_id = job.id
    and attempt.organization_id = p_organization_id
    and attempt.project_id = p_project_id
    and attempt.sign_id = p_sign_id
    and attempt.photo_version_id = p_photo_version_id
    and attempt.state = 'CALL_STARTED'
    and job.status not in ('QUEUED', 'RUNNING');
  get diagnostics v_reconciled = row_count;
  return v_reconciled;
end;
$$;
revoke all on function private.reconcile_orphaned_mockup_attempts(bigint,bigint,bigint,bigint) from public, anon, authenticated;

create or replace function private.start_mockup_generation(
  p_actor_user_id uuid, p_project_id bigint, p_sign_id bigint, p_photo_version_id bigint,
  p_cleanup_version_id bigint, p_artwork_version_id bigint,
  p_manifest jsonb, p_day_prompt text, p_night_prompt text,
  p_prompt_version text, p_idempotency_key text, p_command_hash text,
  p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := p_actor_user_id;
  v_job signage.mockup_generation_jobs%rowtype;
  v_photo signage.photo_versions%rowtype;
  v_source_hash text;
  v_approved jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_START_DENIED'; end if;
  if v_actor is null then raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED'; end if;
  if p_project_id is null or p_sign_id is null or p_photo_version_id is null
    or p_artwork_version_id is null
    or p_manifest is null or jsonb_typeof(p_manifest) <> 'object'
    or p_command_hash !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key,'')) not between 1 and 200
    or char_length(coalesce(p_day_prompt,'')) < 1
    or (p_night_prompt is not null and char_length(p_night_prompt) < 1)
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
  -- Reconcile any attempt left CALL_STARTED by a job that already went terminal
  -- (e.g. the timeout above). Without this, the MANUAL_REVIEW guard below, or
  -- the CALL_STARTED guard inside prepare, deadlocks the photo forever.
  perform private.reconcile_orphaned_mockup_attempts(
    v_org, p_project_id, p_sign_id, p_photo_version_id);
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
  -- reconciled. When the ambiguous job never produced any result (no DAY and no
  -- NIGHT), there is nothing left to reconcile, so release it to FAILED instead
  -- of deadlocking the photo.
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status = 'MANUAL_REVIEW'
    and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS'
    and day_result is null and night_result is null;
  if found then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_PAID_SUBMISSION_LOST', completed_at = now()
      where organization_id = v_org and project_id = p_project_id
        and sign_id = p_sign_id and photo_version_id = p_photo_version_id
        and status = 'MANUAL_REVIEW'
        and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS'
        and day_result is null and night_result is null;
  end if;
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
  if p_manifest ? 'cardUpdate' then
    if p_manifest ? 'approvedDayScene' then
      raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
    end if;
    perform private.require_mockup_card_parent(
      v_org,p_project_id,p_sign_id,p_photo_version_id,p_cleanup_version_id,
      p_manifest->'cardUpdate',p_night_prompt is not null
    );
    if (p_manifest->'cardUpdate'->>'kind' = 'artwork' and (
        (p_manifest->'cardUpdate'->>'id') is distinct from p_artwork_version_id::text
        or p_manifest->'spec' ? 'composition'
      )) or (p_manifest->'cardUpdate'->>'kind' = 'text' and (
        jsonb_typeof(p_manifest#>'{spec,composition,textLines}') is distinct from 'array'
        or jsonb_typeof(p_manifest#>'{spec,composition,artworkElements}') is distinct from 'array'
        or p_manifest#>>'{spec,composition,textLines,0,id}' is distinct from p_manifest->'cardUpdate'->>'id'
        or p_manifest#>'{spec,composition,textLines,1}' is not null
        or p_manifest#>'{spec,composition,artworkElements,0}' is not null
      )) then
      raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
    end if;
  end if;
  -- An explicitly accepted DAY background is frozen to this authorized source.
  -- Clients supply bytes; the HTTP boundary derives hash and dimensions.
  if p_manifest ? 'approvedDayScene' then
    v_approved := p_manifest->'approvedDayScene';
    if jsonb_typeof(v_approved) is distinct from 'object'
      or coalesce(v_approved->>'hash','') !~ '^[0-9a-f]{64}$'
      or coalesce(v_approved->>'sourceHash','') !~ '^[0-9a-f]{64}$'
      or (v_approved->>'mimeType') is distinct from 'image/png'
      or coalesce(v_approved->>'widthPixels','') !~ '^[1-9][0-9]{0,6}$'
      or coalesce(v_approved->>'heightPixels','') !~ '^[1-9][0-9]{0,6}$'
    then raise exception using errcode = '22023', message = 'MOCKUP_APPROVED_DAY_SCENE_INVALID'; end if;
    select * into strict v_photo from signage.photo_versions
      where organization_id = v_org and project_id = p_project_id
        and sign_id = p_sign_id and id = p_photo_version_id;
    v_source_hash := v_photo.content_hash;
    if p_cleanup_version_id is not null then
      select cleanup.clean_plate_hash into v_source_hash from signage.cleanup_versions as cleanup
        where cleanup.organization_id = v_org and cleanup.project_id = p_project_id
          and cleanup.sign_id = p_sign_id and cleanup.photo_version_id = p_photo_version_id
          and cleanup.id = p_cleanup_version_id and cleanup.status = 'SUCCEEDED';
    end if;
    if v_source_hash is null or (v_approved->>'sourceHash') is distinct from v_source_hash
      or (v_approved->>'widthPixels')::integer is distinct from v_photo.width_pixels
      or (v_approved->>'heightPixels')::integer is distinct from v_photo.height_pixels
      or (v_approved->>'widthPixels')::bigint * (v_approved->>'heightPixels')::bigint > 40000000
    then raise exception using errcode = '22023', message = 'MOCKUP_APPROVED_DAY_SCENE_INVALID'; end if;
  end if;
  perform 1 from signage.artwork_versions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and id = p_artwork_version_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_ARTWORK_NOT_FOUND'; end if;
  if not private.mockup_artwork_is_active_for_photo(
    v_org,p_project_id,p_sign_id,p_photo_version_id,p_artwork_version_id
  ) then raise exception using errcode = '40001',
    message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE'; end if;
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
  v_card_base jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  -- Read identity without locking, then serialize with photo-scoped Upload/Complete
  -- writers before taking the job row lock. This keeps a superseded logo from
  -- reaching the paid provider and uses the same lock order as completion.
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':' ||
    v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
    update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
      error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
      where id = p_job_id;
    perform private.reconcile_orphaned_mockup_attempts(
      v_job.organization_id, v_job.project_id, v_job.sign_id, v_job.photo_version_id);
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
  if not private.mockup_artwork_is_active_for_photo(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.artwork_version_id
  ) then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.manifest ? 'cardUpdate' then
    begin
      v_card_base := private.require_mockup_card_parent(
        v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
        v_job.cleanup_version_id,v_job.manifest->'cardUpdate',v_job.night_prompt is not null
      );
    exception when sqlstate '40001' or sqlstate '22023' then
      update signage.mockup_generation_jobs set status = 'FAILED',
        error_code = sqlerrm, completed_at = now()
        where id = p_job_id;
      return null;
    end;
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
    'approvedDayScene',case when v_job.manifest ? 'approvedDayScene' then
      (v_job.manifest->'approvedDayScene') || jsonb_build_object('path',
        v_job.organization_id::text || '/project-assets/' || (v_job.manifest->'approvedDayScene'->>'hash'))
      else null end,
    'spec',v_job.manifest->'spec','placement',v_job.manifest->'placement',
    'dayPrompt',v_job.day_prompt,'nightPrompt',v_job.night_prompt,
    'profile',v_job.profile_snapshot) || case when v_job.manifest ? 'cardUpdate' then
      jsonb_build_object('cardUpdate', v_job.manifest->'cardUpdate', 'cardBase', v_card_base)
      else '{}'::jsonb end;
end;
$$;
