-- Task 117 reviewed SQL bundle. Apply only after the matching dry-run has succeeded.
-- Target: the existing sole production project cqgahycxekkmjgowwldo.
-- Run only after confirming the target project ref in SQL Editor.
BEGIN;
SET LOCAL statement_timeout = '60s';
SET LOCAL lock_timeout = '5s';
-- SOURCE supabase/migrations/20261114111920_mockup_keep_current_artwork_append.sql sha256 a821cc5b42f25e95e7bfcf5ff32b26ed94b4b36d281827e99213fa20ec964013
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

-- SOURCE supabase/migrations/20261115024554_mockup_card_generation.sql sha256 e83394277fe11997447d7880a9dec5809ce7ce4f63d584899a7ba8ba6b54650c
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

-- SOURCE supabase/migrations/20261115123650_mockup_image_quota_fallback.sql sha256 4bec84f65f904e41096a3195a4a978d6e8954ca6214053d001191f5dfae14120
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

-- SOURCE supabase/migrations/20261124100000_mockup_ai_visual_review.sql sha256 e39b4a9c8491570444c17c87fb3e75ede3c6f8b60344d4db355031634a97be3f
-- Internal mockup QA. The route cannot publish until a frozen visual evaluation
-- has been recorded and the registry entry is explicitly approved. This does
-- not waive the human ACCEPT/REVISE gate before customer-visible publication.
insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, evaluated_at,
  unit_cost_micros, request_limits, prompt_template, output_schema
) values (
  'image.mockup.visual_review', 'GOOGLE', 'gemini-3.8-flash',
  'SIGN_MOCKUP_VISUAL_REVIEW', 'PENDING_EVALUATION', null, 900000,
  jsonb_build_object(
    'endpoint', 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    'timeout_ms', 30000, 'max_input_bytes', 8388608,
    'max_output_bytes', 8192, 'max_output_tokens', 2048,
    'max_cost_micros', 900000
  ),
  'Compare the labeled frozen CLEAN_PLATE, ARTWORK, DAY_CANDIDATE and optional NIGHT_CANDIDATE. Inspect only visible evidence. Check artwork identity and logo geometry, removal of the previous sign, switched-off source lights in DAY, presence and correct lighting of the new sign in NIGHT, unchanged building/doors/windows/measurement references, and the requested Return sidewall appearance. For a missing NIGHT_CANDIDATE, mark nightSignPresent PASS as not applicable. Any uncertainty or failure must not pass; PASS requires confidence at least 0.95. Return only the schema JSON; never infer hidden geometry or waive deterministic checks.',
  jsonb_build_object(
    'type', 'OBJECT',
    'properties', jsonb_build_object(
      'verdict', jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','REJECT','UNCERTAIN')),
      'confidence', jsonb_build_object('type','NUMBER'),
      'checks', jsonb_build_object('type','OBJECT','properties',jsonb_build_object(
        'artworkIdentity',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'oldSignRemoved',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'dayLightsOff',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'nightSignPresent',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'sceneConsistency',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'returnAppearance',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN'))
      ),'required',jsonb_build_array('artworkIdentity','oldSignRemoved','dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'))
    ),
    'required', jsonb_build_array('verdict','confidence','checks')
  )
)
on conflict (route_key) do nothing;

