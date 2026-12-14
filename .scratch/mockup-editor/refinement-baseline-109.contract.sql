-- Synthetic state-machine regression using existing hashes/rows. Execute only
-- in the reviewed four-migration ROLLBACK transaction, never as a data repair.
do $baseline_contract$
declare j signage.mockup_generation_jobs%rowtype; a signage.mockup_generation_attempts%rowtype;
 checks jsonb; base jsonb; candidate jsonb; frozen jsonb; current_score numeric;
 new_score numeric; expected text; output jsonb; scenario integer;
begin
 select * into j from signage.mockup_generation_jobs where id=109 and project_id=18 and sign_id=47
  and trace_id='2fc88545-b5f5-4db6-9e16-be13b36cb80d';
 select * into a from signage.mockup_generation_attempts where organization_id=j.organization_id
  and job_id=j.id and attempt_no=1;
 if j.id is null or a.candidate_day is null or a.candidate_night is null then
  raise exception 'BASELINE_REGRESSION_SCOPE_MISSING';end if;
 checks:='{"artworkIdentity":"PASS","frontFaceShape":"PASS","oldSignRemoved":"PASS","dayLightsOff":"PASS","nightSignPresent":"PASS","sceneConsistency":"PASS","returnAppearance":"PASS"}';
 perform set_config('request.jwt.claims','{"role":"service_role"}',true);
 for scenario in 1..3 loop
  begin
   if scenario=1 then frozen:='null';current_score:=0.8;new_score:=0.99;expected:='BETTER';
   elsif scenario=2 then frozen:=jsonb_build_object('verdict','PASS','confidence',0.8,'checks',checks);
    current_score:=0.1;new_score:=0.7;expected:='UNCHANGED';
   else frozen:=jsonb_build_object('verdict','PASS','confidence',0.8,'checks',checks);
    current_score:=0.999;new_score:=0.99;expected:='BETTER';end if;
   base:=jsonb_build_object('verdict','PASS','confidence',current_score,'checks',checks);
   candidate:=jsonb_build_object('verdict','PASS','confidence',new_score,'checks',checks);
   update signage.mockup_generation_attempts set state='REVIEWED',day_result=a.candidate_day,
    night_result=a.candidate_night,review=candidate,review_cost_micros=0,error_code=null,
    finished_at=now(),candidate_qa='{"DAY":true,"NIGHT":true}',refinement_current_review=base,
    refinement_comparison='{"verdict":"BETTER","confidence":0.99}'
    where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
   update signage.mockup_generation_jobs set status='RUNNING',lease_token=a.lease_token,
    selected_attempt_no=1,manifest=(j.manifest-'cardUpdate'-'approvedDayScene')||jsonb_build_object('refinement',
     jsonb_build_object('parentJobId',j.id::text,'currentDay',a.candidate_day,'currentNight',a.candidate_night,
      'currentReview',frozen,'required',jsonb_build_object('day',true,'night',true)))
    where organization_id=j.organization_id and id=j.id;
   output:=private.publish_mockup_refinement(j.id,a.lease_token,j.trace_id);
   if output->>'selection' is distinct from expected then
    raise exception 'baseline scenario % expected %, actual %',scenario,expected,output;end if;
   -- Revert each synthetic scenario, including any current pointer/events.
   raise exception using errcode='Z1090',message='BASELINE_CASE_ROLLBACK';
  exception when sqlstate 'Z1090' then null;end;
 end loop;
end;
$baseline_contract$;
