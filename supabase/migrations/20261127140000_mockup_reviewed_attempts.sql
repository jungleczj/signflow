-- source: supabase/schemas/124_mockup_reviewed_attempts.sql
-- One canonical job owns up to three primary candidate pairs and one evaluated
-- fallback pair. Each paid submission is recorded before the provider call.
update private.ai_model_registry
set request_limits = request_limits || jsonb_build_object(
  'retry_group_max_cost_micros', 8000000,
  'retry_primary_attempts', 3,
  'retry_fallback_attempts', 1
), updated_at = now()
where route_key = 'image.mockup.generate'
  and not (request_limits ? 'retry_group_max_cost_micros');

create table signage.mockup_generation_attempts (
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  attempt_no integer not null,
  lease_token uuid not null,
  phase text not null,
  route_key text not null references private.ai_model_registry(route_key) on delete restrict,
  model_id text not null,
  state text not null default 'CALL_STARTED',
  reserved_cost_micros bigint not null,
  generation_cost_micros bigint,
  review_cost_micros bigint,
  day_result jsonb,
  night_result jsonb,
  review jsonb,
  error_code text,
  trace_id text not null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (organization_id,job_id,attempt_no),
  unique (organization_id,job_id,lease_token),
  foreign key (organization_id,project_id,sign_id,photo_version_id,job_id)
    references signage.mockup_generation_jobs
      (organization_id,project_id,sign_id,photo_version_id,id) on delete restrict,
  constraint mockup_attempt_number_check check (attempt_no between 1 and 4),
  constraint mockup_attempt_phase_check check (
    (attempt_no <= 3 and phase = 'PRIMARY') or
    (attempt_no = 4 and phase = 'FALLBACK')),
  constraint mockup_attempt_state_check check (state in ('CALL_STARTED','REVIEWED','QA_FAILED')),
  constraint mockup_attempt_cost_check check (
    reserved_cost_micros between 0 and 8000000
    and (generation_cost_micros is null or generation_cost_micros between 0 and 8000000)
    and (review_cost_micros is null or review_cost_micros between 0 and 900000)
    and (generation_cost_micros is null or review_cost_micros is null
      or generation_cost_micros + review_cost_micros <= reserved_cost_micros)),
  constraint mockup_attempt_review_check check (
    (state = 'CALL_STARTED' and generation_cost_micros is null
      and review_cost_micros is null and day_result is null and night_result is null
      and review is null and error_code is null and finished_at is null)
    or (state = 'REVIEWED' and generation_cost_micros is not null
      and review_cost_micros is not null and jsonb_typeof(day_result) = 'object'
      and jsonb_typeof(review) = 'object' and error_code is null
      and finished_at is not null)
    or (state = 'QA_FAILED' and generation_cost_micros is not null
      and review_cost_micros is null and day_result is null and night_result is null
      and review is null and error_code is not null and finished_at is not null)),
  constraint mockup_attempt_trace_check check (char_length(trace_id) between 1 and 200)
);
alter table signage.mockup_generation_attempts enable row level security;
alter table signage.mockup_generation_attempts force row level security;
revoke all on signage.mockup_generation_attempts from public, anon, authenticated;

alter table signage.mockup_generation_jobs
  add column selected_attempt_no integer;
alter table signage.mockup_generation_jobs
  add constraint mockup_generation_selected_attempt_fk
  foreign key (organization_id,id,selected_attempt_no)
  references signage.mockup_generation_attempts(organization_id,job_id,attempt_no)
  on delete restrict;

