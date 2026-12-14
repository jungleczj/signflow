-- source: supabase/schemas/197_mockup_card_specification_archive.sql
-- Freeze trusted calibration when a generation is created. Geometry and sizes
-- remain deterministic and are never inferred by the image model.
-- Refine inherits its parent's frozen scale instead of rereading a later calibration.
create or replace function private.mockup_confirmed_scale(p_org bigint,p_project bigint,p_sign bigint,p_photo bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare photo signage.photo_versions%rowtype; result jsonb; w numeric; h numeric; a text;
begin
 select * into photo from signage.photo_versions where organization_id=p_org and project_id=p_project and sign_id=p_sign and id=p_photo;
 if not found then return null;end if;
 with latest as (
  select distinct on (e.measurement_key) e.* from signage.survey_photo_measurement_events e
  where e.organization_id=p_org and e.project_id=p_project
   and e.original_photo_version_id=coalesce(photo.source_survey_photo_version_id,photo.id)
  order by e.measurement_key,e.id desc
 ), valid as (
  select e.* from latest e where e.action='SAVE' and e.assigned_sign_id=p_sign
   and e.pixels_per_inch>0 and e.real_length_inches>0
   and e.processing_version_id is not distinct from (
    select s.current_processing_version_id from signage.survey_photo_states s
    where s.organization_id=p_org and s.project_id=p_project
     and s.original_photo_version_id=coalesce(photo.source_survey_photo_version_id,photo.id))
 ) select
  (select pixels_per_inch from valid order by (dimension_kind='WIDTH') desc nulls last,core_measurement desc nulls last,id desc limit 1),
  (select pixels_per_inch from valid order by (dimension_kind='HEIGHT') desc nulls last,core_measurement desc nulls last,id desc limit 1)
 into w,h;
 if w is not null or h is not null then a:='CALIBRATION_REVIEW_REQUIRED';
 elsif photo.source_survey_photo_version_id is null and not exists(
  select 1 from signage.survey_photo_measurement_events e where e.organization_id=p_org
   and e.project_id=p_project and e.original_photo_version_id=photo.id) then
  select m.pixels_per_inch,m.pixels_per_inch,m.accuracy into w,h,a from signage.measurement_versions m
  where m.organization_id=p_org and m.project_id=p_project and m.sign_id=p_sign and m.photo_version_id=p_photo
   and m.pixels_per_inch>0 and m.real_length_inches>0 and m.accuracy in ('FIELD_CALIBRATED','CALIBRATION_REVIEW_REQUIRED')
  order by m.created_at desc,m.id desc limit 1;
 end if;
 return jsonb_build_object('widthPpi',coalesce(w,h),'heightPpi',coalesce(h,w),'accuracy',coalesce(a,'VISUAL_ONLY'));
end;
$$;
revoke all on function private.mockup_confirmed_scale(bigint,bigint,bigint,bigint) from public,anon,authenticated,service_role;

do $archive_scale$ declare body text; old text; begin
 body:=pg_get_functiondef('private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)'::regprocedure);
 old:='p_manifest,p_day_prompt,p_night_prompt,p_trace_id';
 if position(old in body)=0 then raise exception 'MOCKUP_SCALE_START_BASELINE_MISMATCH';end if;
 execute replace(body,old,'(p_manifest-''confirmedScale'')||jsonb_build_object(''deliveryPolicy'',''BROWSER_REFINE_V1'',''confirmedScale'',case when p_manifest ? ''refinement'' then coalesce(nullif(p_manifest->''confirmedScale'',''null''::jsonb),private.mockup_confirmed_scale(v_org,p_project_id,p_sign_id,p_photo_version_id)) else private.mockup_confirmed_scale(v_org,p_project_id,p_sign_id,p_photo_version_id) end),p_day_prompt,p_night_prompt,p_trace_id');
 body:=pg_get_functiondef('private.claim_mockup_generation(bigint)'::regprocedure);
 old:='''spec'',v_job.manifest->''spec'',''placement'',v_job.manifest->''placement'',';
 if position(old in body)=0 then raise exception 'MOCKUP_SCALE_CLAIM_BASELINE_MISMATCH';end if;
 execute replace(body,old,'''parallelViews'',v_job.manifest->>''deliveryPolicy''=''BROWSER_REFINE_V1'',''confirmedScale'',v_job.manifest->''confirmedScale'','||old);
end;$archive_scale$;

CREATE OR REPLACE FUNCTION private.read_mockup_generation(p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_org bigint; v_job signage.mockup_generation_jobs%rowtype;
  v_card_text_lines jsonb;
  v_card_text_artwork_version_ids jsonb;
  v_candidate signage.mockup_generation_attempts%rowtype;
  v_timeout_day jsonb; v_timeout_night jsonb;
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
    if v_job.status = 'QUEUED' and ((v_job.ready_at is null and v_job.created_at < now() - interval '2 minutes') or (v_job.ready_at is not null and v_job.ready_at <= now() - interval '5 minutes')) then
      update signage.mockup_generation_jobs set status = 'FAILED',
        error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
    if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '5 minutes' then
      -- A worker may disappear after saving pixels but before its completion
      -- RPC. Keep those pixels visible through terminal readback and reload;
      -- this never approves them or changes unknown attempt usage.
      v_candidate:=private.select_mockup_generation_attempt(v_job.id);
      if v_job.manifest ? 'refinement' then
        v_timeout_day:=nullif(v_job.manifest#>'{refinement,currentDay}','null'::jsonb);
        v_timeout_night:=nullif(v_job.manifest#>'{refinement,currentNight}','null'::jsonb);
      else
        v_timeout_day:=coalesce(v_candidate.day_result,v_candidate.candidate_day);
        v_timeout_night:=coalesce(v_candidate.night_result,v_candidate.candidate_night);
      end if;
      update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
        day_result=v_timeout_day,night_result=v_timeout_night,
        selected_attempt_no=v_candidate.attempt_no,
        error_code = case when v_job.manifest ? 'refinement' then 'MOCKUP_REFINEMENT_UNCHANGED'
          when v_timeout_day is not null or v_timeout_night is not null then 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'
          else 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS' end, completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
  elsif p_sign_id is not null and p_photo_version_id is not null then
    select job.* into v_job from signage.mockup_generation_jobs job
    where job.organization_id=v_org and job.project_id=p_project_id
      and job.sign_id=p_sign_id and job.photo_version_id=p_photo_version_id
      and (job.status='SUCCEEDED' or (job.status='MANUAL_REVIEW'
        and job.error_code in ('MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED','MOCKUP_REFINEMENT_UNCHANGED')))
      and (job.day_result is not null or job.night_result is not null)
      and private.mockup_generation_source_is_current(v_org,p_project_id,p_sign_id,p_photo_version_id,job.cleanup_version_id)
      and private.mockup_artwork_is_active_for_photo(v_org,p_project_id,p_sign_id,p_photo_version_id,job.artwork_version_id)
    order by job.created_at desc,job.id desc limit 1;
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
    'canResume',v_job.status='QUEUED' and v_job.ready_at is not null,
    'preview',private.read_mockup_generation_preview(p_project_id,v_job.id),
    'dayHash', v_job.day_result->>'hash',
    'nightHash', v_job.night_result->>'hash',
    'placement', v_job.manifest->'placement',
    'spec', v_job.manifest->'spec',
    'nightView', v_job.manifest->'nightView',
    'artworkVersionId', v_job.artwork_version_id::text,

    'renderedArtworkVersionIds', case
      when v_job.status not in ('SUCCEEDED','MANUAL_REVIEW') then null
      when jsonb_typeof(v_job.day_result->'cardLayers') = 'array' then (
        select coalesce(jsonb_agg(distinct layer->>'artworkVersionId'
          order by layer->>'artworkVersionId'), '[]'::jsonb)
        from jsonb_array_elements(v_job.day_result->'cardLayers') as layer
        where layer->>'kind' = 'artwork'
          and jsonb_typeof(layer->'artworkVersionId') = 'string'
          and (layer->>'artworkVersionId') ~ '^[1-9][0-9]{0,18}$'
      )
      when jsonb_typeof(v_job.manifest#>'{spec,composition}') = 'object' then (
        select coalesce(jsonb_agg(distinct element->>'artworkVersionId'
          order by element->>'artworkVersionId'), '[]'::jsonb)
        from jsonb_array_elements(case
          when jsonb_typeof(v_job.manifest#>'{spec,composition,artworkElements}') = 'array'
            then v_job.manifest#>'{spec,composition,artworkElements}'
          else '[]'::jsonb end) as element
        where jsonb_typeof(element->'artworkVersionId') = 'string'
          and (element->>'artworkVersionId') ~ '^[1-9][0-9]{0,18}$'
      )
      else jsonb_build_array(v_job.artwork_version_id::text)
    end,
    'renderedTextLineIds', case
      when v_job.status not in ('SUCCEEDED','MANUAL_REVIEW') then null
      when jsonb_typeof(v_job.day_result->'cardLayers') = 'array' then (
        select coalesce(jsonb_agg(distinct layer->>'id'
          order by layer->>'id'), '[]'::jsonb)
        from jsonb_array_elements(v_job.day_result->'cardLayers') as layer
        where layer->>'kind' = 'text'
          and jsonb_typeof(layer->'id') = 'string'
          and (layer->>'id') ~ '^[A-Za-z0-9._:-]{1,100}$'
      )
      when jsonb_typeof(v_job.manifest#>'{spec,composition}') = 'object' then (
        select coalesce(jsonb_agg(distinct line->>'id'
          order by line->>'id'), '[]'::jsonb)
        from jsonb_array_elements(case
          when jsonb_typeof(v_job.manifest#>'{spec,composition,textLines}') = 'array'
            then v_job.manifest#>'{spec,composition,textLines}'
          else '[]'::jsonb end) as line
        where jsonb_typeof(line->'id') = 'string'
          and (line->>'id') ~ '^[A-Za-z0-9._:-]{1,100}$'
      )
      else '[]'::jsonb
    end,
    'canResume', v_job.status = 'QUEUED' and v_job.actor_user_id = auth.uid()
      and v_job.ready_at <= now() - interval '5 seconds' and v_job.lease_token is null
      and v_job.ready_at > now() - interval '5 minutes'
      and not exists (select 1 from signage.mockup_generation_attempts as prior
        where prior.organization_id = v_org and prior.job_id = v_job.id and prior.state = 'CALL_STARTED'),
    'canRefine',v_job.status in ('SUCCEEDED','MANUAL_REVIEW')
 and (v_job.day_result is not null or v_job.night_result is not null)
 and not exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=v_org
  and newer.project_id=v_job.project_id and newer.sign_id=v_job.sign_id
  and newer.photo_version_id=v_job.photo_version_id and newer.id>v_job.id),
 'refinementRequired',private.mockup_refinement_required(v_job.id),
 'autoRefine',private.mockup_auto_refinement_available(v_job.id,auth.uid()),
 'cardElements',case when jsonb_typeof(v_job.day_result->'cardLayers')='array' then (
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('kind',layer->'kind','id',layer->'id',
   'artworkVersionId',layer->'artworkVersionId','spec',layer->'spec','placement',layer->'placement',
   'confirmedDimensions',layer->'confirmedDimensions')) order by ordinal),'[]'::jsonb)
  from jsonb_array_elements(v_job.day_result->'cardLayers') with ordinality layers(layer,ordinal)
 ) else null end,
 'errorCode', v_job.error_code
  ) || case when v_card_text_lines is not null then
    jsonb_build_object(
      'cardTextLines', v_card_text_lines,
      'cardTextArtworkVersionIds', v_card_text_artwork_version_ids
    ) else '{}'::jsonb end;
end;
$function$;
