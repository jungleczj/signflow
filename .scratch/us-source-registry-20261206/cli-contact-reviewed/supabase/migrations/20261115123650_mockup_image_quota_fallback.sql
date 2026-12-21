-- source: supabase/schemas/107_mockup_image_quota_fallback.sql
-- SignFlow image-only candidates. Approval, real evaluation and price review
-- are separate gates; this migration never promotes a model or replaces primary.
insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, evaluated_at, unit_cost_micros,
  request_limits, prompt_template, output_schema
)
select candidate.route_key, 'GOOGLE', candidate.model_id,
  'SIGN_MOCKUP', 'PENDING_EVALUATION', null, null,
  jsonb_build_object(
    'endpoint', 'https://generativelanguage.googleapis.com/v1beta/models/' || candidate.model_id || ':generateContent',
    'timeout_ms', 180000, 'max_input_bytes', 37748736, 'max_output_bytes', 16777216
  ), primary_model.prompt_template, primary_model.output_schema
from (values
  ('image.mockup.generate.fallback.flash-image', 'gemini-3.1-flash-image'),
  ('image.mockup.generate.fallback.flash-lite-image', 'gemini-3.1-flash-lite-image'),
  ('image.mockup.generate.fallback.pro-image', 'gemini-3-pro-image')
) as candidate(route_key, model_id)
cross join private.ai_model_registry as primary_model
where primary_model.route_key = 'image.mockup.generate'
on conflict (route_key) do nothing;

-- ADR-0002's per-image provider reserve, in millionths of USD. This is an
-- estimate ceiling, not actual billing. Preserve any existing routing policy.
update private.ai_model_registry
set request_limits = request_limits || jsonb_build_object(
  'fallback_route_keys', jsonb_build_array(
    'image.mockup.generate.fallback.flash-image',
    'image.mockup.generate.fallback.flash-lite-image',
    'image.mockup.generate.fallback.pro-image'
  ), 'fallback_max_unit_cost_micros', 220000
), updated_at = now()
where route_key = 'image.mockup.generate'
  and not (request_limits ? 'fallback_route_keys')
  and not (request_limits ? 'fallback_max_unit_cost_micros');

create or replace function private.mockup_image_fallback_snapshot(
  p_primary private.ai_model_registry
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_routes jsonb := coalesce(p_primary.request_limits->'fallback_route_keys','[]'::jsonb);
  v_budget bigint;
  v_route text;
  v_registry private.ai_model_registry%rowtype;
  v_seen text[] := array[p_primary.model_id];
  v_profiles jsonb := '[]'::jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  if jsonb_typeof(v_routes) <> 'array' then
    raise exception using errcode = '22023', message = 'MOCKUP_MODEL_CONFIG_INVALID';
  end if;
  if jsonb_array_length(v_routes) > 3 then
    raise exception using errcode = '22023', message = 'MOCKUP_MODEL_CONFIG_INVALID';
  end if;
  if coalesce(p_primary.request_limits->>'fallback_max_unit_cost_micros','') !~ '^[0-9]{1,9}$' then
    return jsonb_build_object('fallbackProfiles',v_profiles);
  end if;
  v_budget := (p_primary.request_limits->>'fallback_max_unit_cost_micros')::bigint;
  for v_route in select value from jsonb_array_elements_text(v_routes) loop
    select * into v_registry from private.ai_model_registry
    where route_key = v_route and route_key like 'image.mockup.generate.fallback.%';
    if not found then continue; end if;
    if v_registry.provider = 'GOOGLE' and v_registry.purpose = 'SIGN_MOCKUP'
      and v_registry.status = 'APPROVED' and v_registry.evaluated_at is not null
      and v_registry.evaluated_at <= now()
      and v_registry.unit_cost_micros is not null
      and v_registry.unit_cost_micros <= v_budget
      and not (v_registry.model_id = any(v_seen))
      and v_registry.model_id ~ '^[a-zA-Z0-9._-]+$'
      and v_registry.request_limits->>'endpoint' =
        'https://generativelanguage.googleapis.com/v1beta/models/' || v_registry.model_id || ':generateContent'
    then
      v_seen := array_append(v_seen,v_registry.model_id);
      v_profiles := v_profiles || jsonb_build_array(jsonb_build_object(
        'routeKey',v_registry.route_key,'provider',v_registry.provider,
        'modelId',v_registry.model_id,'status',v_registry.status,'evaluatedAt',v_registry.evaluated_at,
        'endpoint',v_registry.request_limits->>'endpoint',
        'timeoutMs',(v_registry.request_limits->>'timeout_ms')::integer,
        'maxInputBytes',(v_registry.request_limits->>'max_input_bytes')::integer,
        'maxOutputBytes',(v_registry.request_limits->>'max_output_bytes')::integer,
        'unitCostMicros',v_registry.unit_cost_micros
      ));
    end if;
  end loop;
  return jsonb_build_object('fallbackMaxUnitCostMicros',v_budget,'fallbackProfiles',v_profiles);
end;
$$;

revoke all on function private.mockup_image_fallback_snapshot(private.ai_model_registry)
  from public, anon, authenticated;
grant execute on function private.mockup_image_fallback_snapshot(private.ai_model_registry)
  to service_role;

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
      'unitCostMicros',v_registry.unit_cost_micros) || private.mockup_image_fallback_snapshot(v_registry)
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
