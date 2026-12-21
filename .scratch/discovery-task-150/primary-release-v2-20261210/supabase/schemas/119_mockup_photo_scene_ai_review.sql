-- Task 128: allow a known uncertain photo scene to use the existing AI
-- review path for frozen DAY/NIGHT candidates. No model status is changed.
-- Unapproved review models remain blocked before a paid review call.
create or replace function private.claim_existing_mockup_ai_review(p_job_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_claim signage.mockup_ai_review_claims%rowtype;
  v_model private.ai_model_registry%rowtype;
  v_photo signage.photo_versions%rowtype;
  v_cleanup signage.cleanup_versions%rowtype;
  v_artwork signage.artwork_versions%rowtype;
  v_current_job_id bigint;
  v_profile jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if v_job.status = 'SUCCEEDED' and exists (
    select 1 from signage.mockup_ai_visual_reviews as review
    where review.organization_id = v_job.organization_id and review.job_id = p_job_id
      and review.verdict = 'PASS') then
    return jsonb_build_object('state','COMPLETE','jobId',p_job_id::text);
  end if;
  if v_job.status <> 'MANUAL_REVIEW'
    or coalesce(v_job.manifest ? 'cardUpdate', false)
    or coalesce(v_job.manifest->'spec' ? 'composition', false)
    or coalesce(v_job.error_code,'') not in (
      'MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED',
      'MOCKUP_SIGN_COLOR_REVIEW_REQUIRED',
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED',
      'MOCKUP_PHOTO_SCENE_REVIEW_REQUIRED')
    or v_job.day_result is null
    or (v_job.night_prompt is null) <> (v_job.night_result is null) then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_NOT_READY';
  end if;
  select * into v_claim from signage.mockup_ai_review_claims
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if found then
    if v_claim.state = 'COMPLETE' then
      return jsonb_build_object('state','COMPLETE','jobId',p_job_id::text);
    end if;
    if v_claim.state = 'CALL_STARTED' then
      return jsonb_build_object('state','AMBIGUOUS','jobId',p_job_id::text);
    end if;
    if v_claim.reserved_at > now() - interval '2 minutes' then
      return jsonb_build_object('state','IN_PROGRESS','jobId',p_job_id::text);
    end if;
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.status <> 'APPROVED'
    or v_model.evaluated_at is null or v_model.evaluated_at > now()
    or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.unit_cost_micros is null or v_model.unit_cost_micros > 900000
    or v_model.model_id !~ '^[a-zA-Z0-9._-]+$'
    or v_model.request_limits->>'endpoint' <>
      'https://generativelanguage.googleapis.com/v1beta/models/' || v_model.model_id || ':generateContent'
    or coalesce(v_model.request_limits->>'timeout_ms','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_input_bytes','') !~ '^[1-9][0-9]{0,8}$'
    or coalesce(v_model.request_limits->>'max_output_bytes','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_output_tokens','') !~ '^[1-9][0-9]{0,5}$'
    or jsonb_typeof(v_model.output_schema) <> 'object' then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  if not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;
  if not private.mockup_artwork_is_active_for_photo(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
  end if;
  perform 1 from signage.mockup_generation_jobs as newer
    where newer.organization_id = v_job.organization_id
      and newer.project_id = v_job.project_id and newer.sign_id = v_job.sign_id
      and newer.photo_version_id = v_job.photo_version_id and newer.id > p_job_id;
  if found then raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_STALE'; end if;
  select current_pointer.job_id into v_current_job_id
    from signage.mockup_generation_current as current_pointer
    where current_pointer.organization_id = v_job.organization_id
      and current_pointer.project_id = v_job.project_id
      and current_pointer.sign_id = v_job.sign_id
      and current_pointer.photo_version_id = v_job.photo_version_id for update;
  if v_current_job_id is not null and v_current_job_id >= p_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  if v_job.manifest ? 'cardUpdate' then
    if v_current_job_id::text is distinct from
      v_job.manifest#>>'{cardUpdate,expectedCurrentJobId}' then
      raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
    end if;
    perform private.require_mockup_card_parent(
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
      v_job.cleanup_version_id,v_job.manifest->'cardUpdate',v_job.night_prompt is not null);
    perform private.require_mockup_card_result_layers(
      v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.day_result);
    if v_job.night_result is not null then
      perform private.require_mockup_card_result_layers(
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.night_result);
    end if;
  end if;
  select * into v_photo from signage.photo_versions
    where organization_id = v_job.organization_id and project_id = v_job.project_id
      and sign_id = v_job.sign_id and id = v_job.photo_version_id;
  if v_job.cleanup_version_id is not null then
    select * into v_cleanup from signage.cleanup_versions
      where organization_id = v_job.organization_id and project_id = v_job.project_id
        and sign_id = v_job.sign_id and photo_version_id = v_job.photo_version_id
        and id = v_job.cleanup_version_id and status = 'SUCCEEDED';
  end if;
  select * into v_artwork from signage.artwork_versions
    where organization_id = v_job.organization_id and project_id = v_job.project_id
      and sign_id = v_job.sign_id and id = v_job.artwork_version_id;
  if v_photo.id is null or v_artwork.id is null
    or (v_job.cleanup_version_id is not null and v_cleanup.id is null)
    or coalesce(v_job.day_result->>'hash','') !~ '^[0-9a-f]{64}$'
    or v_job.day_result->>'path' <>
      v_job.organization_id::text || '/project-assets/' || v_job.day_result->>'hash'
    or (v_job.night_result is not null and (
      coalesce(v_job.night_result->>'hash','') !~ '^[0-9a-f]{64}$'
      or v_job.night_result->>'path' <>
        v_job.organization_id::text || '/project-assets/' || v_job.night_result->>'hash')) then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_RESULT_INVALID';
  end if;
  if v_claim.job_id is null then
    insert into signage.mockup_ai_review_claims (
      organization_id,project_id,sign_id,photo_version_id,job_id,
      actor_user_id,idempotency_key,claim_token,state
    ) values (
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
      v_job.id,v_job.actor_user_id,'AI_REVIEW:' || v_job.id::text,
      gen_random_uuid(),'RESERVED'
    ) returning * into v_claim;
  else
    update signage.mockup_ai_review_claims
      set claim_token = gen_random_uuid(), reserved_at = now()
      where organization_id = v_job.organization_id and job_id = p_job_id
        and state = 'RESERVED' and call_started_at is null
      returning * into v_claim;
  end if;
  v_profile := jsonb_build_object(
    'routeKey',v_model.route_key,'provider',v_model.provider,
    'modelId',v_model.model_id,'status',v_model.status,
    'evaluatedAt',v_model.evaluated_at,
    'endpoint',v_model.request_limits->>'endpoint',
    'promptTemplate',v_model.prompt_template,'outputSchema',v_model.output_schema,
    'timeoutMs',(v_model.request_limits->>'timeout_ms')::integer,
    'maxInputBytes',(v_model.request_limits->>'max_input_bytes')::integer,
    'maxOutputBytes',(v_model.request_limits->>'max_output_bytes')::integer,
    'maxOutputTokens',(v_model.request_limits->>'max_output_tokens')::integer,
    'unitCostMicros',v_model.unit_cost_micros
  );
  return jsonb_build_object(
    'state','CLAIMED','claimToken',v_claim.claim_token::text,
    'jobId',v_job.id::text,'organizationId',v_job.organization_id::text,
    'projectId',v_job.project_id::text,'signId',v_job.sign_id::text,
    'photoVersionId',v_job.photo_version_id::text,
    'cleanPlate',case when v_job.cleanup_version_id is null then
      jsonb_build_object('path',v_photo.storage_object_name,
        'hash',v_photo.content_hash,'mimeType',v_photo.mime_type)
      else jsonb_build_object('path',v_cleanup.clean_plate_storage_object_name,
        'hash',v_cleanup.clean_plate_hash,'mimeType','image/png') end,
    'artwork',jsonb_build_object('path',v_artwork.storage_object_name,
      'hash',v_artwork.content_hash,'mimeType',v_artwork.mime_type),
    'day',jsonb_build_object('path',v_job.day_result->>'path',
      'hash',v_job.day_result->>'hash','mimeType','image/png'),
    'night',case when v_job.night_result is null then null else
      jsonb_build_object('path',v_job.night_result->>'path',
        'hash',v_job.night_result->>'hash','mimeType','image/png') end,
    'spec',v_job.manifest->'spec','placement',v_job.manifest->'placement',
    'profile',v_profile
  );
end;
$$;

create or replace function private.complete_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid, p_review jsonb, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_claim signage.mockup_ai_review_claims%rowtype;
  v_review signage.mockup_ai_visual_reviews%rowtype;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  select * into v_claim from signage.mockup_ai_review_claims
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if not found or v_claim.claim_token <> p_claim_token then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_CLAIM_STALE';
  end if;
  if v_claim.state = 'COMPLETE' then
    select * into v_review from signage.mockup_ai_visual_reviews
      where organization_id = v_job.organization_id and job_id = p_job_id;
    if not found or v_review.output_hash is distinct from p_review->>'outputHash' then
      raise exception using errcode = '23505', message = 'MOCKUP_REVIEW_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,'replayed',true);
  end if;
  if v_claim.state <> 'CALL_STARTED' or v_claim.call_started_at is null
    or v_job.status <> 'MANUAL_REVIEW'
    or coalesce(v_job.error_code,'') not in (
      'MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED',
      'MOCKUP_SIGN_COLOR_REVIEW_REQUIRED',
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED',
      'MOCKUP_PHOTO_SCENE_REVIEW_REQUIRED')
    or v_job.lease_token is null then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  -- The intermediate transition is private to this transaction. The shared
  -- completion function rechecks every candidate/source/current guard and
  -- publishes the exact stored image hashes with no regeneration.
  update signage.mockup_generation_jobs set status = 'RUNNING'
    where organization_id = v_job.organization_id and id = p_job_id;
  v_result := private.complete_mockup_ai_review(
    p_job_id,v_job.lease_token,v_job.day_result,v_job.night_result,
    p_review,p_trace_id);
  update signage.mockup_ai_review_claims
    set state = 'COMPLETE', completed_at = now()
    where organization_id = v_job.organization_id and job_id = p_job_id;
  return v_result;
end;
$$;
