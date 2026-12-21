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
  add column source_scene_override text,
  add column source_scene_override_reason text,
  add column source_scene_override_at timestamptz,
  add constraint photo_versions_source_scene_check check (
    (source_scene is null and source_scene_confidence is null and source_scene_model_id is null and source_scene_classified_at is null)
    or (source_scene in ('DAY','NIGHT') and source_scene_confidence between 0.7 and 1
      and source_scene_model_id is not null and source_scene_classified_at is not null)
  ),
  add constraint photo_versions_scene_reservation_check check (
    (source_scene_claim_token is null and source_scene_reserved_at is null and source_scene_claim_model_id is null)
    or (source_scene_claim_token is not null and source_scene_reserved_at is not null and source_scene_claim_model_id is not null)
  ),
  add constraint photo_versions_scene_override_check check (
    (source_scene_override is null and source_scene_override_reason is null and source_scene_override_at is null)
    or (source_scene is not null and source_scene_override in ('DAY','NIGHT')
      and coalesce(char_length(source_scene_override_reason),0) between 1 and 500
      and source_scene_override_at is not null)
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
  'Classify the ORIGINAL uploaded site photograph for daylight relighting. NIGHT includes dusk and twilight when exterior ambient daylight is weak and installed wall, street, or interior lights visibly illuminate the scene. DAY requires natural daylight to dominate the exterior. Return only JSON with scene and confidence.',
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
  return jsonb_build_object('photoVersionId',v_root.id::text,
    'scene',coalesce(v_root.source_scene_override,v_root.source_scene),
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
    return jsonb_build_object('state','CLASSIFIED',
      'scene',coalesce(v_root.source_scene_override,v_root.source_scene));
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

-- Photo binaries and version identity remain immutable. Only the service-role
-- classifier may advance scene metadata while the original is unclassified.
create function private.photo_versions_allow_scene_metadata()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
    and coalesce(auth.jwt()->>'role','') = 'service_role'
    and (old.source_scene is null or (
      new.source_scene is not distinct from old.source_scene
      and new.source_scene_confidence is not distinct from old.source_scene_confidence
      and new.source_scene_model_id is not distinct from old.source_scene_model_id
      and new.source_scene_classified_at is not distinct from old.source_scene_classified_at
      and new.source_scene_claim_token is not distinct from old.source_scene_claim_token
      and new.source_scene_reserved_at is not distinct from old.source_scene_reserved_at
      and new.source_scene_call_started_at is not distinct from old.source_scene_call_started_at
      and new.source_scene_claim_model_id is not distinct from old.source_scene_claim_model_id
      and new.source_scene_error_code is not distinct from old.source_scene_error_code
    ))
    and (pg_catalog.to_jsonb(new) - array[
      'source_scene', 'source_scene_confidence', 'source_scene_model_id',
      'source_scene_classified_at', 'source_scene_claim_token',
      'source_scene_reserved_at', 'source_scene_call_started_at',
      'source_scene_claim_model_id', 'source_scene_error_code',
      'source_scene_override', 'source_scene_override_reason', 'source_scene_override_at'
    ]) = (pg_catalog.to_jsonb(old) - array[
      'source_scene', 'source_scene_confidence', 'source_scene_model_id',
      'source_scene_classified_at', 'source_scene_claim_token',
      'source_scene_reserved_at', 'source_scene_call_started_at',
      'source_scene_claim_model_id', 'source_scene_error_code',
      'source_scene_override', 'source_scene_override_reason', 'source_scene_override_at'
    ])
  then
    return new;
  end if;
  raise exception using errcode = '55000', message = 'MOCKUP_VERSION_IMMUTABLE';
end;
$$;
revoke all on function private.photo_versions_allow_scene_metadata()
  from public,anon,authenticated,service_role;
drop trigger photo_versions_immutable on signage.photo_versions;
create trigger photo_versions_immutable before update or delete on signage.photo_versions
for each row execute function private.photo_versions_allow_scene_metadata();
