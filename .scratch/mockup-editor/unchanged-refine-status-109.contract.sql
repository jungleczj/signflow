-- Scoped regression in the four-migration ROLLBACK preflight only.
-- Reuse the reported job; no tenant, account, image or paid request is created.
do $unchanged_contract$
declare j signage.mockup_generation_jobs%rowtype;
 a signage.mockup_generation_attempts%rowtype; checks jsonb; required jsonb; actual jsonb;
begin
 select * into j from signage.mockup_generation_jobs
  where id=109 and project_id=18 and sign_id=47
   and trace_id='2fc88545-b5f5-4db6-9e16-be13b36cb80d' for update;
 if not found then raise exception 'UNCHANGED_REGRESSION_SCOPE_MISSING';end if;
 select * into a from signage.mockup_generation_attempts
  where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 if a.candidate_day is null or a.candidate_night is null then
  raise exception 'UNCHANGED_REGRESSION_CANDIDATE_MISSING';end if;
 checks:='{"artworkIdentity":"PASS","frontFaceShape":"PASS","oldSignRemoved":"PASS","dayLightsOff":"PASS","nightSignPresent":"PASS","sceneConsistency":"PASS","returnAppearance":"PASS"}';
 update signage.mockup_generation_attempts set candidate_qa='{}'
  where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 for required in select value from jsonb_array_elements(
  '[{"day":false,"night":true},{"day":true,"night":false},{"day":true,"night":true}]') loop
  update signage.mockup_generation_jobs set selected_attempt_no=1,
   day_result=a.candidate_day,night_result=a.candidate_night,status='MANUAL_REVIEW',
   error_code='MOCKUP_REFINEMENT_UNCHANGED',manifest=j.manifest||jsonb_build_object('refinement',
    jsonb_build_object('required',required,'currentReview',jsonb_build_object('verdict','PASS','confidence',0.9,'checks',checks)))
   where organization_id=j.organization_id and id=j.id;
  actual:=private.mockup_refinement_required(j.id);
  if actual is distinct from required then
   raise exception 'UNCHANGED must retain frozen requirements, expected %, actual %',required,actual;end if;
 end loop;
 -- A rejected candidate's passing QA cannot qualify the retained parent pixels.
 update signage.mockup_generation_attempts set candidate_qa='{"DAY":true,"NIGHT":true}'
  where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 update signage.mockup_generation_jobs set manifest=jsonb_set(manifest,'{refinement,required}',
  '{"day":false,"night":true}') where organization_id=j.organization_id and id=j.id;
 if private.mockup_refinement_required(j.id) is distinct from '{"day":false,"night":true}'::jsonb then
  raise exception 'discarded candidate QA must not qualify unchanged images';end if;
 update signage.mockup_generation_jobs set manifest=jsonb_set(manifest,'{refinement,required}',
  '{"day":"false","night":null}') where organization_id=j.organization_id and id=j.id;
 if private.mockup_refinement_required(j.id) is distinct from '{"day":true,"night":true}'::jsonb then
  raise exception 'malformed frozen requirements must not become qualified';end if;
 -- A first persisted baseline can add a real failed check to legacy QA-only
 -- requirements. The retained DAY must then also be editable on the next click.
 update signage.mockup_generation_attempts set refinement_current_review=jsonb_build_object(
  'verdict','REJECT','confidence',0.8,'checks',checks||'{"frontFaceShape":"FAIL"}'::jsonb)
  where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 update signage.mockup_generation_jobs set manifest=jsonb_set(jsonb_set(manifest,
  '{refinement,required}','{"day":false,"night":true}'),'{refinement,currentReview}','null')
  where organization_id=j.organization_id and id=j.id;
 if private.mockup_refinement_required(j.id) is distinct from '{"day":true,"night":true}'::jsonb then
  raise exception 'first baseline failed geometry must mark both retained modes for refinement';end if;
end;
$unchanged_contract$;
