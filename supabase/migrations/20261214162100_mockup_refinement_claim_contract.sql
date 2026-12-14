-- source: supabase/schemas/202_mockup_refinement_claim_contract.sql
-- 193 replaced claim_mockup_generation and accidentally omitted 184's frozen
-- refinement envelope. Restore frozen inputs and active membership guards;
-- retain lease ownership, images and billing, with the requested five-minute expiry.
do $refinement_claim_contract$
declare body text; old text;
begin
 body:=pg_get_functiondef('private.claim_mockup_generation(bigint)'::regprocedure);
 old:='''profile'',v_job.profile_snapshot)';
 if position(old in body)=0 or position('''refinement'',v_job.manifest->''refinement''' in body)>0 then
  raise exception 'MOCKUP_REFINEMENT_CLAIM_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'''profile'',v_job.profile_snapshot,''refinement'',v_job.manifest->''refinement'')');
 old:='if v_job.status = ''QUEUED'' and v_job.created_at < now() - interval ''2 minutes'' then';
 if position(old in body)=0 then raise exception 'MOCKUP_REFINEMENT_EXPIRY_BASELINE_MISMATCH';end if;
 body:=replace(body,old,'if v_job.status = ''QUEUED'' and ((v_job.ready_at is null and v_job.created_at < now() - interval ''5 minutes'') or (v_job.ready_at is not null and v_job.ready_at <= now() - interval ''5 minutes'')) then');
 old:='if v_job.status = ''RUNNING'' and v_job.started_at < now() - interval ''6 minutes'' then';
 if position(old in body)=0 then raise exception 'MOCKUP_REFINEMENT_LEASE_BASELINE_MISMATCH';end if;
 body:=replace(body,old,$membership$if not exists(select 1 from app.organization_members m join app.organizations o on o.id=m.organization_id
    where m.organization_id=v_job.organization_id and m.user_id=v_job.actor_user_id
      and m.status='active' and o.status='active') then
    raise exception using errcode='42501',message='MOCKUP_WORKER_DENIED';end if;
  if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '5 minutes' then$membership$);
 execute body;

 -- A saved candidate can fail deterministic QA even when the reviewer passes.
 -- Carry that actual error into the next edit instead of repeating the prompt.
 body:=pg_get_functiondef('private.start_mockup_refinement_with_trigger(bigint,uuid,bigint,text,text,text,text,text)'::regprocedure);
 old:='''previousQaFailure'',coalesce(a.error_code,j.manifest#>>''{refinement,previousQaFailure}'')';
 if position(old in body)=0 then raise exception 'MOCKUP_REFINEMENT_FEEDBACK_BASELINE_MISMATCH';end if;
 execute replace(body,old,'''previousQaFailure'',coalesce(a.error_code,a.day_result->>''qaFailureCode'',a.night_result->>''qaFailureCode'',j.manifest#>>''{refinement,previousQaFailure}'')');
end;
$refinement_claim_contract$;