create table signage.mockup_ai_visual_reviews (
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  input_hash text not null,
  output_hash text not null,
  day_hash text not null,
  night_hash text,
  route_key text not null,
  model_id text not null,
  verdict text not null,
  confidence numeric(5,4) not null,
  checks jsonb not null,
  usage jsonb not null,
  estimated_cost_micros bigint not null,
  elapsed_ms integer not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  primary key (organization_id,job_id),
  constraint mockup_ai_review_job_fk foreign key
    (organization_id,project_id,sign_id,photo_version_id,job_id)
    references signage.mockup_generation_jobs
      (organization_id,project_id,sign_id,photo_version_id,id) on delete restrict,
  constraint mockup_ai_review_actor_fk foreign key (organization_id,actor_user_id)
    references app.organization_members(organization_id,user_id) on delete restrict,
  constraint mockup_ai_review_route_fk foreign key (route_key)
    references private.ai_model_registry(route_key) on delete restrict,
  constraint mockup_ai_review_hashes_check check (
    input_hash ~ '^[0-9a-f]{64}$' and output_hash ~ '^[0-9a-f]{64}$'
    and day_hash ~ '^[0-9a-f]{64}$'
    and (night_hash is null or night_hash ~ '^[0-9a-f]{64}$')),
  constraint mockup_ai_review_verdict_check check (
    verdict in ('PASS','REJECT','UNCERTAIN') and confidence between 0 and 1
    and (verdict <> 'PASS' or confidence >= 0.95)),
  constraint mockup_ai_review_values_check check (
    estimated_cost_micros between 0 and 900000
    and elapsed_ms between 0 and 60000
    and jsonb_typeof(checks) = 'object' and jsonb_typeof(usage) = 'object'
    and char_length(idempotency_key) between 1 and 200
    and char_length(trace_id) between 1 and 200)
);
alter table signage.mockup_ai_visual_reviews enable row level security;
alter table signage.mockup_ai_visual_reviews force row level security;
create policy mockup_ai_visual_reviews_select on signage.mockup_ai_visual_reviews
  for select to authenticated using ((select private.has_active_membership(organization_id)));
revoke all on signage.mockup_ai_visual_reviews from public, anon, authenticated;

