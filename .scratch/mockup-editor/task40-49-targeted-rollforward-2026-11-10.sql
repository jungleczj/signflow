begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
do $preflight$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null
    or to_regclass('signage.photo_versions') is null
    or to_regprocedure('private.mockup_generation_source_is_current(bigint,bigint,bigint,bigint,bigint)') is null
    or to_regprocedure('private.archive_mockup_generation(bigint,bigint,bigint,bigint,text,text)') is null
    or to_regprocedure('private.restore_mockup_generation(bigint,bigint,bigint,bigint,text,text)') is null
    or to_regprocedure('api.archive_mockup_generation(bigint,bigint,bigint,bigint,text,text)') is not null
    or to_regprocedure('api.restore_mockup_generation(bigint,bigint,bigint,bigint,text,text)') is not null
    or to_regprocedure('api.photo_scene_context(bigint)') is not null
    or to_regprocedure('api.restore_mockup_generation_with_artwork(bigint,bigint,bigint,bigint,bigint,bigint[],text,text)') is not null
    or to_regprocedure('api.accept_reviewed_mockup_generation(bigint,bigint,bigint,bigint,bigint,text,text)') is not null
    or exists (select 1 from information_schema.columns where table_schema = 'signage' and table_name = 'photo_versions' and column_name = 'source_scene')
    or exists (select 1 from private.ai_model_registry where route_key = 'image.photo.scene_classify')
  then
    raise exception 'SIGNFLOW_REMOTE_STATE_CHANGED';
  end if;
end;
$preflight$;

-- API wrappers from reviewed lifecycle migration 20261101130000
create function api.archive_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.archive_mockup_generation(
    p_project_id, p_sign_id, p_photo_version_id, p_job_id,
    p_idempotency_key, p_trace_id
  )
$$;

revoke all on function api.archive_mockup_generation(bigint,bigint,bigint,bigint,text,text)
  from public, anon, service_role;
grant execute on function api.archive_mockup_generation(bigint,bigint,bigint,bigint,text,text)
  to authenticated;

create function api.restore_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.restore_mockup_generation(
    p_project_id, p_sign_id, p_photo_version_id, p_job_id,
    p_idempotency_key, p_trace_id
  )
$$;

revoke all on function api.restore_mockup_generation(bigint,bigint,bigint,bigint,text,text)
  from public, anon, service_role;
grant execute on function api.restore_mockup_generation(bigint,bigint,bigint,bigint,text,text)
  to authenticated;

-- BEGIN reviewed migration 20261103100000_mockup_generation_composition_readback.sql
-- source: supabase/schemas/92_mockup_generation_composition_readback.sql
-- Read back the frozen, photo-scoped input that produced a saved Mockup.
-- Keep the authorization and source-current checks from the active generation
-- read path; expose only the selected artwork id and editable Composition data.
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
    'spec', v_job.manifest->'spec',
    'nightView', v_job.manifest->'nightView',
    'artworkVersionId', v_job.artwork_version_id::text,
    'errorCode', v_job.error_code
  );
end;
$$;

revoke all on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  from public, anon, service_role;
grant execute on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  to authenticated;

-- END reviewed migration 20261103100000_mockup_generation_composition_readback.sql

-- BEGIN reviewed migration 20261105110000_mockup_generation_active_artwork_guard.sql
-- source: supabase/schemas/100_mockup_generation_active_artwork_guard.sql
-- Task 42: refuse to enqueue or claim a photo-scoped artwork after it has been superseded.
-- The claim path serializes against upload/completion using the same photo lock
-- before acquiring the generation-job row lock, so stale artwork never reaches
-- the paid model provider.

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

-- END reviewed migration 20261105110000_mockup_generation_active_artwork_guard.sql

-- BEGIN reviewed migration 20261109130000_mockup_generation_artwork_pair_restore.sql
-- source: supabase/schemas/101_mockup_generation_artwork_pair_restore.sql
-- Restoring a historical full-frame mockup must restore the exact Artwork
-- version used by that generation in the same photo-scoped transaction.

