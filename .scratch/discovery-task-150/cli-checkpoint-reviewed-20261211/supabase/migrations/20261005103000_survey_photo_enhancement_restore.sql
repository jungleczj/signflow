-- source: supabase/schemas/59_survey_photo_enhancement_restore.sql
-- OUR DESIGN: keep uploaded roots deduplicated, but never confuse derived
-- versions of different roots that happen to contain identical bytes.
alter table signage.photo_versions drop constraint photo_versions_content_unique;
create unique index photo_versions_original_content_unique on signage.photo_versions
  (organization_id, project_id, sign_id, content_hash)
  where source_survey_photo_version_id is null;
create unique index photo_versions_survey_source_content_unique on signage.photo_versions
  (organization_id, project_id, source_survey_photo_version_id, sign_id, content_hash)
  where source_survey_photo_version_id is not null;

create or replace function private.materialize_survey_photo_version(
  p_state signage.survey_photo_states, p_sign_id bigint,
  p_processing_id bigint, p_actor uuid, p_command_key text
) returns bigint language plpgsql security definer set search_path = '' as $$
declare v_original signage.photo_versions%rowtype;
  v_processing signage.photo_processing_versions%rowtype;
  v_existing signage.photo_versions%rowtype;
  v_hash text; v_path text; v_mime text; v_width integer; v_height integer;
  v_id bigint;
begin
  select photo.* into strict v_original from signage.photo_versions as photo
  where photo.organization_id = p_state.organization_id
    and photo.project_id = p_state.project_id
    and photo.id = p_state.original_photo_version_id
    and photo.source_survey_photo_version_id is null;
  if p_processing_id is not null then
    select processing.* into strict v_processing from signage.photo_processing_versions as processing
    where processing.organization_id = p_state.organization_id
      and processing.project_id = p_state.project_id
      and processing.original_photo_version_id = p_state.original_photo_version_id
      and processing.id = p_processing_id;
    v_hash := v_processing.content_hash; v_path := v_processing.storage_object_name;
    v_mime := v_processing.mime_type; v_width := v_processing.width_pixels;
    v_height := v_processing.height_pixels;
  else
    v_hash := v_original.content_hash; v_path := v_original.storage_object_name;
    v_mime := v_original.mime_type; v_width := v_original.width_pixels;
    v_height := v_original.height_pixels;
  end if;
  if p_sign_id = v_original.sign_id and p_processing_id is null then
    return v_original.id;
  end if;
  select photo.* into v_existing from signage.photo_versions as photo
  where photo.organization_id = p_state.organization_id
    and photo.project_id = p_state.project_id and photo.sign_id = p_sign_id
    and photo.source_survey_photo_version_id = v_original.id
    and photo.content_hash = v_hash;
  if found then return v_existing.id; end if;
  insert into signage.photo_versions (
    organization_id, project_id, sign_id, storage_object_name, content_hash,
    mime_type, width_pixels, height_pixels, captured_at, created_by_user_id,
    idempotency_key, command_hash, source_survey_photo_version_id
  ) values (
    p_state.organization_id, p_state.project_id, p_sign_id, v_path, v_hash,
    v_mime, v_width, v_height, v_original.captured_at, p_actor,
    'survey-photo-derived:' || p_state.original_photo_version_id::text || ':' || p_command_key,
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
      p_state.original_photo_version_id::text || ':' || p_sign_id::text || ':' || v_hash,
      'UTF8')), 'hex'), v_original.id
  ) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.materialize_survey_photo_version(signage.survey_photo_states,bigint,bigint,uuid,text)
  from public, anon, authenticated, service_role;

