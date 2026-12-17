-- source: supabase/schemas/206_mockup_interrupted_refinement.sql
-- The last automatic edit can fail before publish_mockup_refinement runs.
-- Freeze its best prior pair while the worker still has authority to rank.
-- A subsequent expiry read never needs access to attempts or to the selector.
create function private.keep_interrupted_mockup_pair()
returns trigger language plpgsql security invoker set search_path='' as $$
declare winner jsonb;
begin
  if old.status='QUEUED' and new.status='QUEUED' and old.ready_at is null and new.ready_at is not null then
    new.manifest:=new.manifest-'automaticFallback';
    if auth.jwt()->>'role'='service_role' and new.cancellation_request is null then
      -- 204 returns null unless the server-owned parent chain has depth three.
      winner:=private.best_mockup_automatic_chain_candidate(old.id);
      if winner is not null then
        new.manifest:=new.manifest||jsonb_build_object('automaticFallback',winner);
      end if;
    end if;
    return new;
  end if;

  winner:=old.manifest->'automaticFallback';
  if new.manifest#>>'{automaticFallback,completionHash}' is not null then
    winner:=winner||jsonb_build_object('completionHash',new.manifest#>>'{automaticFallback,completionHash}');
  end if;
  new.manifest:=new.manifest-'automaticFallback';
  if jsonb_typeof(winner) is distinct from 'object'
    or old.cancellation_request is not null or new.cancellation_request is not null or new.manifest ? 'automaticSelection'
    or not coalesce(
      (new.status='MANUAL_REVIEW' and new.error_code in ('MOCKUP_REFINEMENT_UNCHANGED','MOCKUP_PAID_SUBMISSION_AMBIGUOUS'))
      or (new.status='FAILED' and new.error_code='MOCKUP_QUEUE_EXPIRED'),false)
    or not exists(select 1 from app.organization_members m join app.organizations o on o.id=m.organization_id
      where m.organization_id=old.organization_id and m.user_id=old.actor_user_id and m.status='active' and o.status='active')
    or private.mockup_generation_source_is_current(old.organization_id,old.project_id,old.sign_id,
      old.photo_version_id,old.cleanup_version_id) is not true
    or private.mockup_artwork_is_active_for_photo(old.organization_id,old.project_id,old.sign_id,
      old.photo_version_id,old.artwork_version_id) is not true
    or exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=old.organization_id
      and newer.project_id=old.project_id and newer.sign_id=old.sign_id
      and newer.photo_version_id=old.photo_version_id and newer.id>old.id)
    then return new;
  end if;

  -- Never attribute an older pair to the interrupted attempt or mark it accepted.
  new.status:='MANUAL_REVIEW';
  new.error_code:='MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED';
  new.selected_attempt_no:=old.selected_attempt_no;
  new.day_result:=winner->'day';
  new.night_result:=nullif(winner->'night','null'::jsonb);
  new.manifest:=new.manifest||jsonb_build_object('automaticSelection',winner);
  return new;
end;
$$;
revoke all on function private.keep_interrupted_mockup_pair() from public,anon,authenticated,service_role;

-- Only the ready transition and a pending fallback's terminal transition.
-- A normal selection, PASS, manual click or Cancel retains its own result.
create trigger mockup_interrupted_refinement
before update of ready_at,status on signage.mockup_generation_jobs
for each row when (
  old.manifest#>>'{refinement,trigger}'='AUTOMATIC' and (
    (old.status='QUEUED' and old.ready_at is null and new.ready_at is not null)
    or (old.ready_at is not null and old.manifest ? 'automaticFallback' and old.status in ('QUEUED','RUNNING')
      and new.status in ('MANUAL_REVIEW','FAILED','SUCCEEDED'))
  )
) execute function private.keep_interrupted_mockup_pair();

