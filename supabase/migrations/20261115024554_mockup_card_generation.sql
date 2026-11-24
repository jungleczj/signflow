-- source: supabase/schemas/106_mockup_card_generation.sql
-- The worker additionally verifies PNG bytes, dimensions and SHA-256 against
-- this metadata before sending any card render to the provider.
create function private.valid_mockup_card_base_image(p_org bigint, p_result jsonb)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select coalesce(jsonb_typeof(p_result) = 'object'
    and (p_result->>'hash') ~ '^[0-9a-f]{64}$'
    and (p_result->>'path') = (p_org::text || '/project-assets/' || (p_result->>'hash'))
    and (p_result->>'mimeType') = 'image/png'
    and (p_result->>'widthPixels') ~ '^[1-9][0-9]{0,6}$'
    and (p_result->>'heightPixels') ~ '^[1-9][0-9]{0,6}$', false)
$$;

-- Photo-scoped compare-and-swap for card generation and its eventual promotion.
-- Callers take the same photo lock before validating or moving the current pointer.
create function private.require_mockup_card_parent(
  p_org bigint, p_project bigint, p_sign bigint, p_photo bigint,
  p_cleanup bigint, p_card jsonb, p_requires_night boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_parent signage.mockup_generation_jobs%rowtype;
  v_has_night boolean;
begin
  if jsonb_typeof(p_card) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
  end if;
  if not (p_card ?& array['kind', 'id', 'expectedCurrentJobId'])
    or p_card - array['kind', 'id', 'expectedCurrentJobId'] <> '{}'::jsonb
    or jsonb_typeof(p_card->'id') is distinct from 'string'
    or coalesce(p_card->>'kind', '') not in ('artwork','text')
    or (p_card->>'kind' = 'artwork' and (p_card->>'id') !~ '^[1-9][0-9]{0,18}$')
    or (p_card->>'kind' = 'text' and (p_card->>'id') !~ '^[A-Za-z0-9._:-]{1,100}$')
    or jsonb_typeof(p_card->'expectedCurrentJobId') not in ('string','null')
    or (jsonb_typeof(p_card->'expectedCurrentJobId') = 'string'
      and (p_card->>'expectedCurrentJobId') !~ '^[1-9][0-9]{0,18}$') then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
  end if;

  select job.* into v_parent
  from signage.mockup_generation_current as current_pointer
  join signage.mockup_generation_jobs as job
    on job.organization_id = current_pointer.organization_id
    and job.project_id = current_pointer.project_id
    and job.sign_id = current_pointer.sign_id
    and job.photo_version_id = current_pointer.photo_version_id
    and job.id = current_pointer.job_id
  where current_pointer.organization_id = p_org
    and current_pointer.project_id = p_project
    and current_pointer.sign_id = p_sign
    and current_pointer.photo_version_id = p_photo
    and job.cleanup_version_id is not distinct from p_cleanup
    and job.status = 'SUCCEEDED';
  if v_parent.id::text is distinct from p_card->>'expectedCurrentJobId' then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  if v_parent.id is null then return null; end if;

  v_has_night := v_parent.night_result is not null;
  if v_has_night is distinct from p_requires_night then
    raise exception using errcode = '40001', message = 'MOCKUP_CARD_UPDATE_MODE_CONFLICT';
  end if;
  if not private.valid_mockup_card_base_image(p_org, v_parent.day_result)
    or (v_has_night and not private.valid_mockup_card_base_image(p_org, v_parent.night_result)) then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_BASE_INVALID';
  end if;
  return jsonb_build_object(
    'jobId', v_parent.id::text,
    'artworkVersionId', v_parent.artwork_version_id::text,
    'placement', v_parent.manifest->'placement',
    'spec', v_parent.manifest->'spec',
    'day', v_parent.day_result,
    'night', v_parent.night_result
  );
end;
$$;

-- Do not publish a flattened card result without metadata for the selected card.
-- The worker owns the validated geometry and underlay for all committed layers.
create function private.require_mockup_card_result_layers(
  p_card jsonb, p_artwork_version_id bigint, p_result jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_layers jsonb := p_result->'cardLayers';
begin
  if jsonb_typeof(v_layers) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESULT_INVALID';
  end if;
  if (select count(*) from jsonb_array_elements(v_layers) as layers(layer)
      where layer->>'kind' = p_card->>'kind' and layer->>'id' = p_card->>'id') <> 1
    or not exists (select 1 from jsonb_array_elements(v_layers) as layers(layer)
      where layer->>'kind' = p_card->>'kind' and layer->>'id' = p_card->>'id'
        and layer->>'artworkVersionId' = p_artwork_version_id::text) then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESULT_INVALID';
  end if;
end;
$$;

revoke all on function private.require_mockup_card_parent(bigint,bigint,bigint,bigint,bigint,jsonb,boolean)
  from public, anon, authenticated, service_role;
revoke all on function private.valid_mockup_card_base_image(bigint,jsonb)
  from public, anon, authenticated, service_role;
revoke all on function private.require_mockup_card_result_layers(jsonb,bigint,jsonb)
  from public, anon, authenticated, service_role;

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

create or replace function private.complete_mockup_generation(
  p_job_id bigint, p_lease_token uuid, p_status text,
  p_day jsonb, p_night jsonb, p_error_code text, p_trace_id text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  -- Read scope first, then serialize with start/upload/lifecycle before row
  -- locking. The second read observes the latest status after acquiring lock.
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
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
  if p_status = 'SUCCEEDED' and not private.mockup_artwork_is_active_for_photo(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.artwork_version_id
  ) then
    raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
  end if;
  if p_status = 'SUCCEEDED' and v_job.manifest ? 'cardUpdate' then
    perform private.require_mockup_card_parent(
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
      v_job.cleanup_version_id,v_job.manifest->'cardUpdate',v_job.night_prompt is not null
    );
    perform private.require_mockup_card_result_layers(
      v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_day
    );
    if p_night is not null then
      perform private.require_mockup_card_result_layers(
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_night
      );
    end if;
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

create or replace function private.accept_reviewed_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_expected_current_job_id bigint,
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
    or (p_expected_current_job_id is not null and p_expected_current_job_id < 1)
    or btrim(coalesce(p_idempotency_key, '')) = ''
    or char_length(coalesce(p_idempotency_key, '')) > 200
    or btrim(coalesce(p_trace_id, '')) = ''
    or char_length(coalesce(p_trace_id, '')) > 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_COMMAND_INVALID';
  end if;

  v_org := private.survey_photo_write_organization(p_project_id);
  v_command_hash := 'ACCEPT_REVIEW|' || p_project_id::text || '|'
    || p_sign_id::text || '|' || p_photo_version_id::text || '|'
    || p_job_id::text || '|CURRENT:'
    || coalesce(p_expected_current_job_id::text, 'null');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org::text || ':' || p_project_id::text || ':'
      || p_sign_id::text || ':' || p_photo_version_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text || ':ACCEPT_REVIEWED_MOCKUP:' || p_idempotency_key, 0));

  select * into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_org
    and stored.command_scope = 'ACCEPT_REVIEWED_MOCKUP'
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
  if not found then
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
  if v_job.status <> 'MANUAL_REVIEW'
    or coalesce(v_job.error_code, '') not in (
      'MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED',
      'MOCKUP_SIGN_COLOR_REVIEW_REQUIRED',
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED'
    ) then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_NOT_READY';
  end if;
  if v_job.day_result is null
    or jsonb_typeof(v_job.day_result) <> 'object'
    or coalesce(v_job.day_result->>'hash', '') !~ '^[0-9a-f]{64}$'
    or coalesce(v_job.day_result->>'path', '') <>
      (v_org::text || '/project-assets/' || (v_job.day_result->>'hash'))
    or coalesce(v_job.day_result->>'mimeType', '') <> 'image/png'
    or coalesce(v_job.day_result->>'widthPixels', '') !~ '^[1-9][0-9]*$'
    or coalesce(v_job.day_result->>'heightPixels', '') !~ '^[1-9][0-9]*$'
    or (v_job.night_prompt is null) <> (v_job.night_result is null)
    or (v_job.night_result is not null and (
      jsonb_typeof(v_job.night_result) <> 'object'
      or coalesce(v_job.night_result->>'hash', '') !~ '^[0-9a-f]{64}$'
      or coalesce(v_job.night_result->>'path', '') <>
        (v_org::text || '/project-assets/' || (v_job.night_result->>'hash'))
      or coalesce(v_job.night_result->>'mimeType', '') <> 'image/png'
      or coalesce(v_job.night_result->>'widthPixels', '') !~ '^[1-9][0-9]*$'
      or coalesce(v_job.night_result->>'heightPixels', '') !~ '^[1-9][0-9]*$'
    )) then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_RESULT_INVALID';
  end if;
  if not private.mockup_generation_source_is_current(
    v_org, p_project_id, p_sign_id, p_photo_version_id,
    v_job.cleanup_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;
  if not private.mockup_artwork_is_active_for_photo(
    v_org, p_project_id, p_sign_id, p_photo_version_id,
    v_job.artwork_version_id
  ) then
    raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
  end if;
  perform 1 from signage.mockup_generation_jobs as newer
  where newer.organization_id = v_org and newer.project_id = p_project_id
    and newer.sign_id = p_sign_id and newer.photo_version_id = p_photo_version_id
    and newer.id > p_job_id;
  if found then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_STALE';
  end if;

  select current_pointer.job_id into v_current_job_id
  from signage.mockup_generation_current as current_pointer
  where current_pointer.organization_id = v_org
    and current_pointer.project_id = p_project_id
    and current_pointer.sign_id = p_sign_id
    and current_pointer.photo_version_id = p_photo_version_id
  for update;
  if v_job.manifest ? 'cardUpdate' then
    if p_expected_current_job_id::text is distinct from v_job.manifest#>>'{cardUpdate,expectedCurrentJobId}' then
      raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
    end if;
    perform private.require_mockup_card_parent(
      v_org,p_project_id,p_sign_id,p_photo_version_id,v_job.cleanup_version_id,
      v_job.manifest->'cardUpdate',v_job.night_prompt is not null
    );
    perform private.require_mockup_card_result_layers(
      v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.day_result
    );
    if v_job.night_result is not null then
      perform private.require_mockup_card_result_layers(
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.night_result
      );
    end if;
  elsif v_current_job_id is distinct from p_expected_current_job_id
    or (v_current_job_id is not null and v_current_job_id >= p_job_id) then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;

  update signage.mockup_generation_jobs
  set status = 'SUCCEEDED', error_code = null
  where organization_id = v_org and id = p_job_id;
  insert into signage.mockup_generation_current (
    organization_id, project_id, sign_id, photo_version_id, job_id
  ) values (v_org, p_project_id, p_sign_id, p_photo_version_id, p_job_id)
  on conflict (organization_id, project_id, sign_id, photo_version_id)
    do update set job_id = excluded.job_id, updated_at = now();

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_org, p_project_id, v_actor, 'MOCKUP_REVIEWED_CANDIDATE_ACCEPTED',
    jsonb_build_object('jobId', v_current_job_id::text),
    jsonb_build_object('jobId', p_job_id::text, 'accepted', true),
    p_trace_id
  );
  v_result := jsonb_build_object('jobId', p_job_id::text, 'accepted', true);
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_org, 'ACCEPT_REVIEWED_MOCKUP', p_idempotency_key,
    v_command_hash, v_actor, p_project_id, v_result, p_trace_id
  );
  return v_result || jsonb_build_object('replayed', false);
