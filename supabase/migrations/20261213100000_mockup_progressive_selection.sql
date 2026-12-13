-- source: supabase/schemas/189_mockup_progressive_selection.sql
-- First saved pixels are visible before QA. Reviews can improve the selection;
-- a user's stop request freezes one complete same-attempt pair, not its approval.
alter table signage.mockup_generation_jobs add column cancellation_request jsonb
  check (cancellation_request is null or (
    jsonb_typeof(cancellation_request)='object'
    and cancellation_request ?& array['candidateId','attemptNo','idempotencyKey','requestedAt']
    and cancellation_request->>'candidateId' ~ '^[a-f0-9]{32}$'
    and cancellation_request->>'attemptNo' ~ '^[1-3]$'
    and char_length(cancellation_request->>'idempotencyKey') between 1 and 128));

create function private.mockup_candidate_improves(p_new jsonb,p_old jsonb,p_night boolean)
returns boolean language plpgsql immutable set search_path='' as $$
declare k text; n integer; o integer; improved boolean:=false;
begin
  -- A later unreviewed image never displaces the first visible image.
  if p_new->>'state' is distinct from 'REVIEWED'
    or not private.mockup_review_shape(p_new->'review') then return false; end if;
  foreach k in array array['day','night'] loop
    if k='night' and not p_night then continue; end if;
    if coalesce(nullif(p_new->(k||'_result'),'null'::jsonb),nullif(p_new->('candidate_'||k),'null'::jsonb),'null'::jsonb)='null'::jsonb
      then return false; end if;
    n:=case when p_new#>>array['candidate_qa',upper(k)]='false' then 0 else 2 end;
    o:=case when coalesce(nullif(p_old->(k||'_result'),'null'::jsonb),nullif(p_old->('candidate_'||k),'null'::jsonb),'null'::jsonb)='null'::jsonb then 0
      when p_old#>>array['candidate_qa',upper(k)]='true' then 2
      when p_old->>'state' in ('REVIEWED','QA_FAILED') and p_old#>>array['candidate_qa',upper(k)]='false' then 0
      when p_old->>'state'='REVIEWED' then 2 else 1 end;
    if n<o then return false; end if;
    improved:=improved or n>o;
  end loop;
  foreach k in array array['artworkIdentity','oldSignRemoved','dayLightsOff',
    'nightSignPresent','sceneConsistency','returnAppearance'] loop
    if k='nightSignPresent' and not p_night then continue; end if;
    n:=case p_new#>>array['review','checks',k] when 'PASS' then 2 when 'FAIL' then 0 else 1 end;
    o:=case p_old#>>array['review','checks',k] when 'PASS' then 2 when 'FAIL' then 0 else 1 end;
    if n<o then return false; end if;
    improved:=improved or n>o;
  end loop;
  return improved;
end;
$$;
revoke all on function private.mockup_candidate_improves(jsonb,jsonb,boolean) from public,anon,authenticated,service_role;

create function private.select_mockup_generation_attempt(p_job_id bigint)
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
revoke all on function private.select_mockup_generation_attempt(bigint) from public,anon,authenticated,service_role;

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

create function api.cancel_mockup_generation(p_project_id bigint,p_job_id bigint,p_actor_user_id uuid,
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
revoke all on function api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text) from public,anon,authenticated;
grant execute on function api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text) to service_role;

-- Patch installed functions only at unique anchors; preserve composition,
-- quota, source, lease and review-evidence checks from prior deployed sources.
do $progressive_selection$
declare p record; fn regprocedure; body text;
begin
  for p in select * from (values
  ('api.prepare_mockup_generation_attempt(bigint,uuid,text)',
    $old$  if v_primary_count < 3 then$old$,
    $new$  if v_job.cancellation_request is not null then
    v_result:=private.publish_best_mockup_generation_attempt(p_job_id,p_lease_token,p_trace_id);
    return v_result||jsonb_build_object('state','TERMINAL');
  end if;
  if v_primary_count < 3 then$new$),
  ('api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)',
    $old$  if v_verdict='PASS' and (p_review->>'confidence')::numeric>=0.95 then$old$,
    $new$  if v_job.cancellation_request is not null then
    return private.publish_best_mockup_generation_attempt(p_job_id,p_lease_token,p_trace_id)||jsonb_build_object('replayed',false);
  end if;
  if v_verdict='PASS' and (p_review->>'confidence')::numeric>=0.95 then$new$),
  ('api.fail_mockup_generation_attempt(bigint,uuid,integer,text,bigint,text)',
    $old$  if v_attempt.phase='FALLBACK' or v_primary_count>=3 then$old$,
    $new$  if v_job.cancellation_request is not null then
    return private.publish_best_mockup_generation_attempt(p_job_id,p_lease_token,p_trace_id)||jsonb_build_object('replayed',false);
  end if;
  if v_attempt.phase='FALLBACK' or v_primary_count>=3 then$new$),
  ('api.start_mockup_refinement(bigint,uuid,bigint,text,text,text,text)',
    $old$  order by attempt_no desc limit 1;$old$,
    $new$  order by (attempt_no=j.selected_attempt_no) desc nulls last,attempt_no desc limit 1;$new$),
  ('api.start_mockup_refinement(bigint,uuid,bigint,text,text,text,text)',
    $old$coalesce(a.error_code,j.manifest#>>'{refinement,previousQaFailure}')$old$,
    $new$coalesce(a.error_code,j.cancellation_request->>'reviewFailure',j.manifest#>>'{refinement,previousQaFailure}')$new$),
  ('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)',
    $old$  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$old$,
    $new$  if v_job.cancellation_request is not null and p_status<>'SUCCEEDED' then
    select coalesce(a.day_result,a.candidate_day),coalesce(a.night_result,a.candidate_night)
      into p_day,p_night from signage.mockup_generation_attempts a
      where a.organization_id=v_job.organization_id and a.job_id=v_job.id
        and a.attempt_no=(v_job.cancellation_request->>'attemptNo')::integer;
    if p_error_code is not null and p_error_code<>'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' then
      update signage.mockup_generation_jobs set cancellation_request=cancellation_request||jsonb_build_object('reviewFailure',p_error_code)
        where organization_id=v_job.organization_id and id=v_job.id;
    end if;
    p_status:='MANUAL_REVIEW'; p_error_code:='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED';
    update signage.mockup_generation_jobs set selected_attempt_no=(v_job.cancellation_request->>'attemptNo')::integer
      where organization_id=v_job.organization_id and id=v_job.id;
  end if;
  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$new$)
  ) as edits(signature,old_text,new_text) loop
    fn:=to_regprocedure(p.signature); body:=pg_get_functiondef(fn);
    if fn is null or (length(body)-length(replace(body,p.old_text,'')))/length(p.old_text)<>1 then
      raise exception 'MOCKUP_PROGRESSIVE_BASELINE_MISMATCH %',p.signature; end if;
    execute replace(body,p.old_text,p.new_text);
  end loop;
end;
$progressive_selection$;
