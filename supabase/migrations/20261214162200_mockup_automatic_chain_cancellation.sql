-- source: supabase/schemas/203_mockup_automatic_chain_cancellation.sql
-- Reuse the existing authenticated cancellation command for an automatic child.
-- The candidate being kept is the exact frozen DAY/NIGHT pair shown before it.
do $automatic_chain_cancellation$
declare body text; old text;
begin
 body:=pg_get_functiondef('api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text)'::regprocedure);
 old:='if j.manifest?''refinement'' or not private.mockup_generation_source_is_current';
 if position(old in body)=0 then raise exception 'MOCKUP_CHAIN_CANCEL_BASELINE_MISMATCH';end if;
 execute replace(body,old,$branch$if j.manifest?'refinement' then
    if j.manifest#>>'{refinement,trigger}' is distinct from 'AUTOMATIC'
      or not private.mockup_generation_source_is_current(v_org,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
      or not private.mockup_artwork_is_active_for_photo(v_org,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
      or exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=v_org
        and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id)
      or coalesce(j.manifest#>>'{refinement,currentDay,hash}','') !~ '^[a-f0-9]{64}$'
      or (j.night_prompt is not null and coalesce(j.manifest#>>'{refinement,currentNight,hash}','') !~ '^[a-f0-9]{64}$')
      or md5(coalesce(j.manifest#>>'{refinement,currentDay,hash}','')||':'||coalesce(j.manifest#>>'{refinement,currentNight,hash}',''))<>p_candidate_id then
      raise exception using errcode='40001',message='MOCKUP_SOURCE_STALE';end if;
    if not replay then
      update signage.mockup_generation_jobs set cancellation_request=jsonb_build_object(
        'candidateId',p_candidate_id,'attemptNo',1,'idempotencyKey',p_idempotency_key,'requestedAt',now(),'keepRefinementParent',true)
        where organization_id=v_org and project_id=p_project_id and id=j.id and actor_user_id=p_actor_user_id;
      insert into private.project_audit_events(organization_id,project_id,actor_user_id,action,before_state,after_state,trace_id)
        values(v_org,j.project_id,p_actor_user_id,'MOCKUP_CANCEL_REQUESTED',null,
          jsonb_build_object('jobId',j.id::text,'keepRefinementParent',true),p_trace_id);
    end if;
    if j.status='QUEUED' then
      update signage.mockup_generation_jobs set status='MANUAL_REVIEW',completed_at=now(),
        day_result=nullif(j.manifest#>'{refinement,currentDay}','null'::jsonb),
        night_result=nullif(j.manifest#>'{refinement,currentNight}','null'::jsonb),
        error_code='MOCKUP_REFINEMENT_UNCHANGED'
        where organization_id=v_org and project_id=p_project_id and id=j.id;
      return jsonb_build_object('id',j.id::text,'status','MANUAL_REVIEW','replayed',replay);
    end if;
    -- An already submitted provider request can finish its review. Publication
    -- keeps the parent pair and eligibility stops the next automatic request.
    return jsonb_build_object('id',j.id::text,'status',j.status,'replayed',replay);
  end if;
  if not private.mockup_generation_source_is_current$branch$);

 body:=pg_get_functiondef('private.publish_mockup_refinement(bigint,uuid,text)'::regprocedure);
 old:='if a.state=''REVIEWED'' and private.mockup_review_shape(a.review)';
 if position(old in body)=0 then raise exception 'MOCKUP_CHAIN_PUBLISH_BASELINE_MISMATCH';end if;
 execute replace(body,old,'if j.cancellation_request is null and a.state=''REVIEWED'' and private.mockup_review_shape(a.review)');

 body:=pg_get_functiondef('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)'::regprocedure);
 old:='if v_job.cancellation_request is not null and p_status<>''SUCCEEDED'' then';
 if position(old in body)=0 then raise exception 'MOCKUP_CHAIN_COMPLETE_BASELINE_MISMATCH';end if;
 execute replace(body,old,'if v_job.cancellation_request is not null and p_status<>''SUCCEEDED'' and not (v_job.manifest ? ''refinement'') then');
end;
$automatic_chain_cancellation$;
