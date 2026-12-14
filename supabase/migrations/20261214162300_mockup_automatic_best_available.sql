-- source: supabase/schemas/204_mockup_automatic_best_available.sql
-- After exactly three automatic edits, display the best saved complete pair.
-- This selection is still MANUAL_REVIEW; it never creates an accepted pointer.
create function private.mockup_available_candidate_rank(p_candidate jsonb,p_night boolean)
returns numeric[] language sql immutable set search_path='' as $$
 select array[
  case when private.mockup_review_shape(p_candidate->'review')
    and p_candidate#>>'{review,verdict}'='PASS'
    and (p_candidate#>>'{review,confidence}')::numeric>=0.95
    and p_candidate#>>'{qa,DAY}'='true'
    and (not p_night or p_candidate#>>'{qa,NIGHT}'='true') then 1 else 0 end,
  (case when p_candidate#>>'{qa,DAY}'='true' then 1 else 0 end
    +case when p_night and p_candidate#>>'{qa,NIGHT}'='true' then 1 else 0 end)::numeric,
  case when private.mockup_review_shape(p_candidate->'review') then
    (select count(*)::numeric from jsonb_each_text(p_candidate#>'{review,checks}') c where c.value='PASS') else 0 end,
  case when private.mockup_review_shape(p_candidate->'review') then
    -(select count(*)::numeric from jsonb_each_text(p_candidate#>'{review,checks}') c where c.value='FAIL') else -7 end,
  case when private.mockup_review_shape(p_candidate->'review')
    then (p_candidate#>>'{review,confidence}')::numeric else 0 end
 ]::numeric[];
$$;
revoke all on function private.mockup_available_candidate_rank(jsonb,boolean) from public,anon,authenticated,service_role;

create function private.best_mockup_automatic_chain_candidate(p_job_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype; cursor_job signage.mockup_generation_jobs%rowtype;
 parent_job signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
 candidate jsonb; best jsonb; depth integer:=0; candidate_rank numeric[]; best_rank numeric[];
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then
  raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';end if;
 select * into j from signage.mockup_generation_jobs where id=p_job_id;
 if not found or j.cancellation_request is not null then return null;end if;
 cursor_job:=j;
 loop
  for a in select * from signage.mockup_generation_attempts attempt
   where attempt.organization_id=j.organization_id and attempt.project_id=j.project_id
    and attempt.sign_id=j.sign_id and attempt.photo_version_id=j.photo_version_id
    and attempt.job_id=cursor_job.id and attempt.attempt_no between 1 and 3
    and attempt.state in ('REVIEWED','QA_FAILED') order by attempt.attempt_no asc loop
   candidate:=jsonb_build_object('day',coalesce(a.day_result,a.candidate_day),
    'night',coalesce(a.night_result,a.candidate_night),'review',a.review,'qa',a.candidate_qa,
    'sourceJobId',cursor_job.id::text,'attemptNo',a.attempt_no,
    'preserved',jsonb_build_object(
      'day',coalesce(cursor_job.manifest#>>'{refinement,required,day}'='false'
        and a.day_result->>'hash'=cursor_job.manifest#>>'{refinement,currentDay,hash}',false),
      'night',coalesce(cursor_job.manifest#>>'{refinement,required,night}'='false'
        and a.night_result->>'hash'=cursor_job.manifest#>>'{refinement,currentNight,hash}',false)),
    'qaFailure',coalesce(a.error_code,a.day_result->>'qaFailureCode',a.night_result->>'qaFailureCode'));
   if coalesce(candidate#>>'{day,hash}','') !~ '^[a-f0-9]{64}$'
     or (j.night_prompt is not null and coalesce(candidate#>>'{night,hash}','') !~ '^[a-f0-9]{64}$') then continue;end if;
   candidate_rank:=private.mockup_available_candidate_rank(candidate,j.night_prompt is not null);
   -- A tie retains the older complete pair. No random score or generated image
   -- can replace persisted review facts, source identity or deterministic QA.
   if best is null or candidate_rank>best_rank or (candidate_rank=best_rank
     and (candidate->>'sourceJobId')::bigint<(best->>'sourceJobId')::bigint) then
    best:=candidate;best_rank:=candidate_rank;
   end if;
  end loop;
  if not (cursor_job.manifest?'refinement') then
   if depth=3 and cursor_job.manifest->>'deliveryPolicy'='BROWSER_REFINE_V1' then return best;end if;
   return null;
  end if;
  if depth>=3 or cursor_job.manifest#>>'{refinement,trigger}' is distinct from 'AUTOMATIC'
    or coalesce(cursor_job.manifest#>>'{refinement,parentJobId}','') !~ '^[1-9][0-9]{0,17}$' then return null;end if;
  select * into parent_job from signage.mockup_generation_jobs
   where id=(cursor_job.manifest#>>'{refinement,parentJobId}')::bigint and id<cursor_job.id
    and organization_id=j.organization_id and project_id=j.project_id and sign_id=j.sign_id
    and photo_version_id=j.photo_version_id and cleanup_version_id is not distinct from j.cleanup_version_id
    and artwork_version_id=j.artwork_version_id and actor_user_id=j.actor_user_id;
  if not found or parent_job.cancellation_request is not null then return null;end if;
  cursor_job:=parent_job;depth:=depth+1;
 end loop;
end;
$$;
revoke all on function private.best_mockup_automatic_chain_candidate(bigint) from public,anon,authenticated,service_role;

do $automatic_best_available$
declare body text; old text;
begin
 body:=pg_get_functiondef('private.publish_mockup_refinement(bigint,uuid,text)'::regprocedure);
 old:='current_review jsonb; better boolean:=false;';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_PUBLISH_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'current_review jsonb; best_available jsonb; better boolean:=false;');
 -- A fully passing automatic edit can end the loading state even when an
 -- unqualified baseline had an optimistic confidence. Manual edits retain the
 -- stricter confidence comparison requested for paid replacement.
 old:='and private.mockup_review_shape(current_review)';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_REVIEW_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'and (private.mockup_review_shape(current_review) or j.manifest#>>''{refinement,trigger}''=''AUTOMATIC'')');
 old:='and (a.review->>''confidence'')::numeric > (current_review->>''confidence'')::numeric';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_CONFIDENCE_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'and (a.review->>''confidence'')::numeric>=0.95 and (j.manifest#>>''{refinement,trigger}''=''AUTOMATIC'' or (a.review->>''confidence'')::numeric > (current_review->>''confidence'')::numeric)');
 old:='perform private.complete_mockup_generation(j.id,p_lease_token,final_status,d,n,error,p_trace_id);';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_COMPLETE_BASELINE_MISMATCH';end if;
 body:=replace(body,old,$select$if not better and j.cancellation_request is null then
  best_available:=private.best_mockup_automatic_chain_candidate(j.id);
  if best_available is not null then
   d:=best_available->'day';n:=nullif(best_available->'night','null'::jsonb);
   error:='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED';
   update signage.mockup_generation_jobs set manifest=manifest||jsonb_build_object('automaticSelection',best_available)
    where id=j.id and organization_id=j.organization_id;
  end if;
 end if;
 perform private.complete_mockup_generation(j.id,p_lease_token,final_status,d,n,error,p_trace_id);$select$);
 old:='''selection'',case when better then ''BETTER'' else ''UNCHANGED'' end';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_SELECTION_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'''selection'',case when better then ''BETTER'' when best_available is not null then ''BEST_AVAILABLE'' else ''UNCHANGED'' end');
 execute body;

 body:=pg_get_functiondef('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)'::regprocedure);
 old:=$old$p_day:=nullif(v_job.manifest#>'{refinement,currentDay}','null'::jsonb);
    p_night:=nullif(v_job.manifest#>'{refinement,currentNight}','null'::jsonb);
    p_status:='MANUAL_REVIEW'; p_error_code:='MOCKUP_REFINEMENT_UNCHANGED';$old$;
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_PARENT_BASELINE_MISMATCH';end if;
 execute replace(body,old,$new$p_day:=nullif(coalesce(v_job.manifest#>'{automaticSelection,day}',v_job.manifest#>'{refinement,currentDay}'),'null'::jsonb);
    p_night:=nullif(coalesce(v_job.manifest#>'{automaticSelection,night}',v_job.manifest#>'{refinement,currentNight}'),'null'::jsonb);
    p_status:='MANUAL_REVIEW';p_error_code:=case when v_job.manifest?'automaticSelection'
      then 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' else 'MOCKUP_REFINEMENT_UNCHANGED' end;$new$);

 body:=pg_get_functiondef('private.mockup_refinement_required(bigint)'::regprocedure);
 old:='qa:=a.candidate_qa;';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_REQUIRED_BASELINE_MISMATCH';end if;
 execute replace(body,old,$selected$qa:=a.candidate_qa;
 if j.manifest?'automaticSelection' then
  r:=j.manifest#>'{automaticSelection,review}';qa:=j.manifest#>'{automaticSelection,qa}';
  if not private.mockup_review_shape(r) then
   return jsonb_build_object('day',j.day_result is null or not coalesce(
    j.manifest#>>'{automaticSelection,preserved,day}'='true' and qa->>'DAY'='true',false),
    'night',j.night_prompt is not null and (j.night_result is null or not coalesce(
    j.manifest#>>'{automaticSelection,preserved,night}'='true' and qa->>'NIGHT'='true',false)));
  end if;
 end if;$selected$);
 body:=pg_get_functiondef('private.mockup_refinement_required(bigint)'::regprocedure);
 old:=$old$or not(shared and r#>>'{checks,dayLightsOff}'='PASS')$old$;
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_DAY_BASELINE_MISMATCH';end if;
 body:=replace(body,old,$day$or (not coalesce(j.manifest#>>'{automaticSelection,preserved,day}'='true',false)
   and not(shared and r#>>'{checks,dayLightsOff}'='PASS'))$day$);
 old:=$old$or not(shared and r#>>'{checks,nightSignPresent}'='PASS')$old$;
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_NIGHT_BASELINE_MISMATCH';end if;
 execute replace(body,old,$night$or (not coalesce(j.manifest#>>'{automaticSelection,preserved,night}'='true',false)
   and not(shared and r#>>'{checks,nightSignPresent}'='PASS'))$night$);

 body:=pg_get_functiondef('private.start_mockup_refinement_with_trigger(bigint,uuid,bigint,text,text,text,text,text)'::regprocedure);
 old:='v_manifest:=(j.manifest-''refinement''-''cardUpdate''-''approvedDayScene'')';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_START_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'v_review:=coalesce(nullif(j.manifest#>''{automaticSelection,review}'',''null''::jsonb),v_review); v_manifest:=(j.manifest-''refinement''-''cardUpdate''-''approvedDayScene''-''automaticSelection'')');
 old:='''previousReview'',coalesce(a.review,v_review,j.manifest#>''{refinement,previousReview}'')';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_NOTES_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'''previousReview'',coalesce(nullif(j.manifest#>''{automaticSelection,review}'',''null''::jsonb),a.review,v_review,j.manifest#>''{refinement,previousReview}'')');
 old:='''previousQaFailure'',coalesce(a.error_code,';
 if position(old in body)=0 then raise exception 'MOCKUP_BEST_AVAILABLE_QA_BASELINE_MISMATCH';end if;
 execute replace(body,old,'''previousQaFailure'',coalesce(j.manifest#>>''{automaticSelection,qaFailure}'',a.error_code,');
end;
$automatic_best_available$;
