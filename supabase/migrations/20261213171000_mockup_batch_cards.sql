-- source: supabase/schemas/196_mockup_batch_cards.sql
-- Card selection is photo scoped; batch carries only pending 2D composition, never an imaginary batch layer.
create or replace function private.require_mockup_card_parent(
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
    or coalesce(p_card->>'kind', '') not in ('artwork','text','batch')
    or (p_card->>'kind' = 'artwork' and (p_card->>'id') !~ '^[1-9][0-9]{0,18}$')
    or (p_card->>'kind'='batch' and p_card->>'id'<>'all')
    or (p_card->>'kind' = 'text' and (p_card->>'id') !~ '^[A-Za-z0-9._:-]{1,100}$')
    or jsonb_typeof(p_card->'expectedCurrentJobId') not in ('string','null')
    or (jsonb_typeof(p_card->'expectedCurrentJobId') = 'string'
      and (p_card->>'expectedCurrentJobId') !~ '^[1-9][0-9]{0,18}$') then
    raise exception using errcode = '22023', message = 'MOCKUP_CARD_UPDATE_INVALID';
  end if;

  select job.* into v_parent from signage.mockup_generation_jobs job
  where job.organization_id=p_org and job.project_id=p_project and job.sign_id=p_sign
    and job.photo_version_id=p_photo and job.cleanup_version_id is not distinct from p_cleanup
    and (job.status='SUCCEEDED' or (job.status='MANUAL_REVIEW'
      and job.error_code in ('MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED','MOCKUP_REFINEMENT_UNCHANGED')))
    and job.day_result is not null
    and (job.night_prompt is null or job.night_result is not null)
    and private.mockup_generation_source_is_current(p_org,p_project,p_sign,p_photo,p_cleanup)
    and private.mockup_artwork_is_active_for_photo(p_org,p_project,p_sign,p_photo,job.artwork_version_id)
  order by job.created_at desc,job.id desc limit 1;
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

create or replace function private.require_mockup_card_result_layers(p_card jsonb,p_artwork_version_id bigint,p_result jsonb,p_composition jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare target record; layers jsonb:=p_result->'cardLayers'; total integer:=0;
begin
 if p_card->>'kind'<>'batch' then
  perform private.require_mockup_card_result_layers(p_card,p_artwork_version_id,p_result);return;
 end if;
 if jsonb_typeof(layers) is distinct from 'array' or jsonb_typeof(p_composition) is distinct from 'object' then
  raise exception using errcode='22023',message='MOCKUP_CARD_RESULT_INVALID';end if;
 for target in select 'text' as kind,item->>'id' as id from jsonb_array_elements(coalesce(p_composition->'textLines','[]'::jsonb)) item
  union all select 'artwork',item->>'artworkVersionId' from jsonb_array_elements(coalesce(p_composition->'artworkElements','[]'::jsonb)) item loop
  total:=total+1;
  if (select count(*) from jsonb_array_elements(layers) layer where layer->>'kind'=target.kind and layer->>'id'=target.id)<>1 then
   raise exception using errcode='22023',message='MOCKUP_CARD_RESULT_INVALID';end if;
 end loop;
 if total<1 or total>40 then raise exception using errcode='22023',message='MOCKUP_CARD_RESULT_INVALID';end if;
end;
$$;
revoke all on function private.require_mockup_card_result_layers(jsonb,bigint,jsonb,jsonb) from public,anon,authenticated,service_role;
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
      and status = 'RUNNING' and started_at < now() - interval '5 minutes';
  -- Reconcile any attempt left CALL_STARTED by a job that already went terminal
  -- (e.g. the timeout above). Without this, the MANUAL_REVIEW guard below, or
  -- the CALL_STARTED guard inside prepare, deadlocks the photo forever.
  perform private.reconcile_orphaned_mockup_attempts(
    v_org, p_project_id, p_sign_id, p_photo_version_id);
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
  -- reconciled. When the ambiguous job never produced any result (no DAY and no
  -- NIGHT), there is nothing left to reconcile, so release it to FAILED instead
  -- of deadlocking the photo.
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status = 'MANUAL_REVIEW'
    and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS'
    and day_result is null and night_result is null;
  if found then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_PAID_SUBMISSION_LOST', completed_at = now()
      where organization_id = v_org and project_id = p_project_id
        and sign_id = p_sign_id and photo_version_id = p_photo_version_id
        and status = 'MANUAL_REVIEW'
        and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS'
        and day_result is null and night_result is null;
  end if;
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
    if p_manifest->'cardUpdate'->>'kind'='batch' and (
      p_manifest#>>'{cardUpdate,id}'<>'all' or jsonb_typeof(p_manifest#>'{spec,composition}') is distinct from 'object'
      or coalesce(jsonb_array_length(p_manifest#>'{spec,composition,textLines}'),0)+coalesce(jsonb_array_length(p_manifest#>'{spec,composition,artworkElements}'),0)<1
    ) then raise exception using errcode='22023',message='MOCKUP_CARD_UPDATE_INVALID';end if;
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

do $batch_result$ declare body text; old text; newer text; begin
 body:=pg_get_functiondef('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)'::regprocedure);
 foreach old in array array['v_job.manifest->''cardUpdate'',v_job.artwork_version_id,p_day',
   'v_job.manifest->''cardUpdate'',v_job.artwork_version_id,p_night'] loop
  if position(old in body)=0 then raise exception 'MOCKUP_BATCH_COMPLETION_BASELINE_MISMATCH';end if;
  newer:=old||',v_job.manifest#>''{spec,composition}''';body:=replace(body,old,newer);
 end loop;
 execute body;
end;$batch_result$;
