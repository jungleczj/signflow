-- source: supabase/schemas/105_mockup_keep_current_artwork_append.sql
-- Append generation inputs while keeping the current saved Mockup visible.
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
  v_asset_payload jsonb := p_payload - array[
    'uploadMode', 'expectedCurrentGenerationId', 'replaceArtworkVersionId'
  ];
  v_expected_job_id bigint;
  v_current_job_id bigint;
  v_archived_job_id bigint;
  v_replace_artwork_id bigint;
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
    or v_mode not in ('REPLACE','APPEND','REPLACE_ASSIGNMENT','KEEP_CURRENT_APPEND')
    or not (p_payload ? 'expectedCurrentGenerationId')
    or (jsonb_typeof(p_payload->'expectedCurrentGenerationId') <> 'null'
      and (jsonb_typeof(p_payload->'expectedCurrentGenerationId') <> 'string'
        or coalesce(p_payload->>'expectedCurrentGenerationId','') !~ '^[1-9][0-9]{0,18}$'))
    or (v_mode = 'REPLACE_ASSIGNMENT' and
      (jsonb_typeof(p_payload->'replaceArtworkVersionId') is distinct from 'string'
        or coalesce(p_payload->>'replaceArtworkVersionId','') !~ '^[1-9][0-9]{0,18}$'))
    or (v_mode <> 'REPLACE_ASSIGNMENT' and p_payload ? 'replaceArtworkVersionId')
    or coalesce(p_command_hash, '') !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key, '')) not between 1 and 200
    or btrim(coalesce(p_trace_id, '')) = ''
  then
    raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID';
  end if;

  v_expected_job_id := (p_payload->>'expectedCurrentGenerationId')::bigint;
  v_replace_artwork_id := (p_payload->>'replaceArtworkVersionId')::bigint;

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

  -- Prevent cross-photo reuse of the same command key from racing the receipt.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_organization_id::text || ':UPLOAD_ARTWORK_TO_PHOTO:' || p_idempotency_key, 0));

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

  -- Confirmation binds to the render the user actually saw. An empty slot is
  -- also an explicit expectation, so a concurrent completion is never hidden.
  select current_pointer.job_id into v_archived_job_id
  from signage.mockup_generation_current as current_pointer
  where current_pointer.organization_id = v_organization_id
    and current_pointer.project_id = p_project_id
    and current_pointer.sign_id = p_sign_id
    and current_pointer.photo_version_id = p_photo_version_id
  for update;
  -- A stored pointer whose Cleanup source changed is not displayed as active
  -- by read_mockup_generation. Compare the same visible generation here, but
  -- still archive that stale pointer on a successful upload.
  select job.id into v_current_job_id
  from signage.mockup_generation_jobs as job
  where job.organization_id = v_organization_id
    and job.project_id = p_project_id and job.sign_id = p_sign_id
    and job.photo_version_id = p_photo_version_id and job.id = v_archived_job_id
    and job.status = 'SUCCEEDED'
    and private.mockup_generation_source_is_current(
      v_organization_id,p_project_id,p_sign_id,p_photo_version_id,job.cleanup_version_id
    );
  if v_current_job_id is distinct from v_expected_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  perform 1 from signage.mockup_generation_jobs as active_job
  where active_job.organization_id = v_organization_id
    and active_job.project_id = p_project_id
    and active_job.sign_id = p_sign_id
    and active_job.photo_version_id = p_photo_version_id
    and active_job.status in ('QUEUED', 'RUNNING');
  if found then
    raise exception using errcode = '55000', message = 'MOCKUP_JOB_ALREADY_RUNNING';
  end if;
  if v_mode = 'REPLACE_ASSIGNMENT' then
    perform 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = v_organization_id
      and assignment.project_id = p_project_id
      and assignment.sign_id = p_sign_id
      and assignment.photo_version_id = p_photo_version_id
      and assignment.artwork_version_id = v_replace_artwork_id
      and assignment.superseded_at is null;
    if not found then
      raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
    end if;
  end if;

  select result.artifact_id, result.replayed
  into v_artwork_id, v_command_replayed
  from private.authenticated_apply_mockup_command(
    p_project_id, p_sign_id, 'UPLOAD_ARTWORK', v_asset_payload,
    p_idempotency_key, p_command_hash, p_trace_id
  ) as result;

  -- A sign-wide legacy version is available to every photo while it has no
  -- assignments. Reusing it for the first scoped assignment could invalidate
  -- another photo's current or running generation. Fresh derived versions and
  -- versions that already have photo scope can be appended safely.
  if v_mode = 'KEEP_CURRENT_APPEND' and v_command_replayed and not exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = v_organization_id
      and assignment.project_id = p_project_id
      and assignment.sign_id = p_sign_id
      and assignment.artwork_version_id = v_artwork_id
  ) then
    raise exception using errcode = '40001', message = 'MOCKUP_LEGACY_ARTWORK_SCOPE_CONFLICT';
  end if;

  if v_mode in ('REPLACE', 'REPLACE_ASSIGNMENT') then
    update signage.photo_artwork_assignments as assignment
    set superseded_at = now()
    where assignment.organization_id = v_organization_id
      and assignment.project_id = p_project_id
      and assignment.sign_id = p_sign_id
      and assignment.photo_version_id = p_photo_version_id
      and assignment.artwork_version_id <> v_artwork_id
      and assignment.superseded_at is null
      and (v_mode = 'REPLACE'
        or (v_mode = 'REPLACE_ASSIGNMENT' and assignment.artwork_version_id = v_replace_artwork_id));
  end if;
  insert into signage.photo_artwork_assignments (
    organization_id, project_id, sign_id, photo_version_id,
    artwork_version_id, actor_user_id, idempotency_key, command_hash
  ) values (
    v_organization_id, p_project_id, p_sign_id, p_photo_version_id,
    v_artwork_id, v_actor, p_idempotency_key, p_command_hash
  ) on conflict on constraint photo_artwork_assignments_pk
    do update set superseded_at = null;

  -- A generation input append keeps the old image current until promotion.
  -- Other modes keep their existing archive behavior and immutable history.
  if v_archived_job_id is not null and v_mode <> 'KEEP_CURRENT_APPEND' then
    delete from signage.mockup_generation_current as current_pointer
    where current_pointer.organization_id = v_organization_id
      and current_pointer.project_id = p_project_id
      and current_pointer.sign_id = p_sign_id
      and current_pointer.photo_version_id = p_photo_version_id
      and current_pointer.job_id = v_archived_job_id;
    insert into private.project_audit_events (
      organization_id, project_id, actor_user_id, action,
      before_state, after_state, trace_id
    ) values (
      v_organization_id, p_project_id, v_actor, 'ARTWORK_REPLACED_MOCKUP_ARCHIVED',
      jsonb_build_object('jobId', v_archived_job_id::text,
        'photoVersionId', p_photo_version_id::text),
      jsonb_build_object('artworkVersionId', v_artwork_id::text), p_trace_id
    );
  end if;

  v_result := jsonb_build_object(
    'signId', p_sign_id::text,
    'photoVersionId', p_photo_version_id::text,
    'artworkVersionId', v_artwork_id::text,
    'mode', v_mode,
    'expectedCurrentGenerationId', v_expected_job_id::text,
    'replaceArtworkVersionId', v_replace_artwork_id::text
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
