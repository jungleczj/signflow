-- source: supabase/schemas/38_mockup_commands.sql
create function private.authenticated_apply_mockup_command(
  p_project_id bigint,
  p_sign_id bigint,
  p_command text,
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
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_existing_id bigint;
  v_existing_hash text;
  v_photo_id bigint;
  v_artwork_id bigint;
  v_measurement_id bigint;
  v_cleanup_id bigint;
  v_spec_id bigint;
  v_placement_id bigint;
  v_concept_id bigint;
  v_render_job_id bigint;
  v_artwork_hash text;
  v_accuracy text;
  v_pixels_per_inch numeric;
  v_error numeric;
  v_status text;
begin
  if v_actor_user_id is null then
    raise exception using errcode = '28000', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_command_hash !~ '^[0-9a-f]{64}$'
    or btrim(coalesce(p_idempotency_key, '')) = ''
    or btrim(coalesce(p_trace_id, '')) = ''
    or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID';
  end if;

  select project.organization_id
  into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  perform 1
  from signage.signs as sign
  where sign.organization_id = v_organization_id
    and sign.project_id = p_project_id
    and sign.id = p_sign_id;
  if not found then
    raise exception using errcode = '23503', message = 'SIGN_NOT_FOUND';
  end if;

  if p_command = 'UPLOAD_PHOTO' then
    select photo.id, photo.command_hash into v_existing_id, v_existing_hash
    from signage.photo_versions as photo
    where photo.organization_id = v_organization_id and photo.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then
        raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
      end if;
      return query select v_existing_id, true;
      return;
    end if;
    select photo.id into v_existing_id
    from signage.photo_versions as photo
    where photo.organization_id = v_organization_id and photo.project_id = p_project_id
      and photo.sign_id = p_sign_id and photo.content_hash = p_payload->>'assetHash';
    if v_existing_id is not null then return query select v_existing_id, true; return; end if;
    perform 1 from storage.objects as object
    where object.bucket_id = 'project-assets'
      and object.name = p_payload->>'objectPath';
    if not found then
      raise exception using errcode = '23503', message = 'PROJECT_ASSET_NOT_FOUND';
    end if;
    insert into signage.photo_versions (
      organization_id, project_id, sign_id, storage_object_name, content_hash,
      mime_type, width_pixels, height_pixels, captured_at, created_by_user_id,
      idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, p_payload->>'objectPath',
      p_payload->>'assetHash', p_payload->>'contentType',
      (p_payload->>'widthPixels')::integer, (p_payload->>'heightPixels')::integer,
      nullif(p_payload->>'capturedAt', '')::timestamptz, v_actor_user_id,
      p_idempotency_key, p_command_hash
    ) returning id into v_photo_id;
    return query select v_photo_id, false;
    return;
  end if;

  if p_command = 'UPLOAD_ARTWORK' then
    select artwork.id, artwork.command_hash into v_existing_id, v_existing_hash
    from signage.artwork_versions as artwork
    where artwork.organization_id = v_organization_id and artwork.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then
        raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
      end if;
      return query select v_existing_id, true;
      return;
    end if;
    select artwork.id into v_existing_id
    from signage.artwork_versions as artwork
    where artwork.organization_id = v_organization_id and artwork.project_id = p_project_id
      and artwork.sign_id = p_sign_id and artwork.content_hash = p_payload->>'assetHash';
    if v_existing_id is not null then return query select v_existing_id, true; return; end if;
    perform 1 from storage.objects as object
    where object.bucket_id = 'project-assets'
      and object.name = p_payload->>'objectPath';
    if not found then
      raise exception using errcode = '23503', message = 'PROJECT_ASSET_NOT_FOUND';
    end if;
    insert into signage.artwork_versions (
      organization_id, project_id, sign_id, storage_object_name, content_hash,
      mime_type, width_pixels, height_pixels, created_by_user_id,
      idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, p_payload->>'objectPath',
      p_payload->>'assetHash', p_payload->>'contentType',
      nullif(p_payload->>'widthPixels', '')::integer,
      nullif(p_payload->>'heightPixels', '')::integer,
      v_actor_user_id, p_idempotency_key, p_command_hash
    ) returning id into v_artwork_id;
    return query select v_artwork_id, false;
    return;
  end if;

  if p_command = 'CALIBRATE_PHOTO' then
    select measurement.id, measurement.command_hash into v_existing_id, v_existing_hash
    from signage.measurement_versions as measurement
    where measurement.organization_id = v_organization_id and measurement.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then
        raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
      end if;
      return query select v_existing_id, true;
      return;
    end if;
    v_photo_id := (p_payload->>'photoVersionId')::bigint;
    perform 1 from signage.photo_versions as photo
    where photo.organization_id = v_organization_id and photo.project_id = p_project_id
      and photo.sign_id = p_sign_id and photo.id = v_photo_id;
    if not found then raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND'; end if;
    v_error := (p_payload->>'verificationErrorPercent')::numeric;
    v_accuracy := case
      when v_error <= 2 then 'FIELD_CALIBRATED'
      when v_error > 5 then 'CALIBRATION_BLOCKED'
      else 'CALIBRATION_REVIEW_REQUIRED'
    end;
    v_pixels_per_inch := (
      sqrt(
        power(((p_payload->>'endX')::numeric - (p_payload->>'startX')::numeric) * (p_payload->>'imageWidthPixels')::numeric, 2)
        + power(((p_payload->>'endY')::numeric - (p_payload->>'startY')::numeric) * (p_payload->>'imageHeightPixels')::numeric, 2)
      ) / (p_payload->>'realLengthInches')::numeric
    );
    insert into signage.measurement_versions (
      organization_id, project_id, sign_id, photo_version_id, start_x, start_y,
      end_x, end_y, image_width_pixels, image_height_pixels, real_length_inches, pixels_per_inch,
      verification_error_percent, accuracy, created_by_user_id,
      idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_photo_id,
      (p_payload->>'startX')::numeric, (p_payload->>'startY')::numeric,
      (p_payload->>'endX')::numeric, (p_payload->>'endY')::numeric,
      (p_payload->>'imageWidthPixels')::integer,
      (p_payload->>'imageHeightPixels')::integer,
      (p_payload->>'realLengthInches')::numeric, v_pixels_per_inch,
      v_error, v_accuracy, v_actor_user_id, p_idempotency_key, p_command_hash
    ) returning id into v_measurement_id;
    return query select v_measurement_id, false;
    return;
  end if;

  if p_command = 'REQUEST_CLEANUP' then
    select cleanup.id, cleanup.command_hash into v_existing_id, v_existing_hash
    from signage.cleanup_versions as cleanup
    where cleanup.organization_id = v_organization_id and cleanup.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    v_photo_id := (p_payload->>'photoVersionId')::bigint;
    insert into signage.cleanup_versions (
      organization_id, project_id, sign_id, photo_version_id, remove_mask,
      keep_mask, status, provider_route_key, created_by_user_id,
      idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_photo_id,
      p_payload->'removeMask', p_payload->'keepMask', 'QUEUED', 'image.cleanup',
      v_actor_user_id, p_idempotency_key, p_command_hash
    ) returning id into v_cleanup_id;
    return query select v_cleanup_id, false; return;
  end if;

  if p_command = 'CREATE_CONCEPT' then
    select concept.id, concept.command_hash into v_existing_id, v_existing_hash
    from signage.sign_concept_versions as concept
    where concept.organization_id = v_organization_id and concept.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    v_photo_id := (p_payload->>'photoVersionId')::bigint;
    v_artwork_id := (p_payload->>'artworkVersionId')::bigint;
    v_measurement_id := nullif(p_payload->>'measurementVersionId', '')::bigint;
    v_cleanup_id := nullif(p_payload->>'cleanupVersionId', '')::bigint;
    select artwork.content_hash into v_artwork_hash
    from signage.artwork_versions as artwork
    where artwork.organization_id = v_organization_id and artwork.project_id = p_project_id
      and artwork.sign_id = p_sign_id and artwork.id = v_artwork_id;
    if v_artwork_hash is null then raise exception using errcode = '23503', message = 'ARTWORK_VERSION_NOT_FOUND'; end if;
    perform 1 from signage.photo_versions as photo
    where photo.organization_id = v_organization_id and photo.project_id = p_project_id
      and photo.sign_id = p_sign_id and photo.id = v_photo_id;
    if not found then raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND'; end if;
    if v_measurement_id is null then
      v_accuracy := 'VISUAL_ONLY';
      if nullif(p_payload->>'widthInches', '') is not null then
        raise exception using errcode = '23514', message = 'PHYSICAL_DIMENSION_REQUIRES_CALIBRATION';
      end if;
    else
      select measurement.accuracy into v_accuracy
      from signage.measurement_versions as measurement
      where measurement.organization_id = v_organization_id and measurement.project_id = p_project_id
        and measurement.sign_id = p_sign_id and measurement.id = v_measurement_id
        and measurement.photo_version_id = v_photo_id;
      if v_accuracy is null then raise exception using errcode = '23503', message = 'MEASUREMENT_VERSION_NOT_FOUND'; end if;
      if nullif(p_payload->>'widthInches', '') is null then
        raise exception using errcode = '23514', message = 'CALIBRATED_CONCEPT_REQUIRES_DIMENSION';
      end if;
    end if;
    if v_cleanup_id is not null then
      perform 1 from signage.cleanup_versions as cleanup
      where cleanup.organization_id = v_organization_id
        and cleanup.project_id = p_project_id
        and cleanup.sign_id = p_sign_id
        and cleanup.id = v_cleanup_id
        and cleanup.photo_version_id = v_photo_id
        and cleanup.status = 'SUCCEEDED';
      if not found then
        raise exception using errcode = '23503', message = 'CLEANUP_VERSION_NOT_READY';
      end if;
    end if;
    insert into signage.sign_spec_versions (
      organization_id, project_id, sign_id, sign_type, raceway, face_color,
      created_by_user_id, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, 'CHANNEL_LETTER_FRONT_LIT',
      (p_payload->>'raceway')::boolean, upper(p_payload->>'faceColor'),
      v_actor_user_id, p_idempotency_key || ':spec', p_command_hash
    ) returning id into v_spec_id;
    insert into signage.placement_versions (
      organization_id, project_id, sign_id, anchor_x, anchor_y, width_ratio, width_inches,
      rotation_degrees, created_by_user_id, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id,
      (p_payload->>'anchorX')::numeric, (p_payload->>'anchorY')::numeric,
      (p_payload->>'widthRatio')::numeric,
      nullif(p_payload->>'widthInches', '')::numeric,
      (p_payload->>'rotationDegrees')::numeric,
      v_actor_user_id, p_idempotency_key || ':placement', p_command_hash
    ) returning id into v_placement_id;
    insert into signage.sign_concept_versions (
      organization_id, project_id, sign_id, photo_version_id, artwork_version_id,
      measurement_version_id, cleanup_version_id, sign_spec_version_id,
      placement_version_id, revision_kind, artwork_hash, accuracy,
      visual_adjustments, created_by_user_id, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_photo_id, v_artwork_id,
      v_measurement_id, v_cleanup_id, v_spec_id, v_placement_id, 'CREATE',
      v_artwork_hash, v_accuracy,
      jsonb_build_object('brightness', p_payload->'brightness', 'shadow', p_payload->'shadow', 'bloom', p_payload->'bloom'),
      v_actor_user_id, p_idempotency_key, p_command_hash
    ) returning id into v_concept_id;
    insert into signage.render_jobs (
      organization_id, project_id, sign_id, concept_version_id, status,
      started_at, provider_route_key, requested_by_user_id, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_concept_id, 'RUNNING',
      now(), 'deterministic.composite', v_actor_user_id,
      p_idempotency_key || ':render', p_command_hash
    ) returning id into v_render_job_id;
    return query select v_concept_id, false; return;
  end if;

  if p_command = 'REFINE_CONCEPT' then
    select concept.id, concept.command_hash into v_existing_id, v_existing_hash
    from signage.sign_concept_versions as concept
    where concept.organization_id = v_organization_id and concept.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    insert into signage.sign_concept_versions (
      organization_id, project_id, sign_id, photo_version_id, artwork_version_id,
      measurement_version_id, cleanup_version_id, sign_spec_version_id,
      placement_version_id, source_concept_version_id, revision_kind,
      artwork_hash, accuracy, visual_adjustments, created_by_user_id,
      idempotency_key, command_hash
    ) select
      source.organization_id, source.project_id, source.sign_id,
      source.photo_version_id, source.artwork_version_id,
      source.measurement_version_id, source.cleanup_version_id,
      source.sign_spec_version_id, source.placement_version_id, source.id,
      'REFINE', source.artwork_hash, source.accuracy,
      jsonb_build_object('brightness', p_payload->'brightness', 'shadow', p_payload->'shadow', 'bloom', p_payload->'bloom'),
      v_actor_user_id, p_idempotency_key, p_command_hash
    from signage.sign_concept_versions as source
    where source.organization_id = v_organization_id and source.project_id = p_project_id
      and source.sign_id = p_sign_id and source.id = (p_payload->>'sourceConceptVersionId')::bigint
    returning id into v_concept_id;
    if v_concept_id is null then raise exception using errcode = '23503', message = 'CONCEPT_VERSION_NOT_FOUND'; end if;
    insert into signage.render_jobs (
      organization_id, project_id, sign_id, concept_version_id, status,
      started_at, provider_route_key, requested_by_user_id, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_concept_id, 'RUNNING',
      now(), 'deterministic.composite', v_actor_user_id,
      p_idempotency_key || ':render', p_command_hash
    );
    return query select v_concept_id, false; return;
  end if;

  if p_command = 'RECORD_RENDER_ASSET' then
    select asset.id, asset.content_hash into v_existing_id, v_existing_hash
    from signage.render_assets as asset
    where asset.organization_id = v_organization_id
      and asset.render_job_id = (p_payload->>'renderJobId')::bigint
      and asset.asset_kind = p_payload->>'assetKind';
    if v_existing_id is not null then
      if v_existing_hash <> p_payload->>'assetHash' then raise exception using errcode = '23505', message = 'RENDER_ASSET_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    perform 1 from storage.objects as object
    where object.bucket_id = 'project-assets' and object.name = p_payload->>'objectPath';
    if not found then raise exception using errcode = '23503', message = 'PROJECT_ASSET_NOT_FOUND'; end if;
    insert into signage.render_assets (
      organization_id, project_id, sign_id, render_job_id, concept_version_id,
      asset_kind, storage_object_name, content_hash, mime_type
    ) values (
      v_organization_id, p_project_id, p_sign_id,
      (p_payload->>'renderJobId')::bigint, (p_payload->>'conceptVersionId')::bigint,
      p_payload->>'assetKind', p_payload->>'objectPath', p_payload->>'assetHash',
      p_payload->>'contentType'
    ) returning id into v_existing_id;
    select case
      when concept.accuracy = 'FIELD_CALIBRATED'
        and count(*) filter (where asset.asset_kind in ('DAY', 'NIGHT', 'DIMENSIONS')) = 3 then 'SUCCEEDED'
      when concept.accuracy <> 'FIELD_CALIBRATED'
        and count(*) filter (where asset.asset_kind in ('DAY', 'NIGHT')) = 2 then 'SUCCEEDED'
      else 'QA_PENDING' end
    into v_status
    from signage.render_assets as asset
    join signage.sign_concept_versions as concept
      on concept.organization_id = asset.organization_id and concept.id = asset.concept_version_id
    where asset.organization_id = v_organization_id and asset.render_job_id = (p_payload->>'renderJobId')::bigint
    group by concept.accuracy;
    update signage.render_jobs set status = v_status,
      completed_at = case when v_status = 'SUCCEEDED' then now() else null end
    where organization_id = v_organization_id and id = (p_payload->>'renderJobId')::bigint;
    return query select v_existing_id, false; return;
  end if;

  if p_command = 'ACCEPT_CONCEPT' or p_command = 'REVISE_CONCEPT' then
    select decision.id, decision.command_hash into v_existing_id, v_existing_hash
    from signage.concept_decisions as decision
    where decision.organization_id = v_organization_id and decision.idempotency_key = p_idempotency_key;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    v_concept_id := (p_payload->>'conceptVersionId')::bigint;
    select concept.accuracy into v_accuracy
    from signage.sign_concept_versions as concept
    where concept.organization_id = v_organization_id and concept.project_id = p_project_id
      and concept.sign_id = p_sign_id and concept.id = v_concept_id;
    if v_accuracy is null then raise exception using errcode = '23503', message = 'CONCEPT_VERSION_NOT_FOUND'; end if;
    if p_command = 'ACCEPT_CONCEPT' then
      perform 1 from signage.render_jobs as render
      where render.organization_id = v_organization_id and render.project_id = p_project_id
        and render.sign_id = p_sign_id and render.concept_version_id = v_concept_id
        and render.status = 'SUCCEEDED';
      if not found then raise exception using errcode = '23514', message = 'RENDER_QA_REQUIRED'; end if;
    end if;
    select decision.id, decision.command_hash into v_existing_id, v_existing_hash
    from signage.concept_decisions as decision
    where decision.organization_id = v_organization_id
      and decision.concept_version_id = v_concept_id
      and decision.decision = case when p_command = 'ACCEPT_CONCEPT' then 'ACCEPTED' else 'REVISE' end;
    if v_existing_id is not null then
      if v_existing_hash <> p_command_hash then raise exception using errcode = '23505', message = 'CONCEPT_DECISION_CONFLICT'; end if;
      return query select v_existing_id, true; return;
    end if;
    insert into signage.concept_decisions (
      organization_id, project_id, sign_id, concept_version_id, decision,
      actor_user_id, note, idempotency_key, command_hash
    ) values (
      v_organization_id, p_project_id, p_sign_id, v_concept_id,
      case when p_command = 'ACCEPT_CONCEPT' then 'ACCEPTED' else 'REVISE' end,
      v_actor_user_id, coalesce(p_payload->>'note', ''), p_idempotency_key, p_command_hash
    ) returning id into v_existing_id;
    if p_command = 'ACCEPT_CONCEPT' then
      insert into app.project_stage_events (
        organization_id, project_id, milestone, actor_user_id, trace_id, metadata
      ) values (
        v_organization_id, p_project_id, 'concept_selected', v_actor_user_id,
        p_trace_id, jsonb_build_object(
          'conceptVersionId', v_concept_id::text,
          'conceptName', 'Concept v' || v_concept_id::text,
          'signId', p_sign_id::text,
          'accuracy', v_accuracy,
          'pricingReady', v_accuracy = 'FIELD_CALIBRATED'
        )
      );
      update app.projects
      set current_milestone = case
          when current_milestone in ('details_complete', 'codes_ready', 'survey_complete')
            then 'concept_selected' else current_milestone end,
        version = version + 1,
        updated_at = now()
      where organization_id = v_organization_id and id = p_project_id;
    end if;
    return query select v_existing_id, false; return;
  end if;

  raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_UNSUPPORTED';
end;
$$;

create function api.apply_mockup_command(
  p_project_id bigint,
  p_sign_id bigint,
  p_command text,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (artifact_id bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_mockup_command(
    p_project_id, p_sign_id, p_command, p_payload,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.project_mockup_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_result jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  select jsonb_build_object(
    'projectId', p_project_id::text,
    'organizationId', v_organization_id::text,
    'signs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sign.id::text,
        'name', sign.name,
        'photos', coalesce((select jsonb_agg(jsonb_build_object(
          'id', photo.id::text, 'content_hash', photo.content_hash,
          'mime_type', photo.mime_type, 'width_pixels', photo.width_pixels,
          'height_pixels', photo.height_pixels, 'captured_at', photo.captured_at,
          'created_at', photo.created_at
        ) order by photo.created_at desc)
          from signage.photo_versions as photo where photo.organization_id = v_organization_id
            and photo.project_id = p_project_id and photo.sign_id = sign.id), '[]'::jsonb),
        'measurements', coalesce((select jsonb_agg(jsonb_build_object(
          'id', measurement.id::text, 'photo_version_id', measurement.photo_version_id::text,
          'accuracy', measurement.accuracy, 'pixels_per_inch', measurement.pixels_per_inch,
          'real_length_inches', measurement.real_length_inches,
          'verification_error_percent', measurement.verification_error_percent,
          'created_at', measurement.created_at
        ) order by measurement.created_at desc)
          from signage.measurement_versions as measurement where measurement.organization_id = v_organization_id
            and measurement.project_id = p_project_id and measurement.sign_id = sign.id), '[]'::jsonb),
        'artworks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', artwork.id::text, 'content_hash', artwork.content_hash,
          'mime_type', artwork.mime_type, 'width_pixels', artwork.width_pixels,
          'height_pixels', artwork.height_pixels, 'created_at', artwork.created_at
        ) order by artwork.created_at desc)
          from signage.artwork_versions as artwork where artwork.organization_id = v_organization_id
            and artwork.project_id = p_project_id and artwork.sign_id = sign.id), '[]'::jsonb),
        'cleanups', coalesce((select jsonb_agg(jsonb_build_object(
          'id', cleanup.id::text, 'status', cleanup.status,
          'clean_plate_hash', cleanup.clean_plate_hash, 'created_at', cleanup.created_at
        ) order by cleanup.created_at desc)
          from signage.cleanup_versions as cleanup where cleanup.organization_id = v_organization_id
            and cleanup.project_id = p_project_id and cleanup.sign_id = sign.id), '[]'::jsonb),
        'concepts', coalesce((select jsonb_agg(
          jsonb_build_object(
            'id', concept.id::text, 'photo_version_id', concept.photo_version_id::text,
            'artwork_version_id', concept.artwork_version_id::text,
            'measurement_version_id', concept.measurement_version_id::text,
            'artwork_hash', concept.artwork_hash, 'accuracy', concept.accuracy,
            'visual_adjustments', concept.visual_adjustments, 'created_at', concept.created_at,
            'signSpec', jsonb_build_object(
              'sign_type', spec.sign_type, 'raceway', spec.raceway, 'face_color', spec.face_color
            ),
            'placement', jsonb_build_object(
              'anchor_x', placement.anchor_x, 'anchor_y', placement.anchor_y,
              'width_ratio', placement.width_ratio, 'width_inches', placement.width_inches,
              'rotation_degrees', placement.rotation_degrees
            ),
            'renderJobs', coalesce((select jsonb_agg(
              jsonb_build_object(
                'id', render.id::text, 'status', render.status,
                'assets', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', asset.id::text, 'asset_kind', asset.asset_kind,
                  'content_hash', asset.content_hash, 'mime_type', asset.mime_type,
                  'width_pixels', null, 'height_pixels', null, 'created_at', asset.created_at
                ) order by asset.id)
                  from signage.render_assets as asset
                  where asset.organization_id = v_organization_id and asset.render_job_id = render.id), '[]'::jsonb)
              ) order by render.created_at desc)
              from signage.render_jobs as render
              where render.organization_id = v_organization_id and render.concept_version_id = concept.id), '[]'::jsonb),
            'decision', (select jsonb_build_object('decision', decision.decision, 'note', decision.note, 'created_at', decision.created_at)
              from signage.concept_decisions as decision
              where decision.organization_id = v_organization_id and decision.concept_version_id = concept.id)
          ) order by concept.created_at desc)
          from signage.sign_concept_versions as concept
          join signage.sign_spec_versions as spec on spec.organization_id = concept.organization_id and spec.id = concept.sign_spec_version_id
          join signage.placement_versions as placement on placement.organization_id = concept.organization_id and placement.id = concept.placement_version_id
          where concept.organization_id = v_organization_id and concept.project_id = p_project_id
            and concept.sign_id = sign.id), '[]'::jsonb)
      ) order by sign.id)
      from signage.signs as sign
      where sign.organization_id = v_organization_id and sign.project_id = p_project_id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function private.authenticated_apply_mockup_command(
  bigint, bigint, text, jsonb, text, text, text
) from public, anon, service_role;

revoke all on function api.apply_mockup_command(
  bigint, bigint, text, jsonb, text, text, text
) from public, anon, service_role;
grant execute on function api.apply_mockup_command(
  bigint, bigint, text, jsonb, text, text, text
) to authenticated;

revoke all on function api.project_mockup_workspace(uuid, bigint)
from public, anon, service_role;
grant execute on function api.project_mockup_workspace(uuid, bigint)
to authenticated;
