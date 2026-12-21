begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
set local request.jwt.claims = '{"role":"service_role"}';
do $$
begin
  if not exists (
    select 1 from signage.photo_versions
    where id=2 and project_id=11 and sign_id=24
      and source_survey_photo_version_id is null
      and source_scene='DAY' and source_scene_model_id='gemini-3.8-flash'
  ) then raise exception 'Sign 1 original model label changed; refusing override'; end if;
  if not exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid='signage.photo_versions'::pg_catalog.regclass
      and t.tgname='photo_versions_immutable'
  ) then raise exception 'Photo immutable trigger missing'; end if;
end;
$$;

alter table signage.photo_versions
  add column source_scene_override text,
  add column source_scene_override_reason text,
  add column source_scene_override_at timestamptz,
  add constraint photo_versions_scene_override_check check (
    (source_scene_override is null and source_scene_override_reason is null and source_scene_override_at is null)
    or (source_scene is not null and source_scene_override in ('DAY','NIGHT')
      and coalesce(char_length(source_scene_override_reason),0) between 1 and 500
      and source_scene_override_at is not null)
  );

update private.ai_model_registry set prompt_template = 'Classify the ORIGINAL uploaded site photograph for daylight relighting. NIGHT includes dusk and twilight when exterior ambient daylight is weak and installed wall, street, or interior lights visibly illuminate the scene. DAY requires natural daylight to dominate the exterior. Return only JSON with scene and confidence.' where route_key='image.photo.scene_classify' and model_id='gemini-3.8-flash';

create or replace function private.photo_scene_context(p_photo_version_id bigint)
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

create or replace function private.claim_photo_scene(p_photo_version_id bigint)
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

create or replace function private.photo_versions_allow_scene_metadata()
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
update signage.photo_versions
set source_scene_override='NIGHT',
    source_scene_override_reason='Owner identified Sign 1 as a night photo; original image visually reviewed on 2026-11-10',
    source_scene_override_at=now()
where id=2 and project_id=11 and sign_id=24 and source_scene='DAY'
  and source_scene_model_id='gemini-3.8-flash';

commit;
