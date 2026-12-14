-- source: supabase/schemas/195_mockup_browser_loaded_refinement.sql
-- First saved pixels are visible before QA. Reviews can improve the selection;
-- a user's stop request freezes one complete same-attempt pair, not its approval.
alter table signage.mockup_generation_jobs add column if not exists cancellation_request jsonb
  check (cancellation_request is null or (
    jsonb_typeof(cancellation_request)='object'
    and cancellation_request ?& array['candidateId','attemptNo','idempotencyKey','requestedAt']
    and cancellation_request->>'candidateId' ~ '^[a-f0-9]{32}$'
    and cancellation_request->>'attemptNo' ~ '^[1-3]$'
    and char_length(cancellation_request->>'idempotencyKey') between 1 and 128));


create or replace function private.mockup_candidate_improves(p_new jsonb,p_old jsonb,p_night boolean)
returns boolean language plpgsql immutable set search_path='' as $$
begin
 if p_new->>'state' is distinct from 'REVIEWED' or not private.mockup_review_shape(p_new->'review')
  or p_new#>>'{review,verdict}' is distinct from 'PASS'
  or not private.mockup_review_shape(p_old->'review') then return false; end if;
 if p_new#>>'{candidate_qa,DAY}'='false' or (p_night and p_new#>>'{candidate_qa,NIGHT}'='false') then return false;end if;
 if coalesce(p_new->'day_result',p_new->'candidate_day','null'::jsonb)='null'::jsonb
  or (p_night and coalesce(p_new->'night_result',p_new->'candidate_night','null'::jsonb)='null'::jsonb) then return false; end if;
 return (p_new#>>'{review,confidence}')::numeric > (p_old#>>'{review,confidence}')::numeric;
end;
$$;
revoke all on function private.mockup_candidate_improves(jsonb,jsonb,boolean) from public,anon,authenticated,service_role;

create or replace function private.select_mockup_generation_attempt(p_job_id bigint)
returns signage.mockup_generation_attempts language plpgsql stable security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype;
  a signage.mockup_generation_attempts%rowtype; best signage.mockup_generation_attempts%rowtype;
begin
  select * into j from signage.mockup_generation_jobs where id=p_job_id;
  if not found then return null; end if;
  for a in select * from signage.mockup_generation_attempts
    where organization_id=j.organization_id and project_id=j.project_id and sign_id=j.sign_id
      and photo_version_id=j.photo_version_id and job_id=j.id and attempt_no between 1 and 3
      and (coalesce(day_result,candidate_day) is not null or coalesce(night_result,candidate_night) is not null)
      and (j.cancellation_request is null or attempt_no=(j.cancellation_request->>'attemptNo')::integer)
    order by attempt_no asc loop
    if best.attempt_no is null or private.mockup_candidate_improves(to_jsonb(a),to_jsonb(best),j.night_prompt is not null)
      then best:=a; end if;
  end loop;
  return best;
end;
$$;

create or replace function private.read_mockup_generation_preview(p_project_id bigint,p_job_id bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_org bigint; j signage.mockup_generation_jobs%rowtype;
  a signage.mockup_generation_attempts%rowtype; d text; n text;
begin
  if auth.uid() is null then raise exception using errcode='42501',message='AUTHENTICATION_REQUIRED'; end if;
  select organization_id into v_org from app.projects where id=p_project_id and private.has_active_membership(organization_id);
  if not found then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
  select * into j from signage.mockup_generation_jobs where organization_id=v_org and project_id=p_project_id
    and id=p_job_id and status in ('QUEUED','RUNNING');
  if not found or j.manifest?'refinement' then return null; end if;
  if not private.mockup_generation_source_is_current(v_org,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(v_org,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
    then return null; end if;
  a:=private.select_mockup_generation_attempt(j.id);
  if a.attempt_no is null then return null; end if;
  d:=coalesce(a.day_result,a.candidate_day)->>'hash'; n:=coalesce(a.night_result,a.candidate_night)->>'hash';
  return jsonb_build_object('candidateId',md5(coalesce(d,'')||':'||coalesce(n,'')),
    'dayHash',d,'nightHash',n,'organizationId',v_org::text);
end;
$$;

create or replace function private.publish_best_mockup_generation_attempt(p_job_id bigint,p_lease_token uuid,p_trace_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
  d jsonb; n jsonb; approved boolean; final_status text;
begin
  select * into j from signage.mockup_generation_jobs where id=p_job_id;
  if not found then raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mockup-photo:'||j.organization_id||':'||j.project_id||':'||j.sign_id||':'||j.photo_version_id,0));
  select * into j from signage.mockup_generation_jobs where id=p_job_id for update;
  if j.status<>'RUNNING' or j.lease_token is distinct from p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE'; end if;
  if j.manifest?'refinement' then return private.publish_mockup_refinement(p_job_id,p_lease_token,p_trace_id); end if;
  if not private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id) then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_SOURCE_STALE'; end if;
  if exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=j.organization_id
    and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id) then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_SUPERSEDED'; end if;
  a:=private.select_mockup_generation_attempt(j.id);
  d:=coalesce(a.day_result,a.candidate_day); n:=coalesce(a.night_result,a.candidate_night);
  approved:=coalesce(a.state='REVIEWED' and private.mockup_review_shape(a.review) and a.review->>'verdict'='PASS'
    and d is not null and (j.night_prompt is null or n is not null)
    and coalesce(a.candidate_qa->>'DAY','true')='true'
    and (j.night_prompt is null or coalesce(a.candidate_qa->>'NIGHT','true')='true'),false);
  final_status:=case when approved then 'SUCCEEDED' else 'MANUAL_REVIEW' end;
  perform private.complete_mockup_generation(j.id,p_lease_token,final_status,d,n,
    case when approved then null when d is null and n is null then 'MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE'
      else 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' end,p_trace_id);
  update signage.mockup_generation_jobs set selected_attempt_no=a.attempt_no where organization_id=j.organization_id and id=j.id;
  insert into private.project_audit_events(organization_id,project_id,actor_user_id,action,before_state,after_state,trace_id)
    values(j.organization_id,j.project_id,j.actor_user_id,'MOCKUP_PROGRESSIVE_SELECTION',null,
      jsonb_build_object('jobId',j.id::text,'attemptNo',a.attempt_no,'status',final_status,
        'cancelled',j.cancellation_request is not null),p_trace_id);
  return jsonb_build_object('jobId',j.id::text,'status',final_status,'selectedAttemptNo',a.attempt_no,
    'selection',case when approved then 'BEST_ELIGIBLE' when a.attempt_no is null then 'NONE' else 'BEST_AVAILABLE' end);
end;
$$;

create or replace function api.cancel_mockup_generation(p_project_id bigint,p_job_id bigint,p_actor_user_id uuid,
  p_candidate_id text,p_idempotency_key text,p_trace_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_org bigint; j signage.mockup_generation_jobs%rowtype;
  a signage.mockup_generation_attempts%rowtype; v_lease uuid; result jsonb; replay boolean:=false;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED'; end if;
  if p_project_id is null or p_project_id<1 or p_job_id is null or p_job_id<1 or p_actor_user_id is null
    or coalesce(p_candidate_id,'') !~ '^[a-f0-9]{32}$'
    or coalesce(p_idempotency_key,'') !~ '^[A-Za-z0-9._:-]{1,128}$'
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
    raise exception using errcode='22023',message='MOCKUP_COMMAND_INVALID'; end if;
  select p.organization_id into v_org from app.projects p
    join app.organization_members m on m.organization_id=p.organization_id and m.user_id=p_actor_user_id
    join app.organizations o on o.id=m.organization_id where p.id=p_project_id
      and m.status='active' and o.status='active' and m.role in ('owner','admin','sales','estimator','designer','surveyor')
    for share of m,o;
  if not found then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
  select * into j from signage.mockup_generation_jobs where organization_id=v_org and project_id=p_project_id and id=p_job_id;
  if not found or j.actor_user_id<>p_actor_user_id then
    raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mockup-photo:'||v_org||':'||j.project_id||':'||j.sign_id||':'||j.photo_version_id,0));
  select * into j from signage.mockup_generation_jobs where organization_id=v_org and id=p_job_id for update;
  if j.cancellation_request is not null then
    if j.cancellation_request->>'idempotencyKey'<>p_idempotency_key or j.cancellation_request->>'candidateId'<>p_candidate_id then
      raise exception using errcode='23505',message='MOCKUP_IDEMPOTENCY_CONFLICT'; end if;
    replay:=true;
  end if;
  if j.manifest?'refinement' or not private.mockup_generation_source_is_current(v_org,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(v_org,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
    or exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=v_org
      and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id) then
    raise exception using errcode='40001',message='MOCKUP_SOURCE_STALE'; end if;
  if j.status in ('SUCCEEDED','FAILED','MANUAL_REVIEW') then
    return jsonb_build_object('id',j.id::text,'status',j.status,'replayed',true); end if;
  select * into a from signage.mockup_generation_attempts where organization_id=v_org and job_id=j.id
    and attempt_no between 1 and 3 and coalesce(day_result,candidate_day) is not null
    and (j.night_prompt is null or coalesce(night_result,candidate_night) is not null)
    and md5(coalesce(coalesce(day_result,candidate_day)->>'hash','')||':'||
      coalesce(coalesce(night_result,candidate_night)->>'hash',''))=p_candidate_id
    order by attempt_no asc limit 1 for update;
  if not found then raise exception using errcode='40001',message='MOCKUP_CANCEL_NOT_READY'; end if;
  if not replay then
    update signage.mockup_generation_jobs set cancellation_request=jsonb_build_object('candidateId',p_candidate_id,
      'attemptNo',a.attempt_no,'idempotencyKey',p_idempotency_key,'requestedAt',now()) where organization_id=v_org and id=j.id;
    insert into private.project_audit_events(organization_id,project_id,actor_user_id,action,before_state,after_state,trace_id)
      values(v_org,j.project_id,p_actor_user_id,'MOCKUP_CANCEL_REQUESTED',null,
        jsonb_build_object('jobId',j.id::text,'attemptNo',a.attempt_no),p_trace_id);
  end if;
  if a.state in ('REVIEWED','QA_FAILED') or j.status='QUEUED' then
    v_lease:=coalesce(j.lease_token,gen_random_uuid());
    update signage.mockup_generation_jobs set status='RUNNING',lease_token=v_lease
      where organization_id=v_org and id=j.id;
    result:=private.publish_best_mockup_generation_attempt(j.id,v_lease,p_trace_id);
    return result||jsonb_build_object('id',j.id::text,'replayed',replay);
  end if;
  -- Keep only the current review alive. complete/fail will publish the frozen
  -- pair before any requeue. There is no new generation or credit command here.
  return jsonb_build_object('id',j.id::text,'status','RUNNING','replayed',replay);
end;
$$;
revoke all on function private.select_mockup_generation_attempt(bigint) from public,anon,authenticated,service_role;
revoke all on function private.read_mockup_generation_preview(bigint,bigint) from public,anon,authenticated,service_role;
revoke all on function private.publish_best_mockup_generation_attempt(bigint,uuid,text) from public,anon,authenticated,service_role;
revoke all on function api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text) from public,anon,authenticated;
grant execute on function api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text) to service_role;

CREATE OR REPLACE FUNCTION api.complete_mockup_generation_attempt(p_job_id bigint, p_lease_token uuid, p_attempt_no integer, p_day jsonb, p_night jsonb, p_review jsonb, p_generation_cost_micros bigint, p_trace_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_attempt signage.mockup_generation_attempts%rowtype;
  v_model private.ai_model_registry%rowtype;
  v_check_name text; v_check text; v_verdict text;
  v_review_cost bigint; v_primary_count integer; v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';
  end if;
  if p_job_id is null or p_lease_token is null or p_attempt_no not between 1 and 4
    or p_generation_cost_micros is null or p_generation_cost_micros <= 0
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200
    or jsonb_typeof(p_review) <> 'object'
    or p_review - array['verdict','confidence','checks','inputHash','outputHash',
      'modelId','routeKey','usage','estimatedCostMicros','elapsedMs','generatorFeedback','failures','optimizationNotes'] <> '{}'::jsonb
    or not private.mockup_review_shape(p_review)
    or jsonb_typeof(p_review->'checks') <> 'object'
    or jsonb_typeof(p_review->'usage') <> 'object'
    or coalesce(p_review->>'inputHash','') !~ '^[0-9a-f]{64}$'
    or coalesce(p_review->>'outputHash','') !~ '^[0-9a-f]{64}$'
    or coalesce(p_review->>'confidence','') !~ '^(0(\.[0-9]+)?|1(\.0+)?)$'
    or coalesce(p_review->>'estimatedCostMicros','') !~ '^(0|[1-9][0-9]{0,8})$'
    or coalesce(p_review->>'elapsedMs','') !~ '^(0|[1-9][0-9]{0,5})$' then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_REVIEW_INVALID';
  end if;
  v_verdict := p_review->>'verdict';
  if v_verdict not in ('PASS','REJECT','UNCERTAIN') or v_verdict is null
    or (p_review->'checks') - array['artworkIdentity','frontFaceShape','oldSignRemoved',
      'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance']
      <> '{}'::jsonb
    or (select count(*) from jsonb_object_keys(p_review->'checks')) <> 7 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_REVIEW_INVALID';
  end if;
  foreach v_check_name in array array['artworkIdentity','frontFaceShape','oldSignRemoved',
    'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'] loop
    v_check := p_review#>>array['checks',v_check_name];
    if v_check not in ('PASS','FAIL','UNCERTAIN') or v_check is null
      or (v_verdict='PASS' and v_check<>'PASS') then
      raise exception using errcode='22023',message='MOCKUP_ATTEMPT_REVIEW_INVALID';
    end if;
  end loop;
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id;
  if not found then raise exception using errcode='23503',message='MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':' ||
    v_job.sign_id || ':' || v_job.photo_version_id,0));
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id for update;
  select * into v_attempt from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and attempt_no=p_attempt_no for update;
  if not found or v_attempt.lease_token<>p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  if v_attempt.state='REVIEWED' then
    if v_attempt.day_result is distinct from p_day
      or v_attempt.night_result is distinct from p_night
      or v_attempt.review is distinct from p_review
      or v_attempt.generation_cost_micros<>p_generation_cost_micros
      or v_attempt.trace_id<>p_trace_id then
      raise exception using errcode='23505',message='MOCKUP_ATTEMPT_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,
      'selectedAttemptNo',v_job.selected_attempt_no,'replayed',true);
  end if;
  if v_attempt.state<>'CALL_STARTED'
    or v_job.status<>'RUNNING' or v_job.lease_token<>p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  select * into v_model from private.ai_model_registry
    where route_key='image.mockup.visual_review';
  if not found or v_model.status<>'APPROVED' or (v_model.evaluated_at is null and v_model.request_limits->>'approval_basis' is distinct from 'PRODUCT_OWNER_DIRECT_USE_2026_11_28') or (v_model.evaluated_at is not null and v_model.evaluated_at > now()) or v_model.provider<>'GOOGLE'
    or v_model.purpose<>'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.model_id is distinct from p_review->>'modelId'
    or v_model.route_key is distinct from p_review->>'routeKey'
    or v_model.unit_cost_micros is null then
    raise exception using errcode='55000',message='MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  v_review_cost := (p_review->>'estimatedCostMicros')::bigint;
  if v_review_cost>v_model.unit_cost_micros
    or (p_review->>'elapsedMs')::integer>120000
    or p_generation_cost_micros+v_review_cost>v_attempt.reserved_cost_micros
    or jsonb_typeof(p_day)<>'object'
    or coalesce(p_day->>'hash','') !~ '^[0-9a-f]{64}$'
    or p_day->>'path' is distinct from
      v_job.organization_id::text || '/project-assets/' || (p_day->>'hash')
    or p_day->>'mimeType' is distinct from 'image/png'
    or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
    or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
    or (v_job.night_prompt is null)<>(p_night is null)
    or (p_night is not null and (
      jsonb_typeof(p_night)<>'object'
      or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
      or p_night->>'path' is distinct from
        v_job.organization_id::text || '/project-assets/' || (p_night->>'hash')
      or p_night->>'mimeType' is distinct from 'image/png'
      or coalesce(p_night->>'widthPixels','') !~ '^[1-9][0-9]*$'
      or coalesce(p_night->>'heightPixels','') !~ '^[1-9][0-9]*$')) then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_EVIDENCE_INVALID';
  end if;
  update signage.mockup_generation_attempts set state='REVIEWED',
    generation_cost_micros=p_generation_cost_micros,
    review_cost_micros=v_review_cost,day_result=p_day,night_result=p_night,
    review=p_review,finished_at=now()
    where organization_id=v_job.organization_id and job_id=p_job_id
      and attempt_no=p_attempt_no;
  v_result:=private.publish_best_mockup_generation_attempt(p_job_id,p_lease_token,p_trace_id);
  return v_result || jsonb_build_object('replayed',false);
end;
$function$;

CREATE OR REPLACE FUNCTION api.fail_mockup_generation_attempt(p_job_id bigint, p_lease_token uuid, p_attempt_no integer, p_error_code text, p_generation_cost_micros bigint, p_trace_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_attempt signage.mockup_generation_attempts%rowtype;
  v_primary_count integer; v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';
  end if;
  if p_job_id is null or p_lease_token is null or p_attempt_no is null
    or p_attempt_no not between 1 and 4
    or p_error_code not in (
      'MOCKUP_OUTPUT_ASPECT_INVALID','MOCKUP_OUTPUT_INVALID',
      'MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT',
      'MOCKUP_DAY_SCENE_NOT_TRANSFORMED','MOCKUP_NIGHT_SCENE_UNCHANGED',
      'MOCKUP_NIGHT_SIGN_NOT_LIT','MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED','MOCKUP_NIGHT_BACKER_INVENTED',
      'MOCKUP_SIGN_FACE_COLOR_MISMATCH')
    or p_error_code is null or p_generation_cost_micros is null
    or p_generation_cost_micros <= 0
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_QA_FAILURE_INVALID';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id;
  if not found then raise exception using errcode='23503',message='MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':' ||
    v_job.sign_id || ':' || v_job.photo_version_id,0));
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id for update;
  select * into v_attempt from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and attempt_no=p_attempt_no for update;
  if not found or v_attempt.lease_token<>p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  if v_attempt.state='QA_FAILED' then
    if v_attempt.error_code is distinct from p_error_code
      or v_attempt.generation_cost_micros is distinct from p_generation_cost_micros
      or v_attempt.trace_id is distinct from p_trace_id then
      raise exception using errcode='23505',message='MOCKUP_ATTEMPT_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,
      'selectedAttemptNo',v_job.selected_attempt_no,'replayed',true);
  end if;
  if v_attempt.state<>'CALL_STARTED' or v_job.status<>'RUNNING'
    or v_job.lease_token<>p_lease_token
    or p_generation_cost_micros>v_attempt.reserved_cost_micros then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  update signage.mockup_generation_attempts set state='QA_FAILED',
    generation_cost_micros=p_generation_cost_micros,error_code=p_error_code,
    finished_at=now() where organization_id=v_job.organization_id
      and job_id=p_job_id and attempt_no=p_attempt_no;
  v_result:=private.publish_best_mockup_generation_attempt(p_job_id,p_lease_token,p_trace_id);
  return v_result || jsonb_build_object('replayed',false);