-- A reviewed candidate is eligible only when its six visible checks all pass.
-- Confidence ranks eligible candidates; a high-confidence REJECT cannot win.
create function private.publish_best_mockup_generation_attempt(
  p_job_id bigint, p_lease_token uuid, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_best signage.mockup_generation_attempts%rowtype;
  v_current_job_id bigint;
begin
  select * into v_job from signage.mockup_generation_jobs
    where id = p_job_id for update;
  if not found or v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_JOB_STALE';
  end if;
  select * into v_best from signage.mockup_generation_attempts as attempt
  where attempt.organization_id = v_job.organization_id and attempt.job_id = p_job_id
    and attempt.state = 'REVIEWED' and attempt.review->>'verdict' = 'PASS'
    and attempt.review->'checks' = jsonb_build_object(
      'artworkIdentity','PASS','oldSignRemoved','PASS','dayLightsOff','PASS',
      'nightSignPresent','PASS','sceneConsistency','PASS','returnAppearance','PASS')
  order by (attempt.review->>'confidence')::numeric desc, attempt.attempt_no asc
  limit 1;
  if not found then
    perform private.complete_mockup_generation(
      p_job_id,p_lease_token,'MANUAL_REVIEW',null,null,
      'MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE',p_trace_id);
    return jsonb_build_object('jobId',p_job_id::text,'status','MANUAL_REVIEW',
      'selection','NONE','selectedAttemptNo',null);
  end if;
  if not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception using errcode='40001',message='MOCKUP_ATTEMPT_SOURCE_STALE';
  end if;
  perform 1 from signage.mockup_generation_jobs as newer
    where newer.organization_id = v_job.organization_id
      and newer.project_id = v_job.project_id
      and newer.sign_id = v_job.sign_id
      and newer.photo_version_id = v_job.photo_version_id
      and newer.id > p_job_id;
  if found then raise exception using errcode='40001',message='MOCKUP_ATTEMPT_SUPERSEDED'; end if;
  select current_pointer.job_id into v_current_job_id
    from signage.mockup_generation_current as current_pointer
    where current_pointer.organization_id = v_job.organization_id
      and current_pointer.project_id = v_job.project_id
      and current_pointer.sign_id = v_job.sign_id
      and current_pointer.photo_version_id = v_job.photo_version_id for update;
  if v_current_job_id is not null and v_current_job_id >= p_job_id then
    raise exception using errcode='40001',message='MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  perform private.complete_mockup_generation(
    p_job_id,p_lease_token,'SUCCEEDED',v_best.day_result,v_best.night_result,
    null,p_trace_id);
  update signage.mockup_generation_jobs
    set selected_attempt_no = v_best.attempt_no where id = p_job_id;
  insert into private.project_audit_events (
    organization_id,project_id,actor_user_id,action,before_state,after_state,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.actor_user_id,
    'MOCKUP_AI_VISUAL_REVIEW_PUBLISHED',
    jsonb_build_object('jobId',v_current_job_id::text),
    jsonb_build_object('jobId',p_job_id::text,'attemptNo',v_best.attempt_no,
      'confidence',v_best.review->'confidence','inputHash',v_best.review->>'inputHash',
      'outputHash',v_best.review->>'outputHash'),p_trace_id);
  return jsonb_build_object('jobId',p_job_id::text,'status','SUCCEEDED',
    'selection',case when (v_best.review->>'confidence')::numeric >= 0.95
      then 'HIGH_CONFIDENCE' else 'BEST_ELIGIBLE' end,
    'selectedAttemptNo',v_best.attempt_no);
end;
$$;
revoke all on function private.publish_best_mockup_generation_attempt(bigint,uuid,text)
  from public,anon,authenticated;
grant execute on function private.publish_best_mockup_generation_attempt(bigint,uuid,text)
  to service_role;

