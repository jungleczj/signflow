-- Execute only inside the caller's ROLLBACK transaction after schemas 202/203.
-- Reuse the existing, finished diagnostic job; never create a job or model call.
do $contract$
declare j signage.mockup_generation_jobs%rowtype; claimed jsonb; result jsonb;
  candidate text; lease uuid; audit_before bigint; audit_after bigint;
begin
  select * into j from signage.mockup_generation_jobs where id=116 and project_id=19 and sign_id=50;
  if j.id is null or j.status<>'MANUAL_REVIEW' or j.manifest#>>'{refinement,trigger}'<>'AUTOMATIC'
    or j.manifest#>>'{refinement,parentJobId}'<>'115'
    or j.manifest#>'{refinement,required}'<>jsonb_build_object('day',false,'night',true)
    or j.manifest#>'{refinement,currentDay}' is null or j.manifest#>'{refinement,currentNight}' is null
    or j.manifest#>'{refinement,previousReview}' is null
    or exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=j.organization_id
      and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id)
  then raise exception 'REFINEMENT_DIAGNOSTIC_SCOPE_CHANGED';end if;
  if not private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
  then raise exception 'REFINEMENT_DIAGNOSTIC_SOURCE_CHANGED';end if;

  perform set_config('request.jwt.claims',jsonb_build_object('role','service_role')::text,true);
  update signage.mockup_generation_jobs set status='QUEUED',created_at=now(),ready_at=now(),started_at=null,
    completed_at=null,lease_token=null,day_result=null,night_result=null,cancellation_request=null
    where id=j.id and organization_id=j.organization_id and project_id=j.project_id;
  set local role service_role;
  claimed:=api.claim_mockup_generation(j.id);
  set local role none;
  if claimed->'refinement' is distinct from j.manifest->'refinement'
    or claimed#>'{refinement,required}'<>jsonb_build_object('day',false,'night',true)
    or claimed#>>'{refinement,previousQaFailure}'<>'MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT'
  then raise exception 'REFINEMENT_CLAIM_LOST_FROZEN_INPUTS';end if;
  lease:=(claimed->>'leaseToken')::uuid;
  candidate:=md5((j.manifest#>>'{refinement,currentDay,hash}')||':'||(j.manifest#>>'{refinement,currentNight,hash}'));

  -- Wrong pair and inactive actor must be rejected before any cancellation write.
  begin
    perform api.cancel_mockup_generation(j.project_id,j.id,j.actor_user_id,repeat('0',32),'contract-203-wrong-pair','contract-203');
    raise exception 'WRONG_PAIR_WAS_ACCEPTED';
  exception when sqlstate '40001' then null;end;
  begin
    perform api.cancel_mockup_generation(j.project_id,j.id,'00000000-0000-4000-8000-000000000000',candidate,'contract-203-wrong-actor','contract-203');
    raise exception 'WRONG_ACTOR_WAS_ACCEPTED';
  exception when sqlstate '42501' then null;end;
  set local role anon;
  begin
    perform api.cancel_mockup_generation(j.project_id,j.id,j.actor_user_id,candidate,'contract-203-anon','contract-203');
    raise exception 'ANONYMOUS_CANCEL_WAS_ACCEPTED';
  exception when sqlstate '42501' then null;end;
  set local role none;
  select count(*) into audit_before from private.project_audit_events where organization_id=j.organization_id and project_id=j.project_id;
  set local role service_role;
  result:=api.cancel_mockup_generation(j.project_id,j.id,j.actor_user_id,candidate,'contract-203-running','contract-203');
  if result->>'status'<>'RUNNING' then raise exception 'RUNNING_CANCEL_DID_NOT_KEEP_REVIEW';end if;
  result:=api.cancel_mockup_generation(j.project_id,j.id,j.actor_user_id,candidate,'contract-203-running','contract-203');
  set local role none;
  if not (result->>'replayed')::boolean then raise exception 'CANCEL_REPLAY_NOT_IDEMPOTENT';end if;
  select count(*) into audit_after from private.project_audit_events where organization_id=j.organization_id and project_id=j.project_id;
  if audit_after<>audit_before+1 then raise exception 'CANCEL_AUDIT_REPLAYED';end if;
  result:=private.publish_mockup_refinement(j.id,lease,'contract-203');
  if result->>'selection'<>'UNCHANGED' then raise exception 'CANCELLED_CHILD_REPLACED_PARENT';end if;
  if not exists(select 1 from signage.mockup_generation_jobs saved where saved.id=j.id
    and saved.organization_id=j.organization_id and saved.status='MANUAL_REVIEW'
    and saved.day_result=j.manifest#>'{refinement,currentDay}'
    and saved.night_result=j.manifest#>'{refinement,currentNight}')
    or private.mockup_auto_refinement_available(j.id,j.actor_user_id)
  then raise exception 'CANCEL_LOST_PARENT_PAIR_OR_RESTARTED_CHAIN';end if;

  update signage.mockup_generation_jobs set status='QUEUED',created_at=now(),ready_at=now(),started_at=null,
    completed_at=null,lease_token=null,day_result=null,night_result=null,cancellation_request=null
    where id=j.id and organization_id=j.organization_id and project_id=j.project_id;
  set local role service_role;
  result:=api.cancel_mockup_generation(j.project_id,j.id,j.actor_user_id,candidate,'contract-203-queued','contract-203');
  set local role none;
  if result->>'status'<>'MANUAL_REVIEW' or not exists(select 1 from signage.mockup_generation_jobs saved
    where saved.id=j.id and saved.organization_id=j.organization_id and saved.day_result=j.manifest#>'{refinement,currentDay}'
      and saved.night_result=j.manifest#>'{refinement,currentNight}')
  then raise exception 'QUEUED_CANCEL_LOST_PARENT_PAIR';end if;
  perform set_config('signflow.refinement_contract',jsonb_build_object('claimRetainsFrozenRefinement',true,
    'onlyNightRequired',true,'previousImagesAndFeedbackPreserved',true,'runningCancellationRetainsParentPair',true,
    'queuedCancellationRetainsParentPair',true,'cancelReplayIdempotent',true,'wrongPairDenied',true,
    'wrongActorDenied',true,'anonymousDenied',true,'automaticChainStopped',true)::text,true);
end;
$contract$;
select current_setting('signflow.refinement_contract')::json;