end;
$$;

-- Read source versions from worker-written metadata. Malformed saved layers
-- must stop restoration before any active assignment changes.
create function private.mockup_card_restore_artwork_ids(p_result jsonb)
returns bigint[] language plpgsql immutable security invoker set search_path = '' as $$
declare v_layers jsonb := p_result->'cardLayers';
begin
  if jsonb_typeof(v_layers) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESTORE_LAYERS_INVALID';
  end if;
  if jsonb_array_length(v_layers) not between 1 and 1000 or exists (
    select 1 from jsonb_array_elements(v_layers) as layers(layer)
    where jsonb_typeof(layer->'artworkVersionId') is distinct from 'string'
      or coalesce(layer->>'artworkVersionId','') !~ '^[1-9][0-9]{0,18}$'
      or (char_length(layer->>'artworkVersionId') = 19
        and (layer->>'artworkVersionId') collate "C" > '9223372036854775807')
  ) then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESTORE_LAYERS_INVALID';
  end if;
  return array(
    select distinct (layer->>'artworkVersionId')::bigint
    from jsonb_array_elements(v_layers) as layers(layer)
    order by 1
  );
end;
$$;

revoke all on function private.mockup_card_restore_artwork_ids(jsonb)
  from public, anon, authenticated, service_role;