create function private.restore_mockup_generation_with_artwork(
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
    and assignment.artwork_version_id <> v_job.artwork_version_id;
  update signage.photo_artwork_assignments as assignment
  set superseded_at = null
  where assignment.organization_id = v_org
    and assignment.project_id = p_project_id
    and assignment.sign_id = p_sign_id
    and assignment.photo_version_id = p_photo_version_id
    and assignment.artwork_version_id = v_job.artwork_version_id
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
    ), p_trace_id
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

revoke all on function private.restore_mockup_generation_with_artwork(
  bigint,bigint,bigint,bigint,bigint,bigint[],text,text
) from public, anon, authenticated, service_role;

create function api.restore_mockup_generation_with_artwork(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_expected_current_job_id bigint,
  p_expected_current_artwork_version_ids bigint[],
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.restore_mockup_generation_with_artwork(
    p_project_id, p_sign_id, p_photo_version_id, p_job_id,
    p_expected_current_job_id, p_expected_current_artwork_version_ids,
    p_idempotency_key, p_trace_id
  )
$$;

revoke all on function api.restore_mockup_generation_with_artwork(
  bigint,bigint,bigint,bigint,bigint,bigint[],text,text
) from public, anon, service_role;
grant execute on function api.restore_mockup_generation_with_artwork(
  bigint,bigint,bigint,bigint,bigint,bigint[],text,text
) to authenticated;

-- END reviewed migration 20261109130000_mockup_generation_artwork_pair_restore.sql

-- BEGIN reviewed migration 20261109150000_photo_scene_classification.sql
-- Task 49: classify each immutable original photo before Mockup rendering.
-- A reservation is durable so concurrent uploads/workers cannot pay twice.
alter table signage.photo_versions
  add column source_scene text,
  add column source_scene_confidence numeric(5,4),
  add column source_scene_model_id text,
  add column source_scene_classified_at timestamptz,
  add column source_scene_claim_token uuid,
  add column source_scene_reserved_at timestamptz,
  add column source_scene_call_started_at timestamptz,
  add column source_scene_claim_model_id text,
  add column source_scene_error_code text,
  add constraint photo_versions_source_scene_check check (
    (source_scene is null and source_scene_confidence is null and source_scene_model_id is null and source_scene_classified_at is null)
    or (source_scene in ('DAY','NIGHT') and source_scene_confidence between 0.7 and 1
      and source_scene_model_id is not null and source_scene_classified_at is not null)
  ),
  add constraint photo_versions_scene_reservation_check check (
    (source_scene_claim_token is null and source_scene_reserved_at is null and source_scene_claim_model_id is null)
    or (source_scene_claim_token is not null and source_scene_reserved_at is not null and source_scene_claim_model_id is not null)
  );

insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, unit_cost_micros,
  request_limits, prompt_template, output_schema
) values (
  'image.photo.scene_classify', 'GOOGLE', 'gemini-3.8-flash',
  'PHOTO_SCENE_CLASSIFICATION', 'PENDING_EVALUATION', 900000,
  jsonb_build_object(
    'endpoint', 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    'timeout_ms', 30000, 'max_input_bytes', 2097152,
    'max_output_bytes', 4096, 'max_cost_micros', 900000,
    'evaluation_max_cost_micros_24h', 9000000
  ),
  'Classify the ORIGINAL uploaded site photograph as DAY or NIGHT from the ambient scene, sky, shadows, and practical lights. An illuminated sign alone does not make a daylight photo NIGHT. Dusk with a dark ambient environment counts as NIGHT. Return only JSON with scene and confidence.',
  '{"scene":"DAY|NIGHT","confidence":"number between 0 and 1"}'::jsonb
);

