-- Synthetic timeout/read/reload scenarios in the four-migration ROLLBACK only.
do $timeout_contract$
declare j signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
 result jsonb; reloaded jsonb; scenario integer; expected_error text; expected_day text;
begin
 select * into j from signage.mockup_generation_jobs where id=109 and project_id=18 and sign_id=47
  and trace_id='2fc88545-b5f5-4db6-9e16-be13b36cb80d';
 select * into a from signage.mockup_generation_attempts where organization_id=j.organization_id
  and job_id=j.id and attempt_no=1;
 if j.id is null or a.candidate_day is null or a.candidate_night is null then
  raise exception 'TIMEOUT_REGRESSION_SCOPE_MISSING';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',j.actor_user_id)::text,true);
 for scenario in 1..2 loop
  begin
   update signage.mockup_generation_jobs set status='RUNNING',started_at=now()-interval '6 minutes',
    day_result=null,night_result=null,error_code=null,selected_attempt_no=null,
    manifest=(j.manifest-'refinement')||case when scenario=2 then jsonb_build_object('refinement',
     jsonb_build_object('currentDay',a.candidate_day,'currentNight',a.candidate_night,
      'required',jsonb_build_object('day',false,'night',true))) else '{}'::jsonb end
    where organization_id=j.organization_id and id=j.id;
   expected_error:=case when scenario=1 then 'MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED' else 'MOCKUP_REFINEMENT_UNCHANGED' end;
   result:=private.read_mockup_generation(j.project_id,j.id,null,null);
   if result->>'status'<>'MANUAL_REVIEW' or result->>'errorCode' is distinct from expected_error
    or result->>'dayHash' is distinct from a.candidate_day->>'hash'
    or result->>'nightHash' is distinct from a.candidate_night->>'hash' then
    raise exception 'timeout scenario % lost stored or retained pixels',scenario;end if;
   reloaded:=private.read_mockup_generation(j.project_id,null,j.sign_id,j.photo_version_id);
   if reloaded->>'id' is distinct from j.id::text or reloaded->>'dayHash' is distinct from result->>'dayHash'
    or reloaded->>'nightHash' is distinct from result->>'nightHash' then
    raise exception 'timeout candidate must survive latest-photo reload';end if;
   if exists(select 1 from signage.mockup_generation_current where job_id=j.id) then
    raise exception 'timeout must not approve a candidate';end if;
   raise exception using errcode='Z1091',message='TIMEOUT_CASE_ROLLBACK';
  exception when sqlstate 'Z1091' then null;end;
 end loop;
end;
$timeout_contract$;