create or replace function private.restore_mockup_generation_with_artwork(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_expected_current_job_id bigint,
  p_expected_current_artwork_version_ids bigint[],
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
  v_current_artwork_version_ids bigint[] := '{}'::bigint[];
  v_expected_artwork_version_ids bigint[] := '{}'::bigint[];
  v_restore_artwork_version_ids bigint[];
  v_day_layer_artwork_ids bigint[];
  v_night_layer_artwork_ids bigint[];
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
    or (p_expected_current_job_id is not null and p_expected_current_job_id < 1)
    or p_expected_current_artwork_version_ids is null
    or cardinality(p_expected_current_artwork_version_ids) > 1000
    or exists (
      select 1 from unnest(p_expected_current_artwork_version_ids) as ids(value)
      where ids.value is null or ids.value < 1
    )
    or btrim(coalesce(p_idempotency_key, '')) = ''
    or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = ''
    or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_LIFECYCLE_COMMAND_INVALID';
  end if;

  select coalesce(array_agg(ids.value order by ids.value), '{}'::bigint[])
  into v_expected_artwork_version_ids
  from unnest(p_expected_current_artwork_version_ids) as ids(value);
  if cardinality(v_expected_artwork_version_ids)
    <> cardinality(p_expected_current_artwork_version_ids) then
    raise exception using errcode = '22023', message = 'MOCKUP_LIFECYCLE_COMMAND_INVALID';
  end if;

  v_org := private.survey_photo_write_organization(p_project_id);
  v_command_hash := 'RESTORE_PAIR|' || p_project_id::text || '|' || p_sign_id::text
    || '|' || p_photo_version_id::text || '|' || p_job_id::text
    || '|CURRENT_JOB:' || coalesce(p_expected_current_job_id::text, 'null')
    || '|CURRENT_ARTWORK:' || array_to_string(v_expected_artwork_version_ids, ',');

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org::text || ':' || p_project_id::text || ':'
      || p_sign_id::text || ':' || p_photo_version_id::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text || ':RESTORE_MOCKUP_GENERATION_WITH_ARTWORK:' || p_idempotency_key, 0));

  select * into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_org
    and stored.command_scope = 'RESTORE_MOCKUP_GENERATION_WITH_ARTWORK'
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
  if v_current_job_id is distinct from p_expected_current_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;

  perform 1 from signage.photo_artwork_assignments as assignment
  where assignment.organization_id = v_org
    and assignment.project_id = p_project_id
    and assignment.sign_id = p_sign_id
    and assignment.photo_version_id = p_photo_version_id
    and assignment.superseded_at is null
  for update;
  select coalesce(
    array_agg(assignment.artwork_version_id order by assignment.artwork_version_id),
    '{}'::bigint[]
  ) into v_current_artwork_version_ids
  from signage.photo_artwork_assignments as assignment
  where assignment.organization_id = v_org
    and assignment.project_id = p_project_id
    and assignment.sign_id = p_sign_id
    and assignment.photo_version_id = p_photo_version_id
    and assignment.superseded_at is null;
  if v_current_artwork_version_ids is distinct from v_expected_artwork_version_ids then
    raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_CONFLICT';
  end if;

  v_restore_artwork_version_ids := array[v_job.artwork_version_id];
  if v_job.manifest ? 'cardUpdate' then
    v_day_layer_artwork_ids := private.mockup_card_restore_artwork_ids(v_job.day_result);
    if (v_job.night_prompt is null) <> (v_job.night_result is null) then
      raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESTORE_LAYERS_INVALID';
    end if;
    if v_job.night_result is not null then
      v_night_layer_artwork_ids := private.mockup_card_restore_artwork_ids(v_job.night_result);
      if v_night_layer_artwork_ids is distinct from v_day_layer_artwork_ids then
        raise exception using errcode = '22023', message = 'MOCKUP_CARD_RESTORE_LAYERS_INVALID';
      end if;
    end if;
    v_restore_artwork_version_ids := array(
      select distinct ids.value
      from unnest(v_restore_artwork_version_ids || v_day_layer_artwork_ids) as ids(value)
      order by ids.value
    );

    -- A first assignment on another photo changes the meaning of a formerly
    -- sign-wide version. Lock the referenced versions in a stable order before
    -- distinguishing a historical same-photo link from an unlinked legacy one.
    perform artwork.id from signage.artwork_versions as artwork
    where artwork.organization_id = v_org and artwork.project_id = p_project_id
      and artwork.sign_id = p_sign_id and artwork.id = any(v_restore_artwork_version_ids)
    order by artwork.id for update;
    if exists (
      select 1 from unnest(v_restore_artwork_version_ids) as ids(value)
      where not exists (
        select 1 from signage.artwork_versions as artwork
        where artwork.organization_id = v_org and artwork.project_id = p_project_id
          and artwork.sign_id = p_sign_id and artwork.id = ids.value
      )
    ) then
      raise exception using errcode = '23503', message = 'MOCKUP_ARTWORK_VERSION_NOT_FOUND';
    end if;
    if exists (
      select 1 from unnest(v_restore_artwork_version_ids) as ids(value)
      where exists (
        select 1 from signage.photo_artwork_assignments as other_photo
        where other_photo.organization_id = v_org and other_photo.project_id = p_project_id
          and other_photo.sign_id = p_sign_id and other_photo.artwork_version_id = ids.value
          and other_photo.photo_version_id <> p_photo_version_id
      ) and not exists (
        select 1 from signage.photo_artwork_assignments as same_photo
        where same_photo.organization_id = v_org and same_photo.project_id = p_project_id
          and same_photo.sign_id = p_sign_id and same_photo.artwork_version_id = ids.value
          and same_photo.photo_version_id = p_photo_version_id
      )
    ) then
      raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
    end if;
  end if;

  if not exists (
    select 1 from signage.artwork_versions as artwork
    where artwork.organization_id = v_org
      and artwork.project_id = p_project_id
      and artwork.sign_id = p_sign_id
      and artwork.id = v_job.artwork_version_id
  ) then
    raise exception using errcode = '23503', message = 'MOCKUP_ARTWORK_VERSION_NOT_FOUND';
  end if;

  update signage.photo_artwork_assignments as assignment
  set superseded_at = now()
  where assignment.organization_id = v_org
    and assignment.project_id = p_project_id
    and assignment.sign_id = p_sign_id
    and assignment.photo_version_id = p_photo_version_id
    and assignment.superseded_at is null
    and assignment.artwork_version_id <> all(v_restore_artwork_version_ids);
  update signage.photo_artwork_assignments as assignment
  set superseded_at = null
  where assignment.organization_id = v_org
    and assignment.project_id = p_project_id
    and assignment.sign_id = p_sign_id
    and assignment.photo_version_id = p_photo_version_id
    and assignment.artwork_version_id = any(v_restore_artwork_version_ids)
    and assignment.superseded_at is not null;

  if v_had_current then
    update signage.mockup_generation_current as current_pointer
    set job_id = p_job_id, updated_at = now()
    where current_pointer.organization_id = v_org
      and current_pointer.project_id = p_project_id
      and current_pointer.sign_id = p_sign_id
      and current_pointer.photo_version_id = p_photo_version_id;
  else
    insert into signage.mockup_generation_current (
      organization_id, project_id, sign_id, photo_version_id, job_id
    ) values (v_org, p_project_id, p_sign_id, p_photo_version_id, p_job_id);
  end if;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_org, p_project_id, v_actor, 'MOCKUP_GENERATION_ARTWORK_PAIR_RESTORED',
    jsonb_build_object(
      'jobId', v_current_job_id::text,
      'artworkVersionIds', to_jsonb(v_current_artwork_version_ids)
    ),
    jsonb_build_object(
      'jobId', p_job_id::text,
      'artworkVersionId', v_job.artwork_version_id::text,
      'restored', true
    ) || case when v_job.manifest ? 'cardUpdate' then
      jsonb_build_object('artworkVersionIds', to_jsonb(v_restore_artwork_version_ids))
      else '{}'::jsonb end, p_trace_id
  );
  v_result := jsonb_build_object(
    'jobId', p_job_id::text,
    'artworkVersionId', v_job.artwork_version_id::text,
    'restored', true
  );
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_org, 'RESTORE_MOCKUP_GENERATION_WITH_ARTWORK', p_idempotency_key,
    v_command_hash, v_actor, p_project_id, v_result, p_trace_id
  );
  return v_result || jsonb_build_object('replayed', false);