-- The old replay guard compares the stored images with the submitted ones.
-- On fallback those differ. Bind the unchanged command to lease, trace and
-- original arguments, without storing any extra image or prompt.
do $completion$
declare body text; anchor text;
begin
  body:=pg_get_functiondef('private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)'::regprocedure);
  anchor:=$anchor$  if v_job.status = p_status and v_job.lease_token = p_lease_token$anchor$;
  if position(anchor in body)=0 or position('{automaticSelection,completionHash}' in body)>0 then
    raise exception 'MOCKUP_INTERRUPTED_REPLAY_BASELINE_MISMATCH';
  end if;
  body:=replace(body,anchor,$replay$  if v_job.manifest ? 'automaticFallback'
    and (p_lease_token is null or v_job.lease_token is distinct from p_lease_token) then
    raise exception using errcode='40001',message='MOCKUP_JOB_STALE';
  end if;
  if v_job.status='MANUAL_REVIEW' and v_job.manifest#>>'{automaticSelection,completionHash}' is not null then
    if p_status=v_job.status and v_job.lease_token = p_lease_token and v_job.trace_id = p_trace_id
      and v_job.manifest#>>'{automaticSelection,completionHash}'=encode(sha256(convert_to(
        jsonb_build_array(p_day,p_night,p_error_code)::text,'UTF8')),'hex') then return;end if;
    raise exception using errcode='40001',message='MOCKUP_JOB_STALE';
  end if;
$replay$||anchor);
  anchor:=$anchor$  if v_job.manifest ? 'refinement' and p_status<>'SUCCEEDED' then$anchor$;
  if position(anchor in body)=0 then raise exception 'MOCKUP_INTERRUPTED_FALLBACK_BASELINE_MISMATCH';end if;
  body:=replace(body,anchor,$remember$  if p_status='MANUAL_REVIEW' and v_job.manifest ? 'automaticFallback'
    and v_job.cancellation_request is null and not (v_job.manifest ? 'automaticSelection') then
    v_job.manifest:=jsonb_set(v_job.manifest,'{automaticFallback,completionHash}',
      to_jsonb(encode(sha256(convert_to(jsonb_build_array(p_day,p_night,p_error_code)::text,'UTF8')),'hex')));
  end if;
$remember$||anchor);
  anchor:=$anchor$  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,$anchor$;
  if position(anchor in body)=0 then raise exception 'MOCKUP_INTERRUPTED_COMPLETION_BASELINE_MISMATCH';end if;
  execute replace(body,anchor,anchor||$store$
    manifest=case when v_job.manifest#>>'{automaticFallback,completionHash}' is not null then v_job.manifest else manifest end,$store$);
end;
$completion$;

-- Reconciliation labels incomplete attempts QA_FAILED so future work can
-- proceed. That bookkeeping code is never a visual judgment on saved pixels.
do $feedback$
declare body text; anchor text;
begin
  body:=pg_get_functiondef('private.best_mockup_automatic_chain_candidate(bigint)'::regprocedure);
  anchor:=$input$and attempt.state in ('REVIEWED','QA_FAILED')$input$;
  if position(anchor in body)=0 then raise exception 'MOCKUP_INTERRUPTED_RANK_BASELINE_MISMATCH';end if;
  execute replace(body,anchor,anchor||$exclude$
    and attempt.error_code is distinct from 'MOCKUP_ATTEMPT_ORPHANED'$exclude$);

  body:=pg_get_functiondef('private.start_mockup_refinement_with_trigger(bigint,uuid,bigint,text,text,text,text,text)'::regprocedure);
  anchor:=$input$ v_result:=private.start_mockup_generation(p_actor_user_id,p_project_id,j.sign_id,j.photo_version_id,$input$;
  if position(anchor in body)=0 then raise exception 'MOCKUP_INTERRUPTED_FEEDBACK_BASELINE_MISMATCH';end if;
  -- A null review belongs to the selected pair too. Never borrow the last
  -- attempt's notes, confidence or error for another pair.
  execute replace(body,anchor,$selected$ if j.manifest ? 'automaticSelection' then
  v_manifest:=jsonb_set(v_manifest,'{refinement}',(v_manifest->'refinement')||jsonb_build_object(
    'currentReview',j.manifest#>'{automaticSelection,review}',
    'previousReview',j.manifest#>'{automaticSelection,review}',
    'previousQaFailure',j.manifest#>>'{automaticSelection,qaFailure}'));
 elsif v_manifest#>>'{refinement,previousQaFailure}'='MOCKUP_ATTEMPT_ORPHANED' then
  v_manifest:=v_manifest#-'{refinement,previousQaFailure}';
 end if;
$selected$||anchor);
end;
$feedback$;