-- Called after the authorized Survey workspace read. This function still
-- performs its own project membership check and reveals only the current
-- ENHANCE output and its immediate source bytes, never an unrelated root.
create function api.read_survey_photo_enhancement_comparison(
  p_project_id bigint, p_photo_id bigint
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org bigint; v_before_hash text; v_after_hash text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id into v_org from app.projects as project
  where project.id = p_project_id and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  select coalesce(source.content_hash, root.content_hash), current.content_hash
    into v_before_hash, v_after_hash
  from signage.survey_photo_states as state
  join signage.photo_versions as root
    on root.organization_id = state.organization_id and root.project_id = state.project_id
    and root.id = state.original_photo_version_id and root.source_survey_photo_version_id is null
  join signage.signs as sign
    on sign.organization_id = state.organization_id and sign.project_id = state.project_id
    and sign.id = state.current_sign_id and sign.deleted_at is null
  join signage.photo_processing_versions as current
    on current.organization_id = state.organization_id and current.project_id = state.project_id
    and current.original_photo_version_id = state.original_photo_version_id
    and current.id = state.current_processing_version_id and current.kind = 'ENHANCE'
  left join signage.photo_processing_versions as source
    on source.organization_id = current.organization_id and source.project_id = current.project_id
    and source.original_photo_version_id = current.original_photo_version_id
    and source.id = current.source_processing_version_id
  where state.organization_id = v_org and state.project_id = p_project_id
    and state.original_photo_version_id = p_photo_id and state.removed_at is null;
  if not found then return null; end if;
  return jsonb_build_object('beforeContentHash',v_before_hash,'afterContentHash',v_after_hash);
end;
$$;

create function api.restore_survey_photo_enhancement(
  p_project_id bigint, p_photo_id bigint, p_expected_version bigint,
  p_idempotency_key text, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid(); v_state signage.survey_photo_states%rowtype;
  v_current signage.photo_processing_versions%rowtype;
  v_command jsonb; v_replay jsonb; v_result jsonb; v_before jsonb; v_photo_id bigint;
begin
  if p_expected_version is null or p_expected_version < 0 or p_photo_id is null or p_photo_id < 1
    or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = '' or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_RESTORE_COMMAND_INVALID';
  end if;
  v_org := private.survey_photo_write_organization(p_project_id);
  v_command := jsonb_build_object('projectId',p_project_id,'photoId',p_photo_id,
    'expectedVersion',p_expected_version);
  v_replay := private.survey_photo_replay(v_org,p_project_id,'SURVEY_PHOTO_ENHANCEMENT_RESTORE',p_idempotency_key,v_command);
  if v_replay is not null then return v_replay; end if;
  v_state := private.survey_photo_state_for_update(v_org,p_project_id,p_photo_id,v_actor);
  if v_state.state_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_state.removed_at is not null then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_REMOVED';
  end if;
  select processing.* into v_current from signage.photo_processing_versions as processing
  where processing.organization_id = v_org and processing.project_id = p_project_id
    and processing.original_photo_version_id = p_photo_id
    and processing.id = v_state.current_processing_version_id and processing.kind = 'ENHANCE';
  if not found then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_NOT_ENHANCED';
  end if;
  v_before := to_jsonb(v_state);
  v_photo_id := private.materialize_survey_photo_version(
    v_state,v_state.current_sign_id,v_current.source_processing_version_id,v_actor,p_idempotency_key);
  update signage.survey_photo_states as state set
    current_processing_version_id = v_current.source_processing_version_id,
    current_photo_version_id = v_photo_id,
    state_version = state.state_version + 1,
    updated_by_user_id = v_actor, updated_at = now()
  where state.organization_id = v_org and state.project_id = p_project_id
    and state.original_photo_version_id = p_photo_id returning state.* into v_state;
  v_result := jsonb_build_object('projectId',p_project_id::text,'photoId',p_photo_id::text,
    'currentPhotoVersionId',v_state.current_photo_version_id::text,
    'processingVersionId',v_state.current_processing_version_id::text,
    'signId',v_state.current_sign_id::text,'stateVersion',v_state.state_version,'replayed',false);
  perform private.survey_photo_record(v_org,p_project_id,'SURVEY_PHOTO_ENHANCEMENT_RESTORE',p_idempotency_key,
    v_command,v_result,v_before,p_trace_id);
  return v_result;
end;
$$;

revoke all on function api.read_survey_photo_enhancement_comparison(bigint,bigint) from public, anon, service_role;
revoke all on function api.restore_survey_photo_enhancement(bigint,bigint,bigint,text,text) from public, anon, service_role;
grant execute on function api.read_survey_photo_enhancement_comparison(bigint,bigint) to authenticated;
grant execute on function api.restore_survey_photo_enhancement(bigint,bigint,bigint,text,text) to authenticated;
