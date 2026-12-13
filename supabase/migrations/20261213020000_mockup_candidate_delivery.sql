-- source: supabase/schemas/183_mockup_candidate_delivery.sql
-- Preserve unapproved model candidates separately from accepted publication.
alter table signage.mockup_generation_attempts
  add column candidate_day jsonb,
  add column candidate_night jsonb,
  add column candidate_qa jsonb not null default '{}'::jsonb;

create function api.record_mockup_generation_candidate(
  p_job_id bigint, p_lease_token uuid, p_attempt_no integer, p_mode text, p_result jsonb,
  p_qa_passed boolean
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_job signage.mockup_generation_jobs%rowtype;
  v_attempt signage.mockup_generation_attempts%rowtype;
  v_previous jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';
  end if;
  if p_job_id is null or p_lease_token is null or p_attempt_no not between 1 and 3
    or p_attempt_no is null or p_mode not in ('DAY','NIGHT') or p_mode is null
    or jsonb_typeof(p_result) is distinct from 'object'
    or coalesce(p_result->>'hash','') !~ '^[0-9a-f]{64}$'
    or p_result->>'mimeType' is distinct from 'image/png'
    or coalesce(p_result->>'widthPixels','') !~ '^[1-9][0-9]{0,4}$'
    or coalesce(p_result->>'heightPixels','') !~ '^[1-9][0-9]{0,4}$'
    or jsonb_typeof(p_result->'usage') is distinct from 'object'
    or coalesce(p_result->>'elapsedMs','') !~ '^[0-9]{1,7}$'
    or pg_column_size(p_result)>65536 then
    raise exception using errcode='22023',message='MOCKUP_CANDIDATE_INVALID';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id=p_job_id for update;
  if not found or v_job.status<>'RUNNING' or v_job.lease_token is distinct from p_lease_token
    or not exists(select 1 from app.organization_members m join app.organizations o on o.id=m.organization_id
      where m.organization_id=v_job.organization_id and m.user_id=v_job.actor_user_id
      and m.status='active' and o.status='active')
    or not private.mockup_generation_source_is_current(v_job.organization_id,v_job.project_id,
      v_job.sign_id,v_job.photo_version_id,v_job.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(v_job.organization_id,v_job.project_id,
      v_job.sign_id,v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception using errcode='40001',message='MOCKUP_CANDIDATE_STALE';
  end if;
  if p_result->>'path' is distinct from v_job.organization_id::text || '/project-assets/' || (p_result->>'hash')
    or (p_mode='NIGHT' and v_job.night_prompt is null)
    or not exists(select 1 from storage.objects o where o.bucket_id='project-assets'
      and o.name=p_result->>'path') then
    raise exception using errcode='22023',message='MOCKUP_CANDIDATE_INVALID';
  end if;
  select * into v_attempt from signage.mockup_generation_attempts a
    where a.organization_id=v_job.organization_id and a.project_id=v_job.project_id
      and a.sign_id=v_job.sign_id and a.photo_version_id=v_job.photo_version_id
      and a.job_id=p_job_id and a.attempt_no=p_attempt_no and a.lease_token=p_lease_token
      and a.state='CALL_STARTED' for update;
  if not found then raise exception using errcode='40001',message='MOCKUP_CANDIDATE_STALE'; end if;
  v_previous := case p_mode when 'DAY' then v_attempt.candidate_day else v_attempt.candidate_night end;
  if v_previous is not null then
    if v_previous<>p_result then
    raise exception using errcode='23505',message='MOCKUP_CANDIDATE_IDEMPOTENCY_CONFLICT';
    end if;
  end if;
  update signage.mockup_generation_attempts set
    candidate_day=case when p_mode='DAY' then p_result else candidate_day end,
    candidate_night=case when p_mode='NIGHT' then p_result else candidate_night end,
    candidate_qa=candidate_qa || jsonb_build_object(p_mode,
      coalesce((candidate_qa->>p_mode)::boolean,false) or coalesce(p_qa_passed,false))
    where organization_id=v_job.organization_id and job_id=p_job_id and attempt_no=p_attempt_no;
  return true;
end;
$$;
revoke all on function api.record_mockup_generation_candidate(bigint,uuid,integer,text,jsonb,boolean)
  from public, anon, authenticated;
grant execute on function api.record_mockup_generation_candidate(bigint,uuid,integer,text,jsonb,boolean)
  to service_role;

-- Known output-QA failures remain rejected for publication. The best available
-- pair may still be shown to its owner and improved by a paid Refine command.
do $candidate_delivery$
declare v_patch record; v_fn regprocedure; v_body text;
begin
  for v_patch in select * from (values
  ('api.prepare_mockup_generation_attempt(bigint,uuid,text)',
$old$'attemptNo',v_attempt_no,'phase',v_phase,$old$,
$new$'attemptNo',v_attempt_no,'phase',v_phase,'retainCandidates',true,$new$),
  ('private.publish_best_mockup_generation_attempt(bigint,uuid,text)',
$old$  if not found then
    perform private.complete_mockup_generation(
      p_job_id,p_lease_token,'MANUAL_REVIEW',null,null,
      'MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE',p_trace_id);
    return jsonb_build_object('jobId',p_job_id::text,'status','MANUAL_REVIEW',
      'selection','NONE','selectedAttemptNo',null);
  end if;$old$,
$new$  if not found then
    select * into v_best from signage.mockup_generation_attempts as a
    where a.organization_id=v_job.organization_id and a.job_id=p_job_id
      and private.mockup_generation_source_is_current(v_job.organization_id,v_job.project_id,
        v_job.sign_id,v_job.photo_version_id,v_job.cleanup_version_id)
      and private.mockup_artwork_is_active_for_photo(v_job.organization_id,v_job.project_id,
        v_job.sign_id,v_job.photo_version_id,v_job.artwork_version_id)
      and a.state in ('REVIEWED','QA_FAILED') and a.attempt_no between 1 and 3
      and (coalesce(a.day_result,a.candidate_day) is not null
        or coalesce(a.night_result,a.candidate_night) is not null)
    order by
      ((coalesce(a.day_result,a.candidate_day) is not null)::integer
        +(coalesce(a.night_result,a.candidate_night) is not null)::integer) desc,
      (a.review is not null) desc,
      (select count(*) from jsonb_each_text(coalesce(a.review->'checks','{}'::jsonb)) c where c.value='PASS') desc,
      (select count(*) from jsonb_each_text(coalesce(a.review->'checks','{}'::jsonb)) c where c.value='FAIL') asc,
      (a.day_preview_hash is not null) desc,
      a.attempt_no asc limit 1;
    if found then
      perform private.complete_mockup_generation(p_job_id,p_lease_token,'MANUAL_REVIEW',
        coalesce(v_best.day_result,v_best.candidate_day),coalesce(v_best.night_result,v_best.candidate_night),
        'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED',p_trace_id);
      update signage.mockup_generation_jobs set selected_attempt_no=v_best.attempt_no
        where organization_id=v_job.organization_id and id=p_job_id;
      return jsonb_build_object('jobId',p_job_id::text,'status','MANUAL_REVIEW',
        'selection','BEST_AVAILABLE','selectedAttemptNo',v_best.attempt_no);
    end if;
    perform private.complete_mockup_generation(
      p_job_id,p_lease_token,'MANUAL_REVIEW',null,null,
      'MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE',p_trace_id);
    return jsonb_build_object('jobId',p_job_id::text,'status','MANUAL_REVIEW',
      'selection','NONE','selectedAttemptNo',null);
  end if;$new$)
  ) as edits(signature,old_text,new_text) loop
    v_fn:=to_regprocedure(v_patch.signature);
    if v_fn is null then raise exception 'MOCKUP_CANDIDATE_MISSING_FUNCTION'; end if;
    v_body:=pg_get_functiondef(v_fn);
    if (length(v_body)-length(replace(v_body,v_patch.old_text,'')))/length(v_patch.old_text)<>1 then
      raise exception 'MOCKUP_CANDIDATE_BASELINE_MISMATCH';
    end if;
    execute replace(v_body,v_patch.old_text,v_patch.new_text);
  end loop;
end;
$candidate_delivery$;
