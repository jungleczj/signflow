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