end;
$function$;

CREATE OR REPLACE FUNCTION api.prepare_mockup_generation_attempt(p_job_id bigint, p_lease_token uuid, p_trace_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_primary private.ai_model_registry%rowtype;
  v_selected private.ai_model_registry%rowtype;
  v_review_model private.ai_model_registry%rowtype;
  v_profile jsonb; v_fallback jsonb;
  v_attempt_no integer; v_primary_count integer; v_fallback_count integer;
  v_spent bigint; v_reserve bigint; v_budget bigint;
  v_result jsonb; v_phase text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';
  end if;
  if p_job_id is null or p_lease_token is null
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_INVALID';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id;
  if not found then raise exception using errcode='23503',message='MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':' ||
    v_job.sign_id || ':' || v_job.photo_version_id,0));
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id for update;
  if v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  if coalesce(v_job.manifest->'spec' ? 'composition',false) then
    -- The composite Artwork was already frozen by the preparation endpoint.
    -- Match its content hash to this job's tenant-scoped Artwork version.
    perform 1 from signage.artwork_versions as artwork
      where artwork.organization_id=v_job.organization_id
        and artwork.project_id=v_job.project_id
        and artwork.sign_id=v_job.sign_id
        and artwork.id=v_job.artwork_version_id
        and artwork.content_hash=v_job.manifest#>>'{spec,composition,artworkHash}';
    if not found then
      raise exception using errcode='40001',
        message='MOCKUP_COMPOSITION_ARTWORK_STALE';
    end if;
  end if;
  if v_job.manifest ? 'cardUpdate' then
    -- Guard the frozen current parent and DAY/NIGHT mode again at each retry.
    -- This is the same private contract used at job claim and publication.
    perform private.require_mockup_card_parent(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.cleanup_version_id,
      v_job.manifest->'cardUpdate',v_job.night_prompt is not null);
  end if;
  if not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_SOURCE_STALE';
  end if;
  perform 1 from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and lease_token=p_lease_token;
  if found then raise exception using errcode='40001',
    message='MOCKUP_ATTEMPT_SUBMISSION_AMBIGUOUS'; end if;
  select count(*) filter (where phase='PRIMARY'),
         count(*) filter (where phase='FALLBACK'),
         coalesce(sum(generation_cost_micros + coalesce(review_cost_micros,0))
           filter (where state in ('REVIEWED','QA_FAILED')),0)
    into v_primary_count,v_fallback_count,v_spent
    from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id;
  perform 1 from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and state='CALL_STARTED';
  if found then raise exception using errcode='40001',
    message='MOCKUP_ATTEMPT_PREVIOUS_RESULT_UNCONFIRMED'; end if;
  select * into v_primary from private.ai_model_registry
    where route_key='image.mockup.generate';
  select * into v_review_model from private.ai_model_registry
    where route_key='image.mockup.visual_review';
  if v_primary.route_key is null or v_review_model.route_key is null
    or coalesce(v_primary.request_limits->>'retry_group_max_cost_micros','')
      !~ '^[1-9][0-9]{0,7}$'
    or v_review_model.status <> 'APPROVED' or (v_review_model.evaluated_at is null and v_review_model.request_limits->>'approval_basis' is distinct from 'PRODUCT_OWNER_DIRECT_USE_2026_11_28') or (v_review_model.evaluated_at is not null and v_review_model.evaluated_at > now())
    or v_review_model.unit_cost_micros is null
    or v_review_model.unit_cost_micros not between 1 and 900000 then
    raise exception using errcode='55000',message='MOCKUP_ATTEMPT_MODEL_NOT_READY';
  end if;
  v_budget := (v_primary.request_limits->>'retry_group_max_cost_micros')::bigint;
  if v_budget > 8000000 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_BUDGET_INVALID';
  end if;
  if v_job.manifest ? 'refinement' and v_primary_count>=1 then
    v_result:=private.publish_mockup_refinement(p_job_id,p_lease_token,p_trace_id);
    return v_result||jsonb_build_object('state','TERMINAL');
  end if;
  if v_primary_count=0 and v_job.cancellation_request is null then
    v_phase := 'PRIMARY';
    v_attempt_no := v_primary_count + 1;
    v_selected := v_primary;
    v_profile := v_job.profile_snapshot;
  else
    v_result := private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('state','TERMINAL');
  end if;
  if v_attempt_no is null or v_selected.route_key is null
    or v_selected.unit_cost_micros is null
    or v_selected.unit_cost_micros not between 1 and 8000000
    or v_selected.provider<>'GOOGLE' or v_selected.purpose<>'SIGN_MOCKUP'
    or v_selected.request_limits->>'endpoint' is distinct from
      'https://generativelanguage.googleapis.com/v1beta/models/' ||
      v_selected.model_id || ':generateContent'
    or (v_phase='PRIMARY' and v_selected.status not in ('APPROVED','PENDING_EVALUATION'))
    or (v_phase='FALLBACK' and v_selected.status <> 'APPROVED') then
    v_result := private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('state','TERMINAL');
  end if;
  -- Allow one deterministic QA retry for each required DAY/NIGHT image plus
  -- one reviewer request. All amounts are Registry estimates, never null/zero.
  v_reserve := v_selected.unit_cost_micros *
    case when v_job.night_prompt is null then 2 else 4 end
    + v_review_model.unit_cost_micros;
  if v_reserve <= 0 or v_spent + v_reserve > v_budget then
    v_result := private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('state','TERMINAL');
  end if;
  insert into signage.mockup_generation_attempts (
    organization_id,project_id,sign_id,photo_version_id,job_id,attempt_no,
    lease_token,phase,route_key,model_id,reserved_cost_micros,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
    p_job_id,v_attempt_no,p_lease_token,v_phase,v_selected.route_key,
    v_selected.model_id,v_reserve,p_trace_id);
  return jsonb_build_object('state','READY','jobId',p_job_id::text,
    'previousReview',(
      select jsonb_build_object(
        'checks',attempt.review->'checks','verdict',attempt.review->'verdict','inputHash',attempt.review->'inputHash','outputHash',attempt.review->'outputHash','modelId',attempt.review->'modelId','attemptNo',attempt.attempt_no,
        'confidence',attempt.review->'confidence','generatorFeedback',attempt.review->'generatorFeedback')
      from signage.mockup_generation_attempts as attempt
      where attempt.organization_id=v_job.organization_id
        and attempt.job_id=p_job_id
        and attempt.attempt_no=v_attempt_no-1
        and attempt.state='REVIEWED'
      order by attempt.attempt_no desc limit 1
    ),


    'previousQaFailure',(
      select attempt.error_code
      from signage.mockup_generation_attempts as attempt
      where attempt.organization_id=v_job.organization_id
        and attempt.job_id=p_job_id
        and attempt.attempt_no=v_attempt_no-1
        and attempt.state='QA_FAILED'
      limit 1
    ),
'attemptNo',v_attempt_no,'phase',v_phase,'retainCandidates',true,
    'profile',jsonb_build_object(
      'routeKey',v_selected.route_key,'provider',v_selected.provider,
      'modelId',v_selected.model_id,'status',v_selected.status,
      'evaluatedAt',v_selected.evaluated_at,
      'endpoint',v_selected.request_limits->>'endpoint',
      'timeoutMs',(v_selected.request_limits->>'timeout_ms')::integer,
      'maxInputBytes',(v_selected.request_limits->>'max_input_bytes')::integer,
      'maxOutputBytes',(v_selected.request_limits->>'max_output_bytes')::integer,
      'unitCostMicros',v_selected.unit_cost_micros,
      'fallbackMaxUnitCostMicros',case when
        coalesce(v_selected.request_limits->>'fallback_max_unit_cost_micros','')
          ~ '^[0-9]{1,8}$'
        then (v_selected.request_limits->>'fallback_max_unit_cost_micros')::bigint
        else null end,
      'fallbackProfiles','[]'::jsonb),
    'remainingBudgetMicros',v_budget-v_spent-v_reserve,
    'reservedCostMicros',v_reserve);