-- Called once after claim and before any paid image request. A repeated call
-- with the same lease is ambiguous and never issues another callable profile.
create function api.prepare_mockup_generation_attempt(
  p_job_id bigint,p_lease_token uuid,p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  if v_job.manifest ? 'cardUpdate'
    or coalesce(v_job.manifest->'spec' ? 'composition',false) then
    raise exception using errcode='55000',message='MOCKUP_ATTEMPT_UNSUPPORTED';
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
    or v_review_model.status <> 'APPROVED' or v_review_model.evaluated_at is null
    or v_review_model.evaluated_at > now()
    or v_review_model.unit_cost_micros is null
    or v_review_model.unit_cost_micros not between 1 and 900000 then
    raise exception using errcode='55000',message='MOCKUP_ATTEMPT_MODEL_NOT_READY';
  end if;
  v_budget := (v_primary.request_limits->>'retry_group_max_cost_micros')::bigint;
  if v_budget > 8000000 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_BUDGET_INVALID';
  end if;
  if v_primary_count < 3 then
    v_phase := 'PRIMARY';
    v_attempt_no := v_primary_count + 1;
    v_selected := v_primary;
    v_profile := v_job.profile_snapshot;
  elsif v_fallback_count = 0 then
    v_phase := 'FALLBACK';
    v_attempt_no := 4;
    for v_fallback in select value from jsonb_array_elements(
      coalesce(v_job.profile_snapshot->'fallbackProfiles','[]'::jsonb)) loop
      select * into v_selected from private.ai_model_registry
        where route_key=v_fallback->>'routeKey'
          and route_key like 'image.mockup.generate.fallback.%'
          and model_id=v_fallback->>'modelId'
          and provider='GOOGLE' and purpose='SIGN_MOCKUP'
          and status='APPROVED' and evaluated_at is not null
          and evaluated_at<=now() and unit_cost_micros is not null
          and request_limits->>'endpoint'=
            'https://generativelanguage.googleapis.com/v1beta/models/' || model_id || ':generateContent';
      exit when found;
    end loop;
    if v_selected.route_key is not null then v_profile := v_fallback; end if;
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
    'attemptNo',v_attempt_no,'phase',v_phase,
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
$$;
revoke all on function api.prepare_mockup_generation_attempt(bigint,uuid,text)
  from public,anon,authenticated;
grant execute on function api.prepare_mockup_generation_attempt(bigint,uuid,text)
  to service_role;

create function api.complete_mockup_generation_attempt(
  p_job_id bigint,p_lease_token uuid,p_attempt_no integer,
  p_day jsonb,p_night jsonb,p_review jsonb,
  p_generation_cost_micros bigint,p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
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
      'modelId','routeKey','usage','estimatedCostMicros','elapsedMs'] <> '{}'::jsonb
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
    or (p_review->'checks') - array['artworkIdentity','oldSignRemoved',
      'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance']
      <> '{}'::jsonb
    or (select count(*) from jsonb_object_keys(p_review->'checks')) <> 6 then
    raise exception using errcode='22023',message='MOCKUP_ATTEMPT_REVIEW_INVALID';
  end if;
  foreach v_check_name in array array['artworkIdentity','oldSignRemoved',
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
  if not found or v_model.status<>'APPROVED' or v_model.evaluated_at is null
    or v_model.evaluated_at>now() or v_model.provider<>'GOOGLE'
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
      v_job.organization_id::text || '/project-assets/' || p_day->>'hash'
    or p_day->>'mimeType' is distinct from 'image/png'
    or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
    or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
    or (v_job.night_prompt is null)<>(p_night is null)
    or (p_night is not null and (
      jsonb_typeof(p_night)<>'object'
      or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
      or p_night->>'path' is distinct from
        v_job.organization_id::text || '/project-assets/' || p_night->>'hash'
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
  if v_verdict='PASS' and (p_review->>'confidence')::numeric>=0.95 then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;
  select count(*) into v_primary_count from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and phase='PRIMARY' and state in ('REVIEWED','QA_FAILED');
  if v_attempt.phase='FALLBACK' or v_primary_count>=3 and v_verdict='PASS' then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;
  if v_primary_count>=3 then
    perform 1 from signage.mockup_generation_attempts as candidate
      where candidate.organization_id=v_job.organization_id
        and candidate.job_id=p_job_id and candidate.state='REVIEWED'
        and candidate.review->>'verdict'='PASS';
    if found then
      v_result:=private.publish_best_mockup_generation_attempt(
        p_job_id,p_lease_token,p_trace_id);
      return v_result || jsonb_build_object('replayed',false);
    end if;
  end if;
  -- Requeue the same canonical job after a known completed, reviewed result.
  -- A fresh claim creates a new lease. No terminal Realtime event is sent.
  update signage.mockup_generation_jobs set status='QUEUED',lease_token=null,
    started_at=null,profile_snapshot=null,ready_at=now(),error_code=null
    where id=p_job_id;
  return jsonb_build_object('jobId',p_job_id::text,'status','QUEUED',
    'selection',case when v_primary_count>=3 then 'TRY_EVALUATED_FALLBACK'
      else 'RETRY_PRIMARY' end,'selectedAttemptNo',null,'replayed',false);
end;
$$;
revoke all on function api.complete_mockup_generation_attempt(
  bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)
  from public,anon,authenticated;
grant execute on function api.complete_mockup_generation_attempt(
  bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)
  to service_role;

-- A known, deterministic image-QA rejection can consume a bounded retry.
-- Transport timeout, uncertain provider submission, and missing cost evidence
-- are intentionally excluded; they must never cause another paid request.
create function api.fail_mockup_generation_attempt(
  p_job_id bigint,p_lease_token uuid,p_attempt_no integer,
  p_error_code text,p_generation_cost_micros bigint,p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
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
      'MOCKUP_NIGHT_SIGN_NOT_LIT','MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED',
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
  select count(*) into v_primary_count from signage.mockup_generation_attempts
    where organization_id=v_job.organization_id and job_id=p_job_id
      and phase='PRIMARY' and state in ('REVIEWED','QA_FAILED');
  if v_attempt.phase='FALLBACK' or v_primary_count>=3 and exists (
    select 1 from signage.mockup_generation_attempts as candidate
    where candidate.organization_id=v_job.organization_id
      and candidate.job_id=p_job_id and candidate.state='REVIEWED'
      and candidate.review->>'verdict'='PASS') then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;
  update signage.mockup_generation_jobs set status='QUEUED',lease_token=null,
    started_at=null,profile_snapshot=null,ready_at=now(),error_code=null
    where id=p_job_id;
  return jsonb_build_object('jobId',p_job_id::text,'status','QUEUED',
    'selection',case when v_primary_count>=3 then 'TRY_EVALUATED_FALLBACK'
      else 'RETRY_PRIMARY' end,'selectedAttemptNo',null,'replayed',false);
end;
$$;
revoke all on function api.fail_mockup_generation_attempt(
  bigint,uuid,integer,text,bigint,text) from public,anon,authenticated;
grant execute on function api.fail_mockup_generation_attempt(
  bigint,uuid,integer,text,bigint,text) to service_role;