-- Read-only polling remains usable even when the model route is later disabled.
create function private.photo_scene_context(p_photo_version_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_photo signage.photo_versions%rowtype; v_root signage.photo_versions%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  select * into v_photo from signage.photo_versions where id = p_photo_version_id;
  if not found then raise exception using errcode = '23503', message = 'PHOTO_NOT_FOUND'; end if;
  select * into v_root from signage.photo_versions
    where id = coalesce(v_photo.source_survey_photo_version_id,v_photo.id)
      and organization_id = v_photo.organization_id and project_id = v_photo.project_id
      and source_survey_photo_version_id is null;
  if not found then raise exception using errcode = '23503', message = 'PHOTO_ROOT_NOT_FOUND'; end if;
  return jsonb_build_object('photoVersionId',v_root.id::text,'scene',v_root.source_scene,
    'state',case when v_root.source_scene is not null then 'CLASSIFIED'
      when v_root.source_scene_call_started_at > now() - interval '2 minutes' then 'IN_PROGRESS'
      when v_root.source_scene_call_started_at is not null then 'AMBIGUOUS'
      when v_root.source_scene_claim_token is not null then 'IN_PROGRESS'
      else 'UNCLASSIFIED' end);
end;
$$;

create function private.claim_photo_scene(p_photo_version_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_photo signage.photo_versions%rowtype; v_root signage.photo_versions%rowtype;
  v_model private.ai_model_registry%rowtype; v_token uuid; v_reserved bigint;
  v_budget bigint;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  select * into v_photo from signage.photo_versions where id = p_photo_version_id;
  if not found then raise exception using errcode = '23503', message = 'PHOTO_NOT_FOUND'; end if;
  select * into v_root from signage.photo_versions
    where id = coalesce(v_photo.source_survey_photo_version_id,v_photo.id)
      and organization_id = v_photo.organization_id and project_id = v_photo.project_id
      and source_survey_photo_version_id is null for update;
  if not found then raise exception using errcode = '23503', message = 'PHOTO_ROOT_NOT_FOUND'; end if;
  if v_root.source_scene is not null then
    return jsonb_build_object('state','CLASSIFIED','scene',v_root.source_scene);
  end if;
  -- A request may have reached the provider. Never auto-retry this photo after
  -- call start, including timeout and worker crash: billing is ambiguous.
  if v_root.source_scene_call_started_at is not null then
    return jsonb_build_object('state',case
      when v_root.source_scene_call_started_at > now() - interval '2 minutes'
        then 'IN_PROGRESS' else 'AMBIGUOUS' end,'scene',null);
  end if;
  if v_root.source_scene_claim_token is not null
    and v_root.source_scene_reserved_at > now() - interval '2 minutes' then
    return jsonb_build_object('state','IN_PROGRESS','scene',null);
  end if;
  -- An expired reservation with no provider call is safe to reclaim.
  if v_root.source_scene_claim_token is not null then
    update signage.photo_versions set source_scene_claim_token = null,
      source_scene_reserved_at = null, source_scene_claim_model_id = null,
      source_scene_error_code = 'PHOTO_SCENE_RESERVATION_EXPIRED'
      where id = v_root.id;
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.photo.scene_classify' and provider = 'GOOGLE'
      and purpose = 'PHOTO_SCENE_CLASSIFICATION'
      and status in ('APPROVED','PENDING_EVALUATION')
      and (status = 'PENDING_EVALUATION' or evaluated_at is not null)
    for update;
  if not found then raise exception using errcode = '55000', message = 'PHOTO_SCENE_MODEL_NOT_APPROVED'; end if;
  v_budget := (v_model.request_limits->>'evaluation_max_cost_micros_24h')::bigint;
  if v_model.unit_cost_micros is null or v_model.unit_cost_micros < 1
    or v_model.unit_cost_micros > 900000
    or v_budget is null or v_budget < v_model.unit_cost_micros or v_budget > 9000000
    or (v_model.request_limits->>'max_cost_micros')::bigint < v_model.unit_cost_micros then
    raise exception using errcode = '55000', message = 'PHOTO_SCENE_BUDGET_CONFIG_INVALID';
  end if;
  -- Locking the registry row serializes reservations across all photos and
  -- organizations. A reservation consumes one conservative cost ceiling.
  select count(*) into v_reserved from signage.photo_versions
    where source_scene_reserved_at >= now() - interval '24 hours'
      or source_scene_call_started_at >= now() - interval '24 hours';
  if (v_reserved + 1) * v_model.unit_cost_micros > v_budget then
    raise exception using errcode = '54000', message = 'PHOTO_SCENE_BUDGET_EXHAUSTED';
  end if;
  v_token := gen_random_uuid();
  update signage.photo_versions set source_scene_claim_token = v_token,
    source_scene_reserved_at = now(), source_scene_claim_model_id = v_model.model_id,
    source_scene_error_code = null where id = v_root.id;
  return jsonb_build_object('state','CLAIMED','photoVersionId',v_root.id::text,
    'path',v_root.storage_object_name,'hash',v_root.content_hash,
    'mimeType',v_root.mime_type,'claimToken',v_token::text,
    'profile',jsonb_build_object('routeKey',v_model.route_key,
      'provider',v_model.provider,'modelId',v_model.model_id,
      'status',v_model.status,'evaluatedAt',v_model.evaluated_at,
      'endpoint',v_model.request_limits->>'endpoint',
      'timeoutMs',(v_model.request_limits->>'timeout_ms')::integer,
      'maxInputBytes',(v_model.request_limits->>'max_input_bytes')::integer,
      'maxOutputBytes',(v_model.request_limits->>'max_output_bytes')::integer));
end;
$$;

create function private.begin_photo_scene_call(p_photo_version_id bigint,p_claim_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  update signage.photo_versions set source_scene_call_started_at = now()
    where id = p_photo_version_id and source_survey_photo_version_id is null
      and source_scene is null and source_scene_claim_token = p_claim_token
      and source_scene_call_started_at is null
      and source_scene_reserved_at > now() - interval '2 minutes';
  if not found then raise exception using errcode = '55000', message = 'PHOTO_SCENE_CLAIM_STALE'; end if;
end;
$$;

create function private.record_photo_scene(
  p_photo_version_id bigint,p_hash text,p_claim_token uuid,p_scene text,
  p_confidence numeric,p_model_id text
) returns text language plpgsql security definer set search_path = '' as $$
declare v_photo signage.photo_versions%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  if p_scene not in ('DAY','NIGHT') or p_confidence is null
    or p_confidence < 0.7 or p_confidence > 1 or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'PHOTO_SCENE_INVALID';
  end if;
  select * into v_photo from signage.photo_versions where id = p_photo_version_id for update;
  if not found or v_photo.source_survey_photo_version_id is not null
    or v_photo.content_hash <> p_hash or v_photo.source_scene is not null
    or v_photo.source_scene_claim_token is distinct from p_claim_token
    or v_photo.source_scene_call_started_at is null
    or v_photo.source_scene_claim_model_id is distinct from p_model_id then
    raise exception using errcode = '55000', message = 'PHOTO_SCENE_CLAIM_STALE';
  end if;
  update signage.photo_versions set source_scene = p_scene,
    source_scene_confidence = p_confidence, source_scene_model_id = p_model_id,
    source_scene_classified_at = now(), source_scene_claim_token = null,
    source_scene_reserved_at = null, source_scene_claim_model_id = null,
    source_scene_error_code = null where id = p_photo_version_id;
  return p_scene;
end;
$$;

create function private.fail_photo_scene(
  p_photo_version_id bigint,p_claim_token uuid,p_error_code text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  if p_error_code !~ '^PHOTO_SCENE_[A-Z0-9_]{1,70}$' then
    raise exception using errcode = '22023', message = 'PHOTO_SCENE_ERROR_INVALID';
  end if;
  update signage.photo_versions set source_scene_claim_token = null,
    source_scene_reserved_at = null, source_scene_claim_model_id = null,
    source_scene_error_code = p_error_code
    where id = p_photo_version_id and source_scene_claim_token = p_claim_token
      and source_scene is null;
  if not found then raise exception using errcode = '55000', message = 'PHOTO_SCENE_CLAIM_STALE'; end if;
  -- source_scene_call_started_at remains set after a submitted/ambiguous call,
  -- so a later claim cannot issue a second paid request automatically.
end;
$$;

revoke all on function private.photo_scene_context(bigint) from public,anon,authenticated,service_role;
revoke all on function private.claim_photo_scene(bigint) from public,anon,authenticated,service_role;
revoke all on function private.begin_photo_scene_call(bigint,uuid) from public,anon,authenticated,service_role;
revoke all on function private.record_photo_scene(bigint,text,uuid,text,numeric,text) from public,anon,authenticated,service_role;
revoke all on function private.fail_photo_scene(bigint,uuid,text) from public,anon,authenticated,service_role;

create function api.photo_scene_context(p_photo_version_id bigint)
returns jsonb language sql security definer set search_path = '' as $$
  select private.photo_scene_context(p_photo_version_id)
$$;
create function api.claim_photo_scene(p_photo_version_id bigint)
returns jsonb language sql security definer set search_path = '' as $$
  select private.claim_photo_scene(p_photo_version_id)
$$;
create function api.begin_photo_scene_call(p_photo_version_id bigint,p_claim_token uuid)
returns void language sql security definer set search_path = '' as $$
  select private.begin_photo_scene_call(p_photo_version_id,p_claim_token)
$$;
create function api.record_photo_scene(
  p_photo_version_id bigint,p_hash text,p_claim_token uuid,p_scene text,
  p_confidence numeric,p_model_id text
) returns text language sql security definer set search_path = '' as $$
  select private.record_photo_scene(p_photo_version_id,p_hash,p_claim_token,p_scene,p_confidence,p_model_id)
$$;
create function api.fail_photo_scene(p_photo_version_id bigint,p_claim_token uuid,p_error_code text)
returns void language sql security definer set search_path = '' as $$
  select private.fail_photo_scene(p_photo_version_id,p_claim_token,p_error_code)
$$;
revoke all on function api.photo_scene_context(bigint) from public,anon,authenticated;
revoke all on function api.claim_photo_scene(bigint) from public,anon,authenticated;
revoke all on function api.begin_photo_scene_call(bigint,uuid) from public,anon,authenticated;
revoke all on function api.record_photo_scene(bigint,text,uuid,text,numeric,text) from public,anon,authenticated;
revoke all on function api.fail_photo_scene(bigint,uuid,text) from public,anon,authenticated;
grant execute on function api.photo_scene_context(bigint) to service_role;
grant execute on function api.claim_photo_scene(bigint) to service_role;
grant execute on function api.begin_photo_scene_call(bigint,uuid) to service_role;
grant execute on function api.record_photo_scene(bigint,text,uuid,text,numeric,text) to service_role;
grant execute on function api.fail_photo_scene(bigint,uuid,text) to service_role;

-- END reviewed migration 20261109150000_photo_scene_classification.sql

-- BEGIN reviewed migration 20261110074303_accept_reviewed_mockup_generation.sql
-- A human may publish a reviewed candidate only while its source, artwork,
-- photo and current pointer still match the version they inspected.

create function private.accept_reviewed_mockup_generation(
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
  if v_current_job_id is distinct from p_expected_current_job_id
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

revoke all on function private.accept_reviewed_mockup_generation(
  bigint,bigint,bigint,bigint,bigint,text,text
) from public, anon, authenticated, service_role;
grant execute on function private.accept_reviewed_mockup_generation(
  bigint,bigint,bigint,bigint,bigint,text,text
) to authenticated;

create function api.accept_reviewed_mockup_generation(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_job_id bigint,
  p_expected_current_job_id bigint,
  p_idempotency_key text,
  p_trace_id text
) returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.accept_reviewed_mockup_generation(
    p_project_id, p_sign_id, p_photo_version_id, p_job_id,
    p_expected_current_job_id, p_idempotency_key, p_trace_id
  )
$$;

revoke all on function api.accept_reviewed_mockup_generation(
  bigint,bigint,bigint,bigint,bigint,text,text
) from public, anon, service_role;
grant execute on function api.accept_reviewed_mockup_generation(
  bigint,bigint,bigint,bigint,bigint,text,text
) to authenticated;

-- END reviewed migration 20261110074303_accept_reviewed_mockup_generation.sql

commit;