create function private.mockup_ai_review_profile(p_job_id bigint, p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_model private.ai_model_registry%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs
    where id = p_job_id and status = 'RUNNING' and lease_token = p_lease_token;
  if not found then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.status <> 'APPROVED' or v_model.evaluated_at is null
    or v_model.evaluated_at > now() or v_model.unit_cost_micros is null
    or v_model.unit_cost_micros > 900000
    or v_model.model_id !~ '^[a-zA-Z0-9._-]+$'
    or v_model.request_limits->>'endpoint' <>
      'https://generativelanguage.googleapis.com/v1beta/models/' || v_model.model_id || ':generateContent'
    or coalesce(v_model.request_limits->>'timeout_ms','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_input_bytes','') !~ '^[1-9][0-9]{0,8}$'
    or coalesce(v_model.request_limits->>'max_output_bytes','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_output_tokens','') !~ '^[1-9][0-9]{0,5}$'
    or jsonb_typeof(v_model.output_schema) <> 'object'
    or coalesce(char_length(v_model.prompt_template),0) < 20 then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  return jsonb_build_object(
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
end;
$$;
revoke all on function private.mockup_ai_review_profile(bigint,uuid)
  from public, anon, authenticated;
grant execute on function private.mockup_ai_review_profile(bigint,uuid) to service_role;
create function api.mockup_ai_review_profile(p_job_id bigint, p_lease_token uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.mockup_ai_review_profile(p_job_id,p_lease_token)
$$;
revoke all on function api.mockup_ai_review_profile(bigint,uuid)
  from public, anon, authenticated;
grant execute on function api.mockup_ai_review_profile(bigint,uuid) to service_role;

create function private.complete_mockup_ai_review(
  p_job_id bigint, p_lease_token uuid, p_day jsonb, p_night jsonb,
  p_review jsonb, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_existing signage.mockup_ai_visual_reviews%rowtype;
  v_model private.ai_model_registry%rowtype;
  v_current_job_id bigint;
  v_verdict text;
  v_status text;
  v_check text;
  v_check_name text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  if p_job_id is null or p_job_id < 1 or p_lease_token is null
    or jsonb_typeof(p_review) <> 'object'
    or p_review - array['verdict','confidence','checks','inputHash','outputHash','modelId',
      'routeKey','usage','estimatedCostMicros','elapsedMs'] <> '{}'::jsonb
    or coalesce(p_review->>'inputHash','') !~ '^[0-9a-f]{64}$'
    or coalesce(p_review->>'outputHash','') !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_review->'checks') <> 'object'
    or jsonb_typeof(p_review->'usage') <> 'object'
    or coalesce(p_review->>'estimatedCostMicros','') !~ '^(0|[1-9][0-9]{0,8})$'
    or coalesce(p_review->>'elapsedMs','') !~ '^(0|[1-9][0-9]{0,5})$'
    or jsonb_typeof(p_review->'confidence') <> 'number'
    or coalesce(p_review->>'confidence','') !~ '^(0(\.[0-9]+)?|1(\.0+)?)$'
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
  end if;
  v_verdict := p_review->>'verdict';
  if v_verdict not in ('PASS','REJECT','UNCERTAIN') or v_verdict is null
    or (v_verdict = 'PASS' and (p_review->>'confidence')::numeric < 0.95)
    or (p_review->'checks') - array['artworkIdentity','oldSignRemoved',
      'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'] <> '{}'::jsonb
    or (select count(*) from jsonb_object_keys(p_review->'checks')) <> 6 then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
  end if;
  foreach v_check_name in array array['artworkIdentity','oldSignRemoved',
    'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'] loop
    v_check := p_review#>>array['checks',v_check_name];
    if v_check not in ('PASS','FAIL','UNCERTAIN') or v_check is null
      or (v_verdict = 'PASS' and v_check <> 'PASS') then
      raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
    end if;
  end loop;

  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  select * into v_existing from signage.mockup_ai_visual_reviews
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if found then
    if v_job.lease_token <> p_lease_token
      or v_existing.input_hash <> p_review->>'inputHash'
      or v_existing.output_hash <> p_review->>'outputHash'
      or v_existing.day_hash <> p_day->>'hash'
      or v_existing.night_hash is distinct from p_night->>'hash'
      or v_existing.trace_id <> p_trace_id then
      raise exception using errcode = '23505', message = 'MOCKUP_REVIEW_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,'replayed',true);
  end if;
  if v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.status <> 'APPROVED'
    or v_model.evaluated_at is null or v_model.evaluated_at > now()
    or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.model_id <> p_review->>'modelId'
    or v_model.route_key <> p_review->>'routeKey'
    or v_model.unit_cost_micros is null
    or (p_review->>'estimatedCostMicros')::bigint > v_model.unit_cost_micros then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  if jsonb_typeof(p_day) <> 'object'
    or coalesce(p_day->>'hash','') !~ '^[0-9a-f]{64}$'
    or p_day->>'path' <> v_job.organization_id::text || '/project-assets/' || p_day->>'hash'
    or p_day->>'mimeType' <> 'image/png'
    or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
    or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
    or (v_job.night_prompt is null) <> (p_night is null)
    or (p_night is not null and (
      jsonb_typeof(p_night) <> 'object'
      or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
      or p_night->>'path' <> v_job.organization_id::text || '/project-assets/' || p_night->>'hash'
      or p_night->>'mimeType' <> 'image/png'
      or coalesce(p_night->>'widthPixels','') !~ '^[1-9][0-9]*$'
      or coalesce(p_night->>'heightPixels','') !~ '^[1-9][0-9]*$')) then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_RESULT_INVALID';
  end if;

  if v_verdict = 'PASS' then
    if coalesce(v_job.manifest ? 'cardUpdate', false)
      or coalesce(v_job.manifest->'spec' ? 'composition', false) then
      raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_COMPOSITION_UNSUPPORTED';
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
        and newer.project_id = v_job.project_id
        and newer.sign_id = v_job.sign_id
        and newer.photo_version_id = v_job.photo_version_id
        and newer.id > p_job_id;
    if found then
      raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_STALE';
    end if;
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
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_day);
      if p_night is not null then
        perform private.require_mockup_card_result_layers(
          v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_night);
      end if;
    end if;
  end if;

  insert into signage.mockup_ai_visual_reviews (
    organization_id,project_id,sign_id,photo_version_id,job_id,actor_user_id,
    idempotency_key,input_hash,output_hash,day_hash,night_hash,route_key,
    model_id,verdict,confidence,checks,usage,estimated_cost_micros,elapsed_ms,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
    p_job_id,v_job.actor_user_id,'AI_REVIEW:' || p_job_id::text,
    p_review->>'inputHash',p_review->>'outputHash',p_day->>'hash',
    p_night->>'hash',v_model.route_key,v_model.model_id,v_verdict,
    (p_review->>'confidence')::numeric,
    p_review->'checks',p_review->'usage',
    (p_review->>'estimatedCostMicros')::bigint,
    (p_review->>'elapsedMs')::integer,p_trace_id
  );
  v_status := case when v_verdict = 'PASS' then 'SUCCEEDED' else 'MANUAL_REVIEW' end;
  perform private.complete_mockup_generation(
    p_job_id,p_lease_token,v_status,p_day,p_night,
    case when v_verdict = 'REJECT' then 'MOCKUP_AI_REVIEW_REJECTED'
      when v_verdict = 'UNCERTAIN' then 'MOCKUP_AI_REVIEW_UNCERTAIN'
      else null end,p_trace_id
  );
  insert into private.project_audit_events (
    organization_id,project_id,actor_user_id,action,
    before_state,after_state,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.actor_user_id,
    case when v_status = 'SUCCEEDED' then 'MOCKUP_AI_VISUAL_REVIEW_PUBLISHED'
      else 'MOCKUP_AI_VISUAL_REVIEW_HELD' end,
    jsonb_build_object('jobId',v_current_job_id::text),
    jsonb_build_object('jobId',p_job_id::text,'verdict',v_verdict,
      'inputHash',p_review->>'inputHash','outputHash',p_review->>'outputHash'),
    p_trace_id
  );
  return jsonb_build_object('jobId',p_job_id::text,'status',v_status,'replayed',false);
end;
$$;
revoke all on function private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  to service_role;
create function api.complete_mockup_ai_review(
  p_job_id bigint, p_lease_token uuid, p_day jsonb, p_night jsonb,
  p_review jsonb, p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.complete_mockup_ai_review(
    p_job_id,p_lease_token,p_day,p_night,p_review,p_trace_id)
$$;
revoke all on function api.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function api.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  to service_role;

-- A previously finished candidate needs a separate one-time review lease.
-- Once an external call starts, an uncertain response is never retried by a
-- page reload. The existing generated DAY/NIGHT objects are reused as-is.
create table signage.mockup_ai_review_claims (
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  claim_token uuid not null,
  state text not null,
  reserved_at timestamptz not null default now(),
  call_started_at timestamptz,
  completed_at timestamptz,
  primary key (organization_id,job_id),
  constraint mockup_ai_claim_job_fk foreign key
    (organization_id,project_id,sign_id,photo_version_id,job_id)
    references signage.mockup_generation_jobs
      (organization_id,project_id,sign_id,photo_version_id,id) on delete restrict,
  constraint mockup_ai_claim_actor_fk foreign key (organization_id,actor_user_id)
    references app.organization_members(organization_id,user_id) on delete restrict,
  constraint mockup_ai_claim_state_check check (state in ('RESERVED','CALL_STARTED','COMPLETE')),
  constraint mockup_ai_claim_times_check check (
    (state = 'RESERVED' and call_started_at is null and completed_at is null)
    or (state = 'CALL_STARTED' and call_started_at is not null and completed_at is null)
    or (state = 'COMPLETE' and call_started_at is not null and completed_at is not null)),
  constraint mockup_ai_claim_key_check check (char_length(idempotency_key) between 1 and 200)
);
alter table signage.mockup_ai_review_claims enable row level security;
alter table signage.mockup_ai_review_claims force row level security;
revoke all on signage.mockup_ai_review_claims from public, anon, authenticated;

create function private.claim_existing_mockup_ai_review(p_job_id bigint)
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
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED')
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
revoke all on function private.claim_existing_mockup_ai_review(bigint)
  from public, anon, authenticated;
grant execute on function private.claim_existing_mockup_ai_review(bigint) to service_role;
create function api.claim_existing_mockup_ai_review(p_job_id bigint)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_existing_mockup_ai_review(p_job_id)
$$;
revoke all on function api.claim_existing_mockup_ai_review(bigint)
  from public, anon, authenticated;
grant execute on function api.claim_existing_mockup_ai_review(bigint) to service_role;

create function private.begin_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare v_claim signage.mockup_ai_review_claims%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_claim from signage.mockup_ai_review_claims
    where job_id = p_job_id for update;
  if not found or v_claim.claim_token <> p_claim_token
    or v_claim.state <> 'RESERVED' or v_claim.call_started_at is not null
    or v_claim.reserved_at < now() - interval '2 minutes' then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_CLAIM_STALE';
  end if;
  update signage.mockup_ai_review_claims
    set state = 'CALL_STARTED', call_started_at = now()
    where organization_id = v_claim.organization_id and job_id = p_job_id;
end;
$$;
revoke all on function private.begin_existing_mockup_ai_review(bigint,uuid)
  from public, anon, authenticated;
grant execute on function private.begin_existing_mockup_ai_review(bigint,uuid)
  to service_role;
create function api.begin_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid
) returns void language sql security invoker set search_path = '' as $$
  select private.begin_existing_mockup_ai_review(p_job_id,p_claim_token)
$$;
revoke all on function api.begin_existing_mockup_ai_review(bigint,uuid)
  from public, anon, authenticated;
grant execute on function api.begin_existing_mockup_ai_review(bigint,uuid)
  to service_role;

create function private.complete_existing_mockup_ai_review(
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
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED')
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
revoke all on function private.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function private.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  to service_role;
create function api.complete_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid, p_review jsonb, p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.complete_existing_mockup_ai_review(
    p_job_id,p_claim_token,p_review,p_trace_id)
$$;
revoke all on function api.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function api.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  to service_role;

-- SOURCE supabase/migrations/20261126110000_mockup_terminal_broadcast.sql sha256 7739d2b5d55e9fe84810659ad0da1a810263025a30242581cb7337498d6aa90f
-- source: supabase/schemas/115_mockup_terminal_broadcast.sql
-- A private Realtime channel is a wake-up hint. The authorized job readback
-- remains the source of truth after a terminal transaction commits.
create function private.can_subscribe_mockup_job_topic(p_topic text)
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id_text text;
begin
  if (select auth.uid()) is null
    or p_topic !~ '^mockup-job:[1-9][0-9]{0,18}$'
  then return false; end if;

  v_id_text := pg_catalog.substr(p_topic, 12);
  if v_id_text::numeric > 9223372036854775807
  then return false; end if;

  return exists (
    select 1
    from signage.mockup_generation_jobs as job
    where job.id = v_id_text::bigint
      and private.has_active_membership(job.organization_id)
  );
end;
$$;
revoke all on function private.can_subscribe_mockup_job_topic(text) from public, anon;
grant execute on function private.can_subscribe_mockup_job_topic(text) to authenticated;

-- Realtime authorizes private subscribers with this SELECT policy. No INSERT
-- policy is granted to clients: only the database trigger publishes events.
create policy mockup_job_terminal_broadcast_read
on realtime.messages for select to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and private.can_subscribe_mockup_job_topic((select realtime.topic()))
);

create function private.broadcast_mockup_job_terminal()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A Realtime outage must never reverse a successful canonical job update.
  begin
    perform realtime.send(
      payload => pg_catalog.jsonb_build_object('jobId', new.id::text, 'status', new.status),
      event => 'terminal',
      topic => 'mockup-job:' || new.id::text,
      private => true
    );
  exception when others then
    raise warning 'MOCKUP_TERMINAL_BROADCAST_UNAVAILABLE';
  end;
  return new;
end;
$$;
revoke all on function private.broadcast_mockup_job_terminal() from public, anon, authenticated;

create trigger mockup_job_terminal_broadcast
after update of status on signage.mockup_generation_jobs
for each row
when (
  old.status is distinct from new.status
  and new.status in ('SUCCEEDED', 'FAILED', 'MANUAL_REVIEW')
)
execute function private.broadcast_mockup_job_terminal();

-- SOURCE supabase/migrations/20261126120000_mockup_queued_recovery.sql sha256 b4c1b375fa374593e8317eec818e85e527f6670606d65035bd896b0657976e1d
-- source: supabase/schemas/116_mockup_queued_recovery.sql
-- Task 117: recover queued mockup jobs after a request callback is lost.
-- 106 start/read and 107 claim are copied verbatim except for the two
-- readiness-aware queue expiry predicates and claim readiness guard.
-- RUNNING is never selected for dispatch or replayed to a paid provider.
alter table signage.mockup_generation_jobs
  add column ready_at timestamptz;
create index mockup_generation_ready_dispatch_idx
  on signage.mockup_generation_jobs (ready_at, id)
  where status = 'QUEUED' and ready_at is not null;

create function api.mark_mockup_generation_ready(
  p_job_id bigint, p_organization_id bigint, p_actor_user_id uuid,
  p_idempotency_key text, p_command_hash text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  if p_job_id is null or p_organization_id is null or p_actor_user_id is null
    or p_idempotency_key is null or p_command_hash !~ '^[0-9a-f]{64}$'
  then raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID'; end if;
  update signage.mockup_generation_jobs as job
    set ready_at = coalesce(job.ready_at, now())
    where job.id = p_job_id and job.organization_id = p_organization_id
      and job.actor_user_id = p_actor_user_id
      and job.idempotency_key = p_idempotency_key
      and job.command_hash = p_command_hash
      and job.status = 'QUEUED'
      and exists (
        select 1 from app.organization_members as member
        join app.organizations as organization on organization.id = member.organization_id
        where member.organization_id = job.organization_id
          and member.user_id = p_actor_user_id
          and member.status = 'active' and organization.status = 'active'
      );
  return found;
end;
$$;
revoke all on function api.mark_mockup_generation_ready(bigint,bigint,uuid,text,text)
  from public, anon, authenticated;
grant execute on function api.mark_mockup_generation_ready(bigint,bigint,uuid,text,text)
  to service_role;

-- A scheduled recovery call expires unready uploads after two minutes, and
-- ready jobs after 30 minutes. Both are known to be unpaid QUEUED jobs.
-- The bounded sweep cannot consume a RUNNING job or repeat a paid submission.
create function api.list_ready_mockup_generation(p_limit integer default 1)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  if p_limit is null or p_limit not between 1 and 2
  then raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID'; end if;
  update signage.mockup_generation_jobs as job
    set status = 'FAILED', error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
    where job.id in (
      select stale.id from signage.mockup_generation_jobs as stale
      where stale.status = 'QUEUED'
        and ((stale.ready_at is null and stale.created_at < now() - interval '2 minutes')
          or (stale.ready_at is not null and stale.ready_at < now() - interval '30 minutes'))
      order by stale.created_at, stale.id
      limit 50 for update skip locked
    );
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pending.id::text, 'traceId', pending.trace_id
  ) order by pending.ready_at, pending.id), '[]'::jsonb)
    into v_result from (
      select job.id, job.trace_id, job.ready_at
      from signage.mockup_generation_jobs as job
      where job.status = 'QUEUED' and job.ready_at is not null
        and job.ready_at <= now() - interval '5 seconds'
        and job.ready_at >= now() - interval '30 minutes'
      order by job.ready_at, job.id
      limit p_limit
    ) as pending;
  return v_result;
end;
$$;
revoke all on function api.list_ready_mockup_generation(integer)
  from public, anon, authenticated;
grant execute on function api.list_ready_mockup_generation(integer)
  to service_role;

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
      and status = 'QUEUED' and ((ready_at is null and created_at < now() - interval '2 minutes') or (ready_at is not null and ready_at < now() - interval '30 minutes'));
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
  if v_job.status = 'QUEUED' and ((v_job.ready_at is null and v_job.created_at < now() - interval '2 minutes') or (v_job.ready_at is not null and v_job.ready_at < now() - interval '30 minutes')) then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.status <> 'QUEUED' then return null; end if;
  -- An upload must complete before either the request callback or a recovery runner claims the job.
  if v_job.ready_at is null then return null; end if;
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
    if v_job.status = 'QUEUED' and ((v_job.ready_at is null and v_job.created_at < now() - interval '2 minutes') or (v_job.ready_at is not null and v_job.ready_at < now() - interval '30 minutes')) then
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

COMMIT;
