-- Caller must apply schema 204 and ROLLBACK the whole diagnostic transaction.
-- Only existing diagnostic job/attempt 116 are temporarily changed.
do $contract$
declare j signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
 checks jsonb; review jsonb; old_pair jsonb; candidate jsonb; result jsonb; frozen jsonb;
begin
 select * into j from signage.mockup_generation_jobs where id=116 and project_id=19 and sign_id=50;
 select * into a from signage.mockup_generation_attempts where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 if j.id is null or j.manifest#>>'{refinement,parentJobId}'<>'115' or a.attempt_no is null
   or coalesce(a.candidate_night->>'hash','') !~ '^[a-f0-9]{64}$' then
  raise exception 'AUTOMATIC_BEST_DIAGNOSTIC_SCOPE_CHANGED';end if;
 frozen:=j.manifest->'refinement';
 perform set_config('request.jwt.claims',jsonb_build_object('role','service_role')::text,true);
 select jsonb_object_agg(k,'PASS') into checks from unnest(array['artworkIdentity','frontFaceShape','oldSignRemoved',
   'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'])k;
 review:=jsonb_build_object('verdict','PASS','confidence',0.99,'checks',checks);
 old_pair:=jsonb_build_object('review',review,'qa',jsonb_build_object('DAY',true,'NIGHT',false));
 candidate:=jsonb_build_object('review',jsonb_build_object('verdict','REJECT','confidence',0.9,
   'checks',checks||jsonb_build_object('frontFaceShape','FAIL'),
   'failures',jsonb_build_array(jsonb_build_object('check','frontFaceShape','reason','NIGHT front contour changed',
    'fix','Restore the original frozen 2D front outline without changing the qualified DAY image.')),
   'optimizationNotes','Restore the frozen front outline in NIGHT only.'),'qa',jsonb_build_object('DAY',true,'NIGHT',true));
 if private.mockup_available_candidate_rank(candidate,true)<=private.mockup_available_candidate_rank(old_pair,true)
   then raise exception 'DETERMINISTIC_QA_FAILURE_IGNORED_BY_RANK';end if;
 if private.mockup_available_candidate_rank(jsonb_set(candidate,'{review}',review),true)
   <=private.mockup_available_candidate_rank(candidate,true) then raise exception 'ALL_SEVEN_PASS_NOT_PREFERRED';end if;
 if private.best_mockup_automatic_chain_candidate(114) is not null
   or private.best_mockup_automatic_chain_candidate(115) is not null
   then raise exception 'BEST_AVAILABLE_RELEASED_BEFORE_THIRD_REFINE';end if;

 update signage.mockup_generation_jobs set status='RUNNING',completed_at=null,cancellation_request=null
  where id=j.id and organization_id=j.organization_id and project_id=j.project_id;
 update signage.mockup_generation_attempts set state='REVIEWED',day_result=j.manifest#>'{refinement,currentDay}',
   night_result=a.candidate_night,review=candidate->'review',candidate_qa=candidate->'qa',error_code=null,
   review_cost_micros=coalesce(a.review_cost_micros,0)
  where job_id=j.id and organization_id=j.organization_id and attempt_no=1;
 result:=private.best_mockup_automatic_chain_candidate(j.id);
 if result->>'sourceJobId'<>j.id::text or result#>'{review,checks}' is distinct from candidate#>'{review,checks}'
   then raise exception 'THIRD_REFINE_DID_NOT_SELECT_BEST_SAVED_CANDIDATE';end if;

 -- Missing required NIGHT must not manufacture a pair from another attempt.
 update signage.mockup_generation_attempts set night_result=null,candidate_night=null
  where job_id=j.id and organization_id=j.organization_id and attempt_no=1;
 if private.best_mockup_automatic_chain_candidate(j.id)->>'sourceJobId'=j.id::text
   then raise exception 'INCOMPLETE_CANDIDATE_SELECTED';end if;
 update signage.mockup_generation_attempts set night_result=a.candidate_night,candidate_night=a.candidate_night
  where job_id=j.id and organization_id=j.organization_id and attempt_no=1;
 result:=private.publish_mockup_refinement(j.id,j.lease_token,'contract-204-best-available');
 if result->>'selection'<>'BEST_AVAILABLE' or result->>'status'<>'MANUAL_REVIEW'
   then raise exception 'BEST_AVAILABLE_WAS_NOT_DISPLAYED_OR_WAS_APPROVED';end if;
 if not exists(select 1 from signage.mockup_generation_jobs saved where saved.id=j.id and saved.organization_id=j.organization_id
   and saved.status='MANUAL_REVIEW' and saved.error_code='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED'
   and saved.manifest->'refinement'=frozen and saved.day_result=frozen->'currentDay'
   and saved.night_result=a.candidate_night and saved.manifest#>>'{automaticSelection,sourceJobId}'=j.id::text
   and saved.manifest#>'{automaticSelection,review}'=candidate->'review') then
  raise exception 'BEST_AVAILABLE_LOST_FROZEN_INPUTS_IMAGES_OR_REVIEW';end if;
 if private.mockup_refinement_required(j.id)<>jsonb_build_object('day',false,'night',true)
   or private.mockup_auto_refinement_available(j.id,j.actor_user_id) then
  raise exception 'BEST_AVAILABLE_REGENERATES_QUALIFIED_DAY_OR_RESTARTS_AUTOMATIC_CHAIN';end if;
 perform set_config('signflow.best_available_contract',jsonb_build_object('thirdRefineSelectsBestSavedPair',true,
  'allSevenPassPreferred',true,'deterministicQaFailureRespected',true,'incompletePairExcluded',true,
  'noEarlyRelease',true,'remainsManualReview',true,'frozenInputsUnchanged',true,'selectedReviewPreserved',true,
  'qualifiedDayRemainsUnchanged',true,'manualRefineOnlyAfterThird',true)::text,true);
end;
$contract$;
select current_setting('signflow.best_available_contract')::json;
