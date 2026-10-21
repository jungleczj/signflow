-- source: supabase/schemas/60_survey_photo_square_up_restore.sql
-- OUR DESIGN: undo only the currently applied Square Up/Crop operation.
-- Processing rows and uploaded evidence remain immutable. The current pointer
-- moves to the operation's immediate source, preserving earlier enhancements.
create function api.restore_survey_photo_square_up(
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
  v_replay := private.survey_photo_replay(v_org,p_project_id,'SURVEY_PHOTO_SQUARE_UP_RESTORE',p_idempotency_key,v_command);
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
    and processing.id = v_state.current_processing_version_id and processing.kind = 'SQUARE_UP';
  if not found then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_SQUARE_UP_NOT_RESTORABLE';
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
  perform private.survey_photo_record(v_org,p_project_id,'SURVEY_PHOTO_SQUARE_UP_RESTORE',p_idempotency_key,
    v_command,v_result,v_before,p_trace_id);
  return v_result;
end;
$$;

revoke all on function api.restore_survey_photo_square_up(bigint,bigint,bigint,text,text) from public, anon, service_role;
grant execute on function api.restore_survey_photo_square_up(bigint,bigint,bigint,text,text) to authenticated;