end;
$$;

-- The dedicated entry point fails before queueing on an older deployed schema.
create function api.start_mockup_card_generation(
  p_actor_user_id uuid, p_project_id bigint, p_sign_id bigint, p_photo_version_id bigint,
  p_cleanup_version_id bigint, p_artwork_version_id bigint,
  p_manifest jsonb, p_day_prompt text, p_night_prompt text,
  p_prompt_version text, p_idempotency_key text, p_command_hash text,
  p_trace_id text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if (p_manifest ? 'cardUpdate') is distinct from true then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
  end if;
  return private.start_mockup_generation(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id,
    p_cleanup_version_id,p_artwork_version_id,p_manifest,p_day_prompt,p_night_prompt,
    p_prompt_version,p_idempotency_key,p_command_hash,p_trace_id);
end;
$$;
revoke all on function api.start_mockup_card_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function api.start_mockup_card_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  to service_role;

-- Rehydrate rendered text cards even when the latest job targeted Artwork.
create or replace function private.read_mockup_generation(
  p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_job signage.mockup_generation_jobs%rowtype;
  v_card_text_lines jsonb;
  v_card_text_artwork_version_ids jsonb;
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
  if v_job.status in ('SUCCEEDED','MANUAL_REVIEW')
    and jsonb_typeof(v_job.day_result->'cardLayers') = 'array' then
    -- Public editable snapshots only. The worker's layer bounds and underlays
    -- remain private. Project even nested fields rather than forwarding JSON.
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', line->'id', 'text', line->'text',
      'signType', line->'signType', 'fontFamily', line->'fontFamily',
      'fontWeight', line->'fontWeight', 'outline', line->'outline',
      'spacing', line->'spacing', 'lighting', line->'lighting',
      'mount', line->'mount', 'material', line->'material',
      'faceColor', line->'faceColor', 'returnColor', line->'returnColor',
      'ledColor', line->'ledColor', 'fontHash', line->'fontHash',
      'pathHash', line->'pathHash',
      'placement', jsonb_build_object(
        'centerX', line#>'{placement,centerX}', 'centerY', line#>'{placement,centerY}',
        'widthRatio', line#>'{placement,widthRatio}', 'heightRatio', line#>'{placement,heightRatio}',
        'rotationDegrees', line#>'{placement,rotationDegrees}'
      ),
      'bounds', jsonb_build_object(
        'x', line#>'{bounds,x}', 'y', line#>'{bounds,y}',
        'width', line#>'{bounds,width}', 'height', line#>'{bounds,height}'
      )
    )) order by ordinal) filter (where jsonb_typeof(line) = 'object'
      and line->>'id' = layer->>'id'), '[]'::jsonb),
      coalesce(jsonb_agg(distinct layer->>'artworkVersionId' order by layer->>'artworkVersionId')
        filter (where jsonb_typeof(layer->'artworkVersionId') = 'string'
          and (layer->>'artworkVersionId') ~ '^[1-9][0-9]{0,18}$'), '[]'::jsonb)
    into v_card_text_lines, v_card_text_artwork_version_ids
    from jsonb_array_elements(v_job.day_result->'cardLayers') with ordinality as layers(layer, ordinal)
    cross join lateral (select layer->'textLine' as line) as snapshot
    where layer->>'kind' = 'text';
  end if;
  return jsonb_build_object(
    'id', v_job.id::text,
    'organizationId', v_org::text,
    'cleanupVersionId', v_job.cleanup_version_id::text,
    'status', v_job.status,
    'dayHash', v_job.day_result->>'hash',
    'nightHash', v_job.night_result->>'hash',
    'placement', v_job.manifest->'placement',
    'spec', v_job.manifest->'spec',
    'nightView', v_job.manifest->'nightView',
    'artworkVersionId', v_job.artwork_version_id::text,
    'errorCode', v_job.error_code
  ) || case when v_card_text_lines is not null then
    jsonb_build_object(
      'cardTextLines', v_card_text_lines,
      'cardTextArtworkVersionIds', v_card_text_artwork_version_ids
    ) else '{}'::jsonb end;
end;
$$;
