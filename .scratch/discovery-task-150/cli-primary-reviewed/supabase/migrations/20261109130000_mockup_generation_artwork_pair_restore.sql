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
