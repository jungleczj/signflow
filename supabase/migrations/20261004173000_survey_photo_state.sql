-- source: supabase/schemas/57_survey_photo_state.sql
-- OUR DESIGN: current Survey photo state is separate from immutable uploaded evidence.
-- A derived row is a version usable by the existing Mockup foreign keys. The
-- uploaded root remains immutable and is the only row counted as a Survey photo.
alter table signage.photo_versions
  add column source_survey_photo_version_id bigint;
alter table signage.photo_versions
  add constraint photo_versions_project_id_unique unique (organization_id, project_id, id),
  add constraint photo_versions_survey_source_fk foreign key
    (organization_id, project_id, source_survey_photo_version_id)
    references signage.photo_versions (organization_id, project_id, id) on delete restrict;
create index photo_versions_survey_source_idx on signage.photo_versions
  (organization_id, project_id, source_survey_photo_version_id)
  where source_survey_photo_version_id is not null;

create table signage.photo_processing_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  original_sign_id bigint not null,
  original_photo_version_id bigint not null,
  source_processing_version_id bigint,
  kind text not null,
  storage_object_name text not null,
  content_hash text not null,
  mime_type text not null,
  width_pixels integer not null,
  height_pixels integer not null,
  parameters jsonb not null,
  algorithm_version text not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint photo_processing_scope_unique unique (organization_id, project_id, original_photo_version_id, id),
  constraint photo_processing_command_unique unique (organization_id, idempotency_key),
  constraint photo_processing_kind_check check (kind in ('SQUARE_UP', 'ENHANCE')),
  constraint photo_processing_hash_check check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint photo_processing_path_check check (storage_object_name = organization_id::text || '/project-assets/' || content_hash),
  constraint photo_processing_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  constraint photo_processing_size_check check (width_pixels > 0 and height_pixels > 0),
  constraint photo_processing_parameters_check check (jsonb_typeof(parameters) = 'object'),
  constraint photo_processing_algorithm_check check (btrim(algorithm_version) <> ''),
  constraint photo_processing_photo_fk foreign key (organization_id, project_id, original_sign_id, original_photo_version_id)
    references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint photo_processing_source_fk foreign key (organization_id, project_id, original_photo_version_id, source_processing_version_id)
    references signage.photo_processing_versions (organization_id, project_id, original_photo_version_id, id) on delete restrict,
  constraint photo_processing_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.survey_photo_states (
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  original_sign_id bigint not null,
  original_photo_version_id bigint not null,
  current_sign_id bigint not null,
  current_photo_version_id bigint not null,
  facade_direction text,
  note text not null default '',
  current_processing_version_id bigint,
  removed_at timestamptz,
  removed_by_user_id uuid,
  state_version bigint not null default 0,
  updated_by_user_id uuid not null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, project_id, original_photo_version_id),
  constraint survey_photo_state_version_check check (state_version >= 0),
  constraint survey_photo_state_note_check check (char_length(note) <= 4000),
  constraint survey_photo_state_direction_check check (facade_direction is null or facade_direction in ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')),
  constraint survey_photo_state_removal_pair check ((removed_at is null) = (removed_by_user_id is null)),
  constraint survey_photo_state_original_fk foreign key (organization_id, project_id, original_sign_id, original_photo_version_id)
    references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint survey_photo_state_sign_fk foreign key (organization_id, project_id, current_sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint survey_photo_state_current_photo_fk foreign key
    (organization_id, project_id, current_sign_id, current_photo_version_id)
    references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint survey_photo_state_processing_fk foreign key (organization_id, project_id, original_photo_version_id, current_processing_version_id)
    references signage.photo_processing_versions (organization_id, project_id, original_photo_version_id, id) on delete restrict,
  constraint survey_photo_state_updater_fk foreign key (organization_id, updated_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict,
  constraint survey_photo_state_remover_fk foreign key (organization_id, removed_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.survey_photo_measurement_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  original_sign_id bigint not null,
  original_photo_version_id bigint not null,
  processing_version_id bigint,
  assigned_sign_id bigint not null,
  measurement_key uuid not null,
  action text not null,
  start_x numeric(9,8), start_y numeric(9,8), end_x numeric(9,8), end_y numeric(9,8),
  image_width_pixels integer, image_height_pixels integer,
  real_length_inches numeric(12,4), pixels_per_inch numeric(18,8),
  dimension_kind text, note text, core_measurement boolean,
  accuracy text not null default 'CALIBRATION_REVIEW_REQUIRED',
  actor_user_id uuid not null,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint survey_measurement_command_unique unique (organization_id, idempotency_key),
  constraint survey_measurement_action_check check (action in ('SAVE', 'REMOVE')),
  constraint survey_measurement_accuracy_check check (accuracy = 'CALIBRATION_REVIEW_REQUIRED'),
  constraint survey_measurement_values_check check (
    (action = 'REMOVE' and start_x is null and start_y is null and end_x is null and end_y is null
      and image_width_pixels is null and image_height_pixels is null and real_length_inches is null
      and pixels_per_inch is null and dimension_kind is null and note is null and core_measurement is null)
    or (action = 'SAVE' and start_x between 0 and 1 and start_y between 0 and 1
      and end_x between 0 and 1 and end_y between 0 and 1
      and (start_x <> end_x or start_y <> end_y)
      and image_width_pixels > 0 and image_height_pixels > 0
      and real_length_inches > 0 and pixels_per_inch > 0
      and dimension_kind in ('WIDTH', 'HEIGHT') and note is not null
      and char_length(note) <= 4000 and core_measurement is not null)
  ),
  constraint survey_measurement_photo_fk foreign key (organization_id, project_id, original_sign_id, original_photo_version_id)
    references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint survey_measurement_processing_fk foreign key (organization_id, project_id, original_photo_version_id, processing_version_id)
    references signage.photo_processing_versions (organization_id, project_id, original_photo_version_id, id) on delete restrict,
  constraint survey_measurement_sign_fk foreign key (organization_id, project_id, assigned_sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint survey_measurement_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create index survey_photo_states_current_sign_idx on signage.survey_photo_states (organization_id, project_id, current_sign_id) where removed_at is null;
create index survey_photo_measurement_latest_idx on signage.survey_photo_measurement_events (organization_id, project_id, original_photo_version_id, measurement_key, id desc);

create trigger photo_processing_versions_immutable before update or delete on signage.photo_processing_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger survey_photo_measurement_events_immutable before update or delete on signage.survey_photo_measurement_events
for each row execute function private.reject_mockup_version_mutation();

alter table signage.photo_processing_versions enable row level security;
alter table signage.photo_processing_versions force row level security;
alter table signage.survey_photo_states enable row level security;
alter table signage.survey_photo_states force row level security;
alter table signage.survey_photo_measurement_events enable row level security;
alter table signage.survey_photo_measurement_events force row level security;

create policy photo_processing_versions_select on signage.photo_processing_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy survey_photo_states_select on signage.survey_photo_states for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy survey_photo_measurement_events_select on signage.survey_photo_measurement_events for select to authenticated
using ((select private.has_active_membership(organization_id)));

revoke all on signage.photo_processing_versions, signage.survey_photo_states, signage.survey_photo_measurement_events from public, anon, authenticated, service_role;
grant select on signage.photo_processing_versions, signage.survey_photo_states, signage.survey_photo_measurement_events to authenticated;

-- Existing CALIBRATE_PHOTO accepts a caller supplied verification error. Keep the
-- immutable evidence but never promote that assertion to independently verified.
create function private.require_independent_photo_calibration()
returns trigger language plpgsql set search_path = '' as $$
declare v_photo signage.photo_versions%rowtype;
begin
  select photo.* into v_photo from signage.photo_versions as photo
  where photo.organization_id = new.organization_id and photo.project_id = new.project_id
    and photo.sign_id = new.sign_id and photo.id = new.photo_version_id;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND';
  end if;
  if new.image_width_pixels <> v_photo.width_pixels or new.image_height_pixels <> v_photo.height_pixels then
    raise exception using errcode = '23514', message = 'CALIBRATION_IMAGE_DIMENSIONS_MISMATCH';
  end if;
  new.accuracy := 'CALIBRATION_REVIEW_REQUIRED';
  return new;
end;
$$;
revoke all on function private.require_independent_photo_calibration() from public, anon, authenticated, service_role;
create trigger measurement_versions_independent_review before insert on signage.measurement_versions
for each row execute function private.require_independent_photo_calibration();

create function private.reject_stale_survey_photo_concept()
returns trigger language plpgsql set search_path = '' as $$
declare v_state signage.survey_photo_states%rowtype;
begin
  if new.revision_kind <> 'CREATE' then return new; end if;
  select state.* into v_state from signage.survey_photo_states as state
  where state.organization_id = new.organization_id and state.project_id = new.project_id
    and (state.original_photo_version_id = new.photo_version_id
      or state.current_photo_version_id = new.photo_version_id
      or exists (select 1 from signage.photo_versions as version
        where version.organization_id = new.organization_id
          and version.project_id = new.project_id and version.id = new.photo_version_id
          and version.source_survey_photo_version_id = state.original_photo_version_id));
  if found and (v_state.removed_at is not null or v_state.current_sign_id <> new.sign_id
    or v_state.current_photo_version_id <> new.photo_version_id) then
    raise exception using errcode = '23514', message = 'SURVEY_PHOTO_CURRENT_VERSION_REQUIRED';
  end if;
  return new;
end;
$$;
revoke all on function private.reject_stale_survey_photo_concept() from public, anon, authenticated, service_role;
create trigger sign_concept_versions_current_survey_photo before insert on signage.sign_concept_versions
for each row execute function private.reject_stale_survey_photo_concept();

create function private.survey_photo_write_organization(p_project_id bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id into v_org from app.projects as project
  join app.organization_members as member on member.organization_id = project.organization_id
    and member.user_id = v_actor and member.status = 'active'
  join app.organizations as organization on organization.id = member.organization_id
    and organization.status = 'active'
  where project.id = p_project_id
    and member.role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor')
  for share of member, organization;
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  return v_org;
end;
$$;
revoke all on function private.survey_photo_write_organization(bigint) from public, anon, authenticated, service_role;

create function private.survey_photo_state_for_update(p_org bigint, p_project_id bigint, p_photo_id bigint, p_actor uuid)
returns signage.survey_photo_states language plpgsql security definer set search_path = '' as $$
declare v_photo signage.photo_versions%rowtype; v_state signage.survey_photo_states%rowtype;
begin
  select photo.* into v_photo from signage.photo_versions as photo
  where photo.organization_id = p_org and photo.project_id = p_project_id and photo.id = p_photo_id
    and photo.source_survey_photo_version_id is null;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND';
  end if;
  insert into signage.survey_photo_states (
    organization_id, project_id, original_sign_id, original_photo_version_id,
    current_sign_id, current_photo_version_id, updated_by_user_id
  ) values (p_org, p_project_id, v_photo.sign_id, p_photo_id, v_photo.sign_id, p_photo_id, p_actor)
  on conflict (organization_id, project_id, original_photo_version_id) do nothing;
  select state.* into v_state from signage.survey_photo_states as state
  where state.organization_id = p_org and state.project_id = p_project_id
    and state.original_photo_version_id = p_photo_id for update;
  return v_state;
end;
$$;
revoke all on function private.survey_photo_state_for_update(bigint,bigint,bigint,uuid) from public, anon, authenticated, service_role;

create function private.materialize_survey_photo_version(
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
    and photo.content_hash = v_hash;
  if found then
    if v_existing.source_survey_photo_version_id = v_original.id then
      return v_existing.id;
    end if;
    raise exception using errcode = '23505', message = 'SURVEY_PHOTO_VERSION_HASH_CONFLICT';
  end if;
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

create function private.survey_photo_replay(
  p_org bigint, p_project_id bigint, p_scope text, p_key text, p_payload jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_stored private.idempotency_keys%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text || ':' || p_scope || ':' || p_key, 0));
  select stored.* into v_stored from private.idempotency_keys as stored
  where stored.organization_id = p_org and stored.command_scope = p_scope
    and stored.idempotency_key = p_key for update;
  if found then
    if v_stored.actor_user_id <> auth.uid() or v_stored.result_project_id <> p_project_id
      or v_stored.command_hash <> p_payload::text then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_stored.result_payload || jsonb_build_object('replayed', true);
  end if;
  return null;
end;
$$;
revoke all on function private.survey_photo_replay(bigint,bigint,text,text,jsonb) from public, anon, authenticated, service_role;

create function private.survey_photo_record(
  p_org bigint, p_project_id bigint, p_scope text, p_key text, p_payload jsonb,
  p_result jsonb, p_before jsonb, p_trace_id text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (p_org, p_scope, p_key, p_payload::text, auth.uid(), p_project_id, p_result, p_trace_id);
  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action, before_state, after_state, trace_id
  ) values (p_org, p_project_id, auth.uid(), p_scope, p_before, p_result, p_trace_id);
end;
$$;
revoke all on function private.survey_photo_record(bigint,bigint,text,text,jsonb,jsonb,jsonb,text) from public, anon, authenticated, service_role;

create function api.save_survey_photo_state(
  p_project_id bigint, p_photo_id bigint, p_expected_version bigint,
  p_patch jsonb, p_idempotency_key text, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid(); v_state signage.survey_photo_states%rowtype;
  v_command jsonb; v_replay jsonb; v_result jsonb; v_sign_id bigint; v_current_photo_id bigint;
  v_before jsonb;
begin
  if p_expected_version is null or p_expected_version < 0 or p_photo_id is null or p_photo_id < 1
    or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb
    or exists (select 1 from jsonb_object_keys(p_patch) as key where key not in ('signId','facadeDirection','note','removed'))
    or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = '' or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_STATE_COMMAND_INVALID';
  end if;
  v_org := private.survey_photo_write_organization(p_project_id);
  v_command := jsonb_build_object('projectId',p_project_id,'photoId',p_photo_id,
    'expectedVersion',p_expected_version,'patch',p_patch);
  v_replay := private.survey_photo_replay(v_org,p_project_id,'SURVEY_PHOTO_STATE',p_idempotency_key,v_command);
  if v_replay is not null then return v_replay; end if;
  v_state := private.survey_photo_state_for_update(v_org,p_project_id,p_photo_id,v_actor);
  if v_state.state_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_state.removed_at is not null then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_REMOVED';
  end if;
  v_before := to_jsonb(v_state);
  if p_patch ? 'signId' then
    if (p_patch->>'signId') !~ '^[1-9][0-9]*$' then
      raise exception using errcode = '22023', message = 'SURVEY_PHOTO_SIGN_INVALID';
    end if;
    v_sign_id := (p_patch->>'signId')::bigint;
    perform 1 from signage.signs as sign where sign.organization_id = v_org
      and sign.project_id = p_project_id and sign.id = v_sign_id and sign.deleted_at is null for share;
    if not found then raise exception using errcode = '23503', message = 'PROJECT_SIGN_NOT_ACTIVE'; end if;
  else v_sign_id := v_state.current_sign_id;
  end if;
  if p_patch ? 'facadeDirection' and p_patch->>'facadeDirection' is not null
    and p_patch->>'facadeDirection' not in ('N','NE','E','SE','S','SW','W','NW') then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_DIRECTION_INVALID';
  end if;
  if p_patch ? 'note' and (jsonb_typeof(p_patch->'note') <> 'string' or char_length(p_patch->>'note') > 4000) then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_NOTE_INVALID';
  end if;
  if p_patch ? 'removed' and p_patch->'removed' <> 'true'::jsonb then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_REMOVAL_INVALID';
  end if;
  v_current_photo_id := case when v_sign_id = v_state.current_sign_id
    then v_state.current_photo_version_id
    else private.materialize_survey_photo_version(
      v_state,v_sign_id,v_state.current_processing_version_id,v_actor,p_idempotency_key) end;
  update signage.survey_photo_states as state set
    current_sign_id = v_sign_id,
    current_photo_version_id = v_current_photo_id,
    facade_direction = case when p_patch ? 'facadeDirection' then p_patch->>'facadeDirection' else state.facade_direction end,
    note = case when p_patch ? 'note' then p_patch->>'note' else state.note end,
    removed_at = case when p_patch ? 'removed' then now() else state.removed_at end,
    removed_by_user_id = case when p_patch ? 'removed' then v_actor else state.removed_by_user_id end,
    state_version = state.state_version + 1, updated_by_user_id = v_actor, updated_at = now()
  where state.organization_id = v_org and state.project_id = p_project_id
    and state.original_photo_version_id = p_photo_id returning state.* into v_state;
  v_result := jsonb_build_object('projectId',p_project_id::text,'photoId',p_photo_id::text,
    'currentPhotoVersionId',v_state.current_photo_version_id::text,
    'signId',v_state.current_sign_id::text,'facadeDirection',v_state.facade_direction,
    'note',v_state.note,'removed',v_state.removed_at is not null,
    'stateVersion',v_state.state_version,'replayed',false);
  perform private.survey_photo_record(v_org,p_project_id,'SURVEY_PHOTO_STATE',p_idempotency_key,
    v_command,v_result,v_before,p_trace_id);
  return v_result;
end;
$$;

create function api.apply_survey_photo_processing(
  p_project_id bigint, p_photo_id bigint, p_expected_version bigint,
  p_payload jsonb, p_idempotency_key text, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid(); v_state signage.survey_photo_states%rowtype;
  v_command jsonb; v_replay jsonb; v_result jsonb; v_before jsonb;
  v_id bigint; v_current_photo_id bigint; v_hash text; v_path text; v_kind text; v_mime text;
  v_width integer; v_height integer;
begin
  if p_expected_version is null or p_expected_version < 0 or p_photo_id is null or p_photo_id < 1
    or jsonb_typeof(p_payload) <> 'object'
    or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = '' or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_PROCESSING_COMMAND_INVALID';
  end if;
  v_org := private.survey_photo_write_organization(p_project_id);
  v_command := jsonb_build_object('projectId',p_project_id,'photoId',p_photo_id,
    'expectedVersion',p_expected_version,'payload',p_payload);
  v_replay := private.survey_photo_replay(v_org,p_project_id,'SURVEY_PHOTO_PROCESSING',p_idempotency_key,v_command);
  if v_replay is not null then return v_replay; end if;
  v_state := private.survey_photo_state_for_update(v_org,p_project_id,p_photo_id,v_actor);
  if v_state.state_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_state.removed_at is not null then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_REMOVED';
  end if;
  v_before := to_jsonb(v_state);
  v_hash := p_payload->>'assetHash'; v_path := p_payload->>'objectPath';
  v_kind := p_payload->>'kind'; v_mime := p_payload->>'contentType';
  if v_kind not in ('SQUARE_UP','ENHANCE') or v_hash !~ '^[0-9a-f]{64}$'
    or v_path is distinct from v_org::text || '/project-assets/' || v_hash
    or v_mime not in ('image/jpeg','image/png','image/webp')
    or (p_payload->>'widthPixels') !~ '^[1-9][0-9]*$'
    or (p_payload->>'heightPixels') !~ '^[1-9][0-9]*$'
    or jsonb_typeof(p_payload->'parameters') <> 'object'
    or btrim(coalesce(p_payload->>'algorithmVersion','')) = '' then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_PROCESSING_PAYLOAD_INVALID';
  end if;
  v_width := (p_payload->>'widthPixels')::integer;
  v_height := (p_payload->>'heightPixels')::integer;
  perform 1 from storage.objects as object where object.bucket_id = 'project-assets' and object.name = v_path;
  if not found then raise exception using errcode = '23503', message = 'PROJECT_ASSET_NOT_FOUND'; end if;
  insert into signage.photo_processing_versions (
    organization_id,project_id,original_sign_id,original_photo_version_id,
    source_processing_version_id,kind,storage_object_name,content_hash,mime_type,
    width_pixels,height_pixels,parameters,algorithm_version,actor_user_id,idempotency_key
  ) values (v_org,p_project_id,v_state.original_sign_id,p_photo_id,
    v_state.current_processing_version_id,v_kind,v_path,v_hash,v_mime,v_width,v_height,
    p_payload->'parameters',p_payload->>'algorithmVersion',v_actor,p_idempotency_key)
  returning id into v_id;
  v_current_photo_id := private.materialize_survey_photo_version(
    v_state,v_state.current_sign_id,v_id,v_actor,p_idempotency_key);
  update signage.survey_photo_states as state set current_processing_version_id = v_id,
    current_photo_version_id = v_current_photo_id,
    state_version = state.state_version + 1, updated_by_user_id = v_actor, updated_at = now()
  where state.organization_id = v_org and state.project_id = p_project_id
    and state.original_photo_version_id = p_photo_id returning state.* into v_state;
  v_result := jsonb_build_object('projectId',p_project_id::text,'photoId',p_photo_id::text,
    'currentPhotoVersionId',v_state.current_photo_version_id::text,
    'processingVersionId',v_id::text,'kind',v_kind,'contentHash',v_hash,
    'mimeType',v_mime,'widthPixels',v_width,'heightPixels',v_height,
    'stateVersion',v_state.state_version,'replayed',false);
  perform private.survey_photo_record(v_org,p_project_id,'SURVEY_PHOTO_PROCESSING',p_idempotency_key,
    v_command,v_result,v_before,p_trace_id);
  return v_result;
end;
$$;

create function api.save_survey_photo_measurement(
  p_project_id bigint, p_photo_id bigint, p_measurement_key uuid,
  p_payload jsonb, p_idempotency_key text, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := auth.uid(); v_state signage.survey_photo_states%rowtype;
  v_command jsonb; v_replay jsonb; v_result jsonb; v_key uuid; v_action text;
  v_previous signage.survey_photo_measurement_events%rowtype;
  v_image_width integer; v_image_height integer; v_inches numeric; v_ppi numeric;
  v_start_x numeric; v_start_y numeric; v_end_x numeric; v_end_y numeric; v_id bigint;
begin
  if p_photo_id is null or p_photo_id < 1 or jsonb_typeof(p_payload) <> 'object'
    or (p_payload->>'expectedStateVersion') !~ '^(0|[1-9][0-9]*)$'
    or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = '' or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_MEASUREMENT_COMMAND_INVALID';
  end if;
  v_org := private.survey_photo_write_organization(p_project_id);
  v_command := jsonb_build_object('projectId',p_project_id,'photoId',p_photo_id,
    'measurementKey',p_measurement_key,'payload',p_payload);
  v_replay := private.survey_photo_replay(v_org,p_project_id,'SURVEY_PHOTO_MEASUREMENT',p_idempotency_key,v_command);
  if v_replay is not null then return v_replay; end if;
  v_state := private.survey_photo_state_for_update(v_org,p_project_id,p_photo_id,v_actor);
  if v_state.state_version <> (p_payload->>'expectedStateVersion')::bigint then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_state.removed_at is not null then
    raise exception using errcode = '55000', message = 'SURVEY_PHOTO_REMOVED';
  end if;
  v_action := coalesce(p_payload->>'action','SAVE');
  if v_action not in ('SAVE','REMOVE') then
    raise exception using errcode = '22023', message = 'SURVEY_PHOTO_MEASUREMENT_ACTION_INVALID';
  end if;
  v_key := coalesce(p_measurement_key,pg_catalog.gen_random_uuid());
  if p_measurement_key is not null then
    select event.* into v_previous from signage.survey_photo_measurement_events as event
    where event.organization_id = v_org and event.project_id = p_project_id
      and event.original_photo_version_id = p_photo_id and event.measurement_key = p_measurement_key
    order by event.id desc limit 1;
    if not found or v_previous.action = 'REMOVE' then
      raise exception using errcode = '23503', message = 'SURVEY_MEASUREMENT_NOT_ACTIVE';
    end if;
    if v_previous.processing_version_id is distinct from v_state.current_processing_version_id
      or v_previous.assigned_sign_id <> v_state.current_sign_id then
      raise exception using errcode = '55000', message = 'SURVEY_MEASUREMENT_STALE';
    end if;
  elsif v_action = 'REMOVE' then
    raise exception using errcode = '22023', message = 'SURVEY_MEASUREMENT_KEY_REQUIRED';
  end if;
  if v_action = 'SAVE' then
    if v_state.current_processing_version_id is null then
      select photo.width_pixels,photo.height_pixels into v_image_width,v_image_height
      from signage.photo_versions as photo where photo.organization_id = v_org and photo.id = p_photo_id;
    else
      select processing.width_pixels,processing.height_pixels into v_image_width,v_image_height
      from signage.photo_processing_versions as processing where processing.organization_id = v_org
        and processing.id = v_state.current_processing_version_id;
    end if;
    if (p_payload->>'imageWidthPixels')::integer is distinct from v_image_width
      or (p_payload->>'imageHeightPixels')::integer is distinct from v_image_height
      or p_payload->>'dimensionKind' not in ('WIDTH','HEIGHT')
      or jsonb_typeof(p_payload->'coreMeasurement') <> 'boolean'
      or jsonb_typeof(p_payload->'note') <> 'string'
      or char_length(p_payload->>'note') > 4000 then
      raise exception using errcode = '22023', message = 'SURVEY_MEASUREMENT_PAYLOAD_INVALID';
    end if;
    v_start_x := (p_payload->>'startX')::numeric; v_start_y := (p_payload->>'startY')::numeric;
    v_end_x := (p_payload->>'endX')::numeric; v_end_y := (p_payload->>'endY')::numeric;
    v_inches := (p_payload->>'realLengthInches')::numeric;
    if v_start_x not between 0 and 1 or v_start_y not between 0 and 1
      or v_end_x not between 0 and 1 or v_end_y not between 0 and 1
      or (v_start_x = v_end_x and v_start_y = v_end_y)
      or v_inches is null or v_inches <= 0 then
      raise exception using errcode = '22023', message = 'SURVEY_MEASUREMENT_GEOMETRY_INVALID';
    end if;
    v_ppi := sqrt(power((v_end_x-v_start_x)*v_image_width,2)
      + power((v_end_y-v_start_y)*v_image_height,2)) / v_inches;
  end if;
  insert into signage.survey_photo_measurement_events (
    organization_id,project_id,original_sign_id,original_photo_version_id,
    processing_version_id,assigned_sign_id,measurement_key,action,
    start_x,start_y,end_x,end_y,image_width_pixels,image_height_pixels,
    real_length_inches,pixels_per_inch,dimension_kind,note,core_measurement,
    actor_user_id,idempotency_key
  ) values (v_org,p_project_id,v_state.original_sign_id,p_photo_id,
    v_state.current_processing_version_id,v_state.current_sign_id,v_key,v_action,
    v_start_x,v_start_y,v_end_x,v_end_y,
    case when v_action = 'SAVE' then v_image_width end,
    case when v_action = 'SAVE' then v_image_height end,
    v_inches,v_ppi,case when v_action = 'SAVE' then p_payload->>'dimensionKind' end,
    case when v_action = 'SAVE' then p_payload->>'note' end,
    case when v_action = 'SAVE' then (p_payload->>'coreMeasurement')::boolean end,
    v_actor,p_idempotency_key) returning id into v_id;
  v_result := jsonb_build_object('projectId',p_project_id::text,'photoId',p_photo_id::text,
    'measurementId',v_id::text,'measurementKey',v_key::text,'action',v_action,
    'accuracy','CALIBRATION_REVIEW_REQUIRED','stateVersion',v_state.state_version,'replayed',false);
  perform private.survey_photo_record(v_org,p_project_id,'SURVEY_PHOTO_MEASUREMENT',p_idempotency_key,
    v_command,v_result,to_jsonb(v_previous),p_trace_id);
  return v_result;
end;
$$;

create function api.read_project_survey_photos(p_project_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org bigint; v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id into v_org from app.projects as project
  where project.id = p_project_id and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  with active_photos as materialized (
    select photo.*, coalesce(state.current_sign_id,photo.sign_id) as assigned_sign_id,
      coalesce(state.current_photo_version_id,photo.id) as current_photo_version_id,
      state.facade_direction,state.note,state.current_processing_version_id,
      coalesce(state.state_version,0) as state_version,
      processing.kind as processing_kind,processing.content_hash as processed_hash,
      processing.mime_type as processed_mime,
      processing.width_pixels as processed_width,
      processing.height_pixels as processed_height
    from signage.photo_versions as photo
    left join signage.survey_photo_states as state
      on state.organization_id = photo.organization_id and state.project_id = photo.project_id
      and state.original_photo_version_id = photo.id
    left join signage.photo_processing_versions as processing
      on processing.organization_id = photo.organization_id and processing.project_id = photo.project_id
      and processing.original_photo_version_id = photo.id and processing.id = state.current_processing_version_id
    join signage.signs as active_sign
      on active_sign.organization_id = photo.organization_id and active_sign.project_id = photo.project_id
      and active_sign.id = coalesce(state.current_sign_id,photo.sign_id) and active_sign.deleted_at is null
    where photo.organization_id = v_org and photo.project_id = p_project_id
      and photo.source_survey_photo_version_id is null
      and state.removed_at is null
  ), latest_events as materialized (
    select distinct on (event.original_photo_version_id,event.measurement_key) event.*
    from signage.survey_photo_measurement_events as event
    where event.organization_id = v_org and event.project_id = p_project_id
    order by event.original_photo_version_id,event.measurement_key,event.id desc
  ), active_measurements as materialized (
    select event.* from latest_events as event join active_photos as photo
      on photo.id = event.original_photo_version_id
      and photo.assigned_sign_id = event.assigned_sign_id
      and photo.current_processing_version_id is not distinct from event.processing_version_id
    where event.action = 'SAVE'
  )
  select jsonb_build_object(
    'projectId',p_project_id::text,'organizationId',v_org::text,
    'counts',jsonb_build_object(
      'activePhotos',(select count(*) from active_photos),
      'measuredPhotos',(select count(distinct original_photo_version_id) from active_measurements),
      'coreMeasuredPhotos',(select count(distinct original_photo_version_id) from active_measurements where core_measurement)
    ),
    'signs',coalesce((select jsonb_agg(jsonb_build_object(
      'id',sign.id::text,
      'photos',coalesce((select jsonb_agg(jsonb_build_object(
        'id',photo.current_photo_version_id::text,
        'photo_version_id',photo.current_photo_version_id::text,
        'originalPhotoVersionId',photo.id::text,
        'originalSignId',photo.sign_id::text,'signId',photo.assigned_sign_id::text,
        'facadeDirection',photo.facade_direction,'note',coalesce(photo.note,''),
        'stateVersion',photo.state_version,
        'original_photo_version_id',photo.id::text,
        'original_content_hash',photo.content_hash,
        'current_processing_version_id',photo.current_processing_version_id::text,
        'current_photo_version_id',photo.current_photo_version_id::text,
        'current_sign_id',photo.assigned_sign_id::text,
        'facade_direction',photo.facade_direction,
        'state_version',photo.state_version,
        'content_hash',coalesce(photo.processed_hash,photo.content_hash),
        'mime_type',coalesce(photo.processed_mime,photo.mime_type),
        'width_pixels',coalesce(photo.processed_width,photo.width_pixels),
        'height_pixels',coalesce(photo.processed_height,photo.height_pixels),
        'captured_at',photo.captured_at,'created_at',photo.created_at,
        'original',jsonb_build_object('contentHash',photo.content_hash,
          'mimeType',photo.mime_type,'widthPixels',photo.width_pixels,
          'heightPixels',photo.height_pixels,'capturedAt',photo.captured_at),
        'current',jsonb_build_object(
          'processingVersionId',photo.current_processing_version_id::text,
          'kind',coalesce(photo.processing_kind,'ORIGINAL'),
          'contentHash',coalesce(photo.processed_hash,photo.content_hash),
          'mimeType',coalesce(photo.processed_mime,photo.mime_type),
          'widthPixels',coalesce(photo.processed_width,photo.width_pixels),
          'heightPixels',coalesce(photo.processed_height,photo.height_pixels)),
        'measurements',coalesce((select jsonb_agg(jsonb_build_object(
          'id',measurement.id::text,'key',measurement.measurement_key::text,
          'processingVersionId',measurement.processing_version_id::text,
          'startX',measurement.start_x,'startY',measurement.start_y,
          'endX',measurement.end_x,'endY',measurement.end_y,
          'realLengthInches',measurement.real_length_inches,
          'pixelsPerInch',measurement.pixels_per_inch,
          'dimensionKind',measurement.dimension_kind,'note',measurement.note,
          'coreMeasurement',measurement.core_measurement,'accuracy',measurement.accuracy
          ,'photo_version_id',photo.current_photo_version_id::text,
          'real_length_inches',measurement.real_length_inches,
          'pixels_per_inch',measurement.pixels_per_inch,
          'verification_error_percent',null,'created_at',measurement.created_at
        ) order by measurement.id)
        from active_measurements as measurement
        where measurement.original_photo_version_id = photo.id),'[]'::jsonb)
      ) order by photo.id desc)
        from active_photos as photo where photo.assigned_sign_id = sign.id),'[]'::jsonb)
    ) order by sign.id)
      from signage.signs as sign where sign.organization_id = v_org and sign.project_id = p_project_id
        and sign.deleted_at is null),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function api.project_asset_readable(p_project_id bigint,p_asset_hash text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_org bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id into v_org from app.projects as project
  where project.id = p_project_id and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  if p_asset_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  return exists (select 1 from signage.photo_versions as photo
    where photo.organization_id = v_org and photo.project_id = p_project_id
      and photo.content_hash = p_asset_hash)
    or exists (select 1 from signage.photo_processing_versions as processing
      where processing.organization_id = v_org and processing.project_id = p_project_id
        and processing.content_hash = p_asset_hash);
end;
$$;

-- Preserve all immutable Concept/Proposal references in the legacy projection.
-- Replace only live Survey photo/measurement arrays consumed by Edit Survey.
alter function api.project_mockup_workspace(uuid,bigint) rename to project_mockup_workspace_legacy;
revoke all on function api.project_mockup_workspace_legacy(uuid,bigint) from public, anon, authenticated, service_role;

create function api.project_mockup_workspace(p_actor_user_id uuid,p_project_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_legacy jsonb; v_survey jsonb; v_signs jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  v_legacy := api.project_mockup_workspace_legacy(p_actor_user_id,p_project_id);
  v_survey := api.read_project_survey_photos(p_project_id);
  select coalesce(jsonb_agg(
    jsonb_set(jsonb_set(legacy_sign.value,'{photos}',
      coalesce((select survey_sign.value->'photos' from jsonb_array_elements(v_survey->'signs') as survey_sign(value)
        where survey_sign.value->>'id' = legacy_sign.value->>'id'),'[]'::jsonb)),
      '{measurements}',coalesce((select jsonb_agg(measurement.value)
        from jsonb_array_elements(coalesce((select survey_sign.value->'photos'
          from jsonb_array_elements(v_survey->'signs') as survey_sign(value)
          where survey_sign.value->>'id' = legacy_sign.value->>'id'),'[]'::jsonb)) as photo(value)
        cross join lateral jsonb_array_elements(photo.value->'measurements') as measurement(value)),'[]'::jsonb))
    order by legacy_sign.ordinality),'[]'::jsonb) into v_signs
  from jsonb_array_elements(v_legacy->'signs') with ordinality as legacy_sign(value,ordinality);
  return jsonb_set(v_legacy,'{signs}',v_signs) || jsonb_build_object('surveyPhotoCounts',v_survey->'counts');
end;
$$;

revoke all on function api.save_survey_photo_state(bigint,bigint,bigint,jsonb,text,text) from public, anon, service_role;
revoke all on function api.apply_survey_photo_processing(bigint,bigint,bigint,jsonb,text,text) from public, anon, service_role;
revoke all on function api.save_survey_photo_measurement(bigint,bigint,uuid,jsonb,text,text) from public, anon, service_role;
revoke all on function api.read_project_survey_photos(bigint) from public, anon, service_role;
revoke all on function api.project_asset_readable(bigint,text) from public, anon, service_role;
revoke all on function api.project_mockup_workspace(uuid,bigint) from public, anon, service_role;
grant execute on function api.save_survey_photo_state(bigint,bigint,bigint,jsonb,text,text) to authenticated;
grant execute on function api.apply_survey_photo_processing(bigint,bigint,bigint,jsonb,text,text) to authenticated;
grant execute on function api.save_survey_photo_measurement(bigint,bigint,uuid,jsonb,text,text) to authenticated;
grant execute on function api.read_project_survey_photos(bigint) to authenticated;
grant execute on function api.project_asset_readable(bigint,text) to authenticated;
grant execute on function api.project_mockup_workspace(uuid,bigint) to authenticated;
