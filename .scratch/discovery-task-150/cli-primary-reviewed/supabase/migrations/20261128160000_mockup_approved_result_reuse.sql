-- source: supabase/schemas/130_mockup_approved_result_reuse.sql
-- Reuse only the current, independently approved result for an identical
-- frozen generation request. A new click may have a different idempotency key;
-- semantic inputs, not that key, determine whether its image can be reused.
do $approved_result_reuse$
declare
  v_function regprocedure;
  v_source text;
  v_definition text;
  v_anchor text;
  v_replacement text;
begin
  v_function := to_regprocedure('private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)');
  if v_function is null then
    raise exception using errcode='P0001',message='MOCKUP_REUSE_FUNCTION_MISSING';
  end if;
  select p.prosrc into v_source from pg_catalog.pg_proc as p
    where p.oid=v_function::oid;
  if v_source is null or md5(v_source) <> 'ee79cc25aadf157f83938d73bd43eb3d' then
    raise exception using errcode='P0001',message='MOCKUP_REUSE_BASELINE_MISMATCH';
  end if;
  v_definition := pg_catalog.pg_get_functiondef(v_function::oid);
  v_anchor := 'perform 1 from private.ai_model_registry where route_key = ''image.mockup.generate''';
  if (length(v_definition)-length(replace(v_definition,v_anchor,'')))
      / length(v_anchor) <> 1 then
    raise exception using errcode='P0001',message='MOCKUP_REUSE_ANCHOR_MISMATCH';
  end if;
  v_replacement := $reuse$
  -- The existing transaction already locked this photo, checked the actor,
  -- and verified the current photo, Cleanup and Artwork before this point.
  select job.* into v_job
  from signage.mockup_generation_current as current_pointer
  join signage.mockup_generation_jobs as job
    on job.organization_id=current_pointer.organization_id
      and job.id=current_pointer.job_id
  join signage.mockup_generation_attempts as attempt
    on attempt.organization_id=job.organization_id
      and attempt.job_id=job.id
      and attempt.attempt_no=job.selected_attempt_no
  where current_pointer.organization_id=v_org
    and current_pointer.project_id=p_project_id
    and current_pointer.sign_id=p_sign_id
    and current_pointer.photo_version_id=p_photo_version_id
    and job.status='SUCCEEDED'
    and job.selected_attempt_no is not null
    and job.cleanup_version_id is not distinct from p_cleanup_version_id
    and job.artwork_version_id=p_artwork_version_id
    and job.manifest=p_manifest
    and job.day_prompt=p_day_prompt
    and job.night_prompt is not distinct from p_night_prompt
    and job.prompt_version=p_prompt_version
    and job.day_result is not null
    and ((p_night_prompt is null and job.night_result is null)
      or (p_night_prompt is not null and job.night_result is not null))
    and attempt.state='REVIEWED'
    and attempt.review->>'verdict'='PASS'
    and attempt.review->'checks'=jsonb_build_object(
      'artworkIdentity','PASS','oldSignRemoved','PASS',
      'dayLightsOff','PASS','nightSignPresent','PASS',
      'sceneConsistency','PASS','returnAppearance','PASS');
  if found then
    return jsonb_build_object('id',v_job.id::text,
      'organizationId',v_org::text,'status','SUCCEEDED','replayed',true);
  end if;
  $reuse$ || v_anchor;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$approved_result_reuse$;