end;
$function$;

create or replace function private.mockup_review_shape(p_review jsonb)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(jsonb_typeof(p_review)='object'
  and p_review->>'verdict' in ('PASS','REJECT','UNCERTAIN')
  and jsonb_typeof(p_review->'checks')='object'
  and (p_review->'checks')-array['artworkIdentity','frontFaceShape','oldSignRemoved','dayLightsOff',
    'nightSignPresent','sceneConsistency','returnAppearance']='{}'::jsonb
  and (select count(*)=7 and bool_and(c.value in ('PASS','FAIL','UNCERTAIN'))
    from jsonb_each_text(p_review->'checks') c)
  and coalesce(p_review->>'confidence','') ~ '^(0(\.[0-9]+)?|1(\.0+)?)$'
  and (p_review->>'verdict'<>'PASS' or not exists(
    select 1 from jsonb_each_text(p_review->'checks') c where c.value<>'PASS')),false)
$$;

create or replace function private.mockup_refinement_required(p_job_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype;
 a signage.mockup_generation_attempts%rowtype; r jsonb; shared boolean; qa jsonb; frozen jsonb;
begin
 select * into j from signage.mockup_generation_jobs where id=p_job_id;
 if not found then return jsonb_build_object('day',true,'night',true); end if;
 select * into a from signage.mockup_generation_attempts where organization_id=j.organization_id
  and job_id=j.id and (attempt_no=j.selected_attempt_no or j.selected_attempt_no is null)
  order by attempt_no desc limit 1;
 r:=case when j.error_code='MOCKUP_REFINEMENT_UNCHANGED'
   then coalesce(nullif(j.manifest#>'{refinement,currentReview}','null'::jsonb),a.refinement_current_review) else a.review end;
 qa:=a.candidate_qa;
 if j.error_code='MOCKUP_REFINEMENT_UNCHANGED' then
  -- These pixels belong to the retained parent, never the discarded candidate.
  frozen:=j.manifest#>'{refinement,required}';
  qa:=jsonb_build_object(
   'DAY',coalesce(jsonb_typeof(frozen->'day')='boolean' and frozen->>'day'='false',false),
   'NIGHT',coalesce(jsonb_typeof(frozen->'night')='boolean' and frozen->>'night'='false',false));
 end if;
 if private.mockup_review_shape(r) then
  shared:=(r->'checks')->>'frontFaceShape'='PASS' and (r->'checks')->> 'artworkIdentity'='PASS' and (r->'checks')->>'oldSignRemoved'='PASS'
   and (r->'checks')->>'sceneConsistency'='PASS' and (r->'checks')->>'returnAppearance'='PASS';
  if r->>'verdict'<>'PASS' and not exists(select 1 from jsonb_each_text(r->'checks') c where c.value<>'PASS') then
   shared:=false;
  end if;
  return jsonb_build_object('day',j.day_result is null or coalesce(qa->>'DAY','true')<>'true' or not(shared and r#>>'{checks,dayLightsOff}'='PASS'),
   'night',j.night_prompt is not null and (j.night_result is null or coalesce(qa->>'NIGHT','true')<>'true' or not(shared and r#>>'{checks,nightSignPresent}'='PASS')));
 end if;
 if j.error_code='MOCKUP_REFINEMENT_UNCHANGED' then
  return jsonb_build_object('day',j.day_result is null or qa->>'DAY'<>'true',
   'night',j.night_prompt is not null and (j.night_result is null or qa->>'NIGHT'<>'true'));end if;
 if j.status='SUCCEEDED' then return jsonb_build_object('day',j.day_result is null,'night',j.night_prompt is not null and j.night_result is null); end if;
 -- A deterministic rejection in one mode does not invalidate a mode which
 -- already passed its own geometry, color, light and storage checks.
 if a.state is distinct from 'QA_FAILED' then
  return jsonb_build_object('day',true,'night',j.night_prompt is not null); end if;
 return jsonb_build_object('day',not coalesce((a.candidate_qa->>'DAY')::boolean,false),
  'night',j.night_prompt is not null and not coalesce((a.candidate_qa->>'NIGHT')::boolean,false));
end;
$$;

create or replace function private.mockup_auto_refinement_available(p_job_id bigint,p_actor_user_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype;
begin
 select * into j from signage.mockup_generation_jobs where id=p_job_id;
 return coalesce(j.actor_user_id=p_actor_user_id and j.status in ('SUCCEEDED','MANUAL_REVIEW')
  and (j.day_result is not null or j.night_result is not null)
  and j.manifest->>'deliveryPolicy'='BROWSER_REFINE_V1'
  and j.cancellation_request is null and not (j.manifest ? 'refinement')
  and private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
  and private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
  and private.mockup_refinement_required(j.id)<>jsonb_build_object('day',false,'night',false)
  and not exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=j.organization_id
   and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id),false);
end;
$$;
revoke all on function private.mockup_auto_refinement_available(bigint,uuid) from public,anon,authenticated,service_role;

create or replace function private.start_mockup_refinement_with_trigger(
 p_project_id bigint,p_actor_user_id uuid,p_current_job_id bigint,p_idempotency_key text,
 p_trace_id text,p_environment text,p_gate_mode text,p_trigger text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype; replay signage.mockup_generation_jobs%rowtype;
 a signage.mockup_generation_attempts%rowtype; v_org bigint; v_hash text;
 v_manifest jsonb; v_required jsonb; v_review jsonb; v_result jsonb; v_id bigint;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then
  raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED'; end if;
 if p_trigger not in ('AUTOMATIC','MANUAL') then raise exception using errcode='22023',message='MOCKUP_COMMAND_INVALID'; end if;
 if p_trigger='AUTOMATIC' then p_idempotency_key:='mockup-auto-refine-'||p_current_job_id; end if;
 if p_project_id is null or p_current_job_id is null or p_actor_user_id is null
  or char_length(coalesce(p_idempotency_key,'')) not between 1 and 128
  or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
  raise exception using errcode='22023',message='MOCKUP_COMMAND_INVALID'; end if;
 select p.organization_id into v_org from app.projects p
 join app.organization_members m on m.organization_id=p.organization_id and m.user_id=p_actor_user_id
 join app.organizations o on o.id=m.organization_id
 where p.id=p_project_id and m.status='active' and o.status='active'
 and m.role in ('owner','admin','sales','estimator','designer','surveyor') for share of m,o;
 if not found then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
 select * into j from signage.mockup_generation_jobs where organization_id=v_org
  and project_id=p_project_id and id=p_current_job_id;
 if not found then raise exception using errcode='42501',message='PROJECT_ACCESS_DENIED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('mockup-photo:'||v_org||':'||j.project_id||':'||j.sign_id||':'||j.photo_version_id,0));
 v_hash:=encode(sha256(convert_to(jsonb_build_object('operation','REFINE','trigger',p_trigger,'parentJobId',j.id,
   'parentHash',j.command_hash,'actor',p_actor_user_id)::text,'UTF8')),'hex');
 select * into replay from signage.mockup_generation_jobs where organization_id=v_org
  and idempotency_key=p_idempotency_key;
 if found then
  if replay.actor_user_id<>p_actor_user_id or replay.command_hash<>v_hash then
   raise exception using errcode='23505',message='MOCKUP_IDEMPOTENCY_CONFLICT'; end if;
  return jsonb_build_object('id',replay.id::text,'status',replay.status,'replayed',true);
 end if;
 if p_trigger='AUTOMATIC' and not private.mockup_auto_refinement_available(j.id,p_actor_user_id) then raise exception using errcode='55000',message='MOCKUP_ALREADY_QUALIFIED'; end if;
 select * into j from signage.mockup_generation_jobs where organization_id=v_org and id=p_current_job_id for update;
 if j.status not in ('SUCCEEDED','MANUAL_REVIEW') or (j.day_result is null and j.night_result is null)
  or exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=v_org
   and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id
   and newer.id>j.id) then
  raise exception using errcode='40001',message='MOCKUP_GENERATION_CURRENT_CONFLICT'; end if;
 if not exists(select 1 from private.ai_model_registry m where m.route_key='image.mockup.visual_review'
   and m.provider='GOOGLE' and m.status='APPROVED'
   and jsonb_typeof(m.request_limits#>'{refinement,outputSchema}')='object'
   and char_length(m.request_limits#>>'{refinement,promptTemplate}')>20) then
  raise exception using errcode='55000',message='MOCKUP_REFINEMENT_UNAVAILABLE'; end if;
 if not private.mockup_generation_source_is_current(v_org,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
  or not private.mockup_artwork_is_active_for_photo(v_org,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id) then
  raise exception using errcode='40001',message='MOCKUP_SOURCE_STALE'; end if;
 v_required:=private.mockup_refinement_required(j.id);
 if v_required=jsonb_build_object('day',false,'night',false) then
  raise exception using errcode='55000',message='MOCKUP_ALREADY_QUALIFIED'; end if;
 select * into a from signage.mockup_generation_attempts where organization_id=v_org and job_id=j.id
  order by (attempt_no=j.selected_attempt_no) desc nulls last,attempt_no desc limit 1;
 v_review:=case when j.error_code='MOCKUP_REFINEMENT_UNCHANGED'
  then coalesce(nullif(j.manifest#>'{refinement,currentReview}','null'::jsonb),a.refinement_current_review) else a.review end;
 v_manifest:=(j.manifest-'refinement'-'cardUpdate'-'approvedDayScene')||jsonb_build_object('refinement',jsonb_build_object(
  'trigger',p_trigger,'parentJobId',j.id::text,'currentDay',j.day_result,'currentNight',j.night_result,
  'currentReview',v_review,'previousReview',coalesce(a.review,v_review,j.manifest#>'{refinement,previousReview}'),'previousQaFailure',coalesce(a.error_code,j.manifest#>>'{refinement,previousQaFailure}'),'required',v_required));
 v_result:=private.start_mockup_generation(p_actor_user_id,p_project_id,j.sign_id,j.photo_version_id,
  j.cleanup_version_id,j.artwork_version_id,v_manifest,j.day_prompt,j.night_prompt,j.prompt_version,
  p_idempotency_key,v_hash,p_trace_id);
 v_id:=(v_result->>'id')::bigint;
 if p_trigger='MANUAL' then
  perform api.consume_mockup_refinement_credit(v_id,p_environment,p_gate_mode);
 end if;
 update signage.mockup_generation_jobs set ready_at=now() where id=v_id and organization_id=v_org
  and actor_user_id=p_actor_user_id and idempotency_key=p_idempotency_key and command_hash=v_hash
  and status='QUEUED' and ready_at is null;
 if not found then raise exception using errcode='40001',message='MOCKUP_JOB_NOT_READY'; end if;
 return v_result;
end;
$$;
revoke all on function private.start_mockup_refinement_with_trigger(bigint,uuid,bigint,text,text,text,text,text) from public,anon,authenticated,service_role;

create or replace function api.start_mockup_refinement(p_project_id bigint,p_actor_user_id uuid,p_current_job_id bigint,p_idempotency_key text,p_trace_id text,p_environment text,p_gate_mode text)
returns jsonb language sql security definer set search_path='' as $$
 select private.start_mockup_refinement_with_trigger(p_project_id,p_actor_user_id,p_current_job_id,p_idempotency_key,p_trace_id,p_environment,p_gate_mode,'MANUAL');
$$;
revoke all on function api.start_mockup_refinement(bigint,uuid,bigint,text,text,text,text) from public,anon,authenticated;
grant execute on function api.start_mockup_refinement(bigint,uuid,bigint,text,text,text,text) to service_role;

create or replace function api.start_mockup_automatic_refinement(p_project_id bigint,p_actor_user_id uuid,p_current_job_id bigint,p_idempotency_key text,p_trace_id text,p_environment text,p_gate_mode text)
returns jsonb language sql security definer set search_path='' as $$
 select private.start_mockup_refinement_with_trigger(p_project_id,p_actor_user_id,p_current_job_id,p_idempotency_key,p_trace_id,p_environment,p_gate_mode,'AUTOMATIC');
$$;
revoke all on function api.start_mockup_automatic_refinement(bigint,uuid,bigint,text,text,text,text) from public,anon,authenticated;
grant execute on function api.start_mockup_automatic_refinement(bigint,uuid,bigint,text,text,text,text) to service_role;

-- Project overview can remain open while the generation page is closed. Wake
-- its existing authorized projection subscription after a terminal job commit.
create or replace function private.broadcast_mockup_job_terminal()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 begin
  perform realtime.send(payload=>jsonb_build_object('jobId',new.id::text,'status',new.status),
    event=>'terminal',topic=>'mockup-job:'||new.id::text,private=>true);
 exception when others then raise warning 'MOCKUP_TERMINAL_BROADCAST_UNAVAILABLE';end;
 begin
  perform realtime.send(payload=>jsonb_build_object('projectId',new.project_id::text),
    event=>'project-updated',topic=>'project-artifacts:'||new.project_id::text,private=>true);
 exception when others then raise warning 'PROJECT_ARTIFACT_BROADCAST_UNAVAILABLE';end;
 return new;
end;
$$;
revoke all on function private.broadcast_mockup_job_terminal() from public,anon,authenticated,service_role;

create or replace function private.publish_mockup_refinement(p_job_id bigint,p_lease_token uuid,p_trace_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
 current_review jsonb; better boolean:=false; final_status text; error text; d jsonb; n jsonb;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then
  raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED'; end if;
 select * into j from signage.mockup_generation_jobs where id=p_job_id for update;
 if not found or j.status<>'RUNNING' or j.lease_token is distinct from p_lease_token
  or not j.manifest?'refinement' then
  raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE'; end if;
 if not private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
  or not exists(select 1 from app.organization_members m join app.organizations o on o.id=m.organization_id
    where m.organization_id=j.organization_id and m.user_id=j.actor_user_id and m.status='active' and o.status='active')
  or not private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id) then
  raise exception using errcode='40001',message='MOCKUP_SOURCE_STALE'; end if;
 select * into a from signage.mockup_generation_attempts where organization_id=j.organization_id
  and job_id=j.id and attempt_no=1;
 if not found or a.state='CALL_STARTED' then
  raise exception using errcode='40001',message='MOCKUP_ATTEMPT_PREVIOUS_RESULT_UNCONFIRMED'; end if;
 -- The first same-hash CURRENT review is already persisted by the completion
 -- RPC. Use it only when no frozen baseline exists; later scores cannot reset it.
 current_review:=coalesce(nullif(j.manifest#>'{refinement,currentReview}','null'::jsonb),a.refinement_current_review);
 if a.state='REVIEWED' and private.mockup_review_shape(a.review) and private.mockup_review_shape(current_review)
  and (coalesce((j.manifest#>>'{refinement,required,day}')::boolean,true)
    or a.day_result is not distinct from nullif(j.manifest#>'{refinement,currentDay}','null'::jsonb))
  and (coalesce((j.manifest#>>'{refinement,required,night}')::boolean,true)
    or a.night_result is not distinct from nullif(j.manifest#>'{refinement,currentNight}','null'::jsonb))
  and coalesce(a.candidate_qa->>'DAY','true')='true'
  and (j.night_prompt is null or coalesce(a.candidate_qa->>'NIGHT','true')='true')
  and a.review->>'verdict'='PASS'
  and (a.review->>'confidence')::numeric > (current_review->>'confidence')::numeric
  and coalesce(a.refinement_comparison->>'confidence','') ~ '^(0(\.[0-9]+)?|1(\.0+)?)$'
  and not(current_review->>'verdict'='PASS' and a.review->>'verdict'<>'PASS') then
  better:=not exists(select 1 from jsonb_each_text(current_review->'checks') old
   where case a.review->'checks'->>old.key when 'PASS' then 2 when 'UNCERTAIN' then 1 else 0 end
     < case old.value when 'PASS' then 2 when 'UNCERTAIN' then 1 else 0 end);
 end if;
 if better then
  d:=coalesce(a.day_result,j.manifest#>'{refinement,currentDay}');
  n:=coalesce(a.night_result,j.manifest#>'{refinement,currentNight}');
  final_status:=case when a.review->>'verdict'='PASS' then 'SUCCEEDED' else 'MANUAL_REVIEW' end;
  error:=case when final_status='SUCCEEDED' then null else 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' end;
 else
  d:=j.manifest#>'{refinement,currentDay}'; n:=j.manifest#>'{refinement,currentNight}';
  final_status:='MANUAL_REVIEW'; error:='MOCKUP_REFINEMENT_UNCHANGED';
 end if;
 if d='null'::jsonb then d:=null; end if;
 if n='null'::jsonb then n:=null; end if;
 perform private.complete_mockup_generation(j.id,p_lease_token,final_status,d,n,error,p_trace_id);
 update signage.mockup_generation_jobs set selected_attempt_no=1 where id=j.id and organization_id=j.organization_id;
 return jsonb_build_object('jobId',j.id::text,'status',final_status,'selection',case when better then 'BETTER' else 'UNCHANGED' end,
  'selectedAttemptNo',1);
end;
$$;

do $patch$ declare body text; begin
 body:=pg_get_functiondef('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)'::regprocedure);
 if (length(body)-length(replace(body,$old$  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$old$,'')))/length($old$  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$old$)<>1 then raise exception 'MOCKUP_COMPLETION_BASELINE_MISMATCH';end if;
 execute replace(body,$old$  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$old$,$new$  if v_job.manifest ? 'refinement' and p_status<>'SUCCEEDED' then
    p_day:=nullif(v_job.manifest#>'{refinement,currentDay}','null'::jsonb);
    p_night:=nullif(v_job.manifest#>'{refinement,currentNight}','null'::jsonb);
    p_status:='MANUAL_REVIEW'; p_error_code:='MOCKUP_REFINEMENT_UNCHANGED';
  end if;
  if v_job.cancellation_request is not null and p_status<>'SUCCEEDED' then
    select coalesce(a.day_result,a.candidate_day),coalesce(a.night_result,a.candidate_night)
      into p_day,p_night from signage.mockup_generation_attempts a
      where a.organization_id=v_job.organization_id and a.job_id=v_job.id
        and a.attempt_no=(v_job.cancellation_request->>'attemptNo')::integer;
    p_status:='MANUAL_REVIEW';p_error_code:='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED';
  end if;
  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$new$);
end;$patch$;

-- Keep actionable review language in the same Model Registry as the seven rules.
do $review_notes$ declare notes jsonb; failure_schema jsonb; instruction text; changed integer; begin
 failure_schema:=jsonb_build_object('type','ARRAY','items',jsonb_build_object('type','OBJECT',
  'required',jsonb_build_array('check','reason','fix'),'properties',jsonb_build_object(
   'check',jsonb_build_object('type','STRING','enum',jsonb_build_array('artworkIdentity','frontFaceShape','oldSignRemoved','dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance')),
   'reason',jsonb_build_object('type','STRING'),'fix',jsonb_build_object('type','STRING'))));
 notes:=jsonb_build_object('failures',failure_schema,'optimizationNotes',jsonb_build_object('type','STRING'));
 instruction:=' For every FAIL or UNCERTAIN acceptance check, return exactly one failures entry with its check name, a concrete reason describing the visible problem, and a precise image-edit instruction in fix. Do not invent an observation. State missing evidence explicitly. optimizationNotes summarizes those same fixes while preserving all passing checks and confirmed 2D shape/size. When all seven checks pass, verdict is PASS, failures is [], optimizationNotes is an empty string. Return these notes for the candidate; currentReview describes the saved baseline.';
 update private.ai_model_registry set prompt_template=prompt_template||instruction,
  output_schema=jsonb_set(jsonb_set(output_schema,'{properties}',(output_schema->'properties')||notes),'{required}',
   (output_schema->'required')||jsonb_build_array('failures','optimizationNotes')),
  request_limits=jsonb_set(jsonb_set(jsonb_set(request_limits,'{refinement,promptTemplate}',
    to_jsonb((request_limits#>>'{refinement,promptTemplate}')||instruction)),
   '{refinement,outputSchema,properties}',(request_limits#>'{refinement,outputSchema,properties}')||notes),
   '{refinement,outputSchema,required}',(request_limits#>'{refinement,outputSchema,required}')||jsonb_build_array('failures','optimizationNotes')),
  updated_at=now()
 where route_key='image.mockup.visual_review' and provider='GOOGLE' and purpose='SIGN_MOCKUP_VISUAL_REVIEW' and status='APPROVED';
 get diagnostics changed=row_count;
 if changed<>1 then raise exception 'MOCKUP_REVIEW_NOTES_ROUTE_MISMATCH';end if;
end;$review_notes$;
