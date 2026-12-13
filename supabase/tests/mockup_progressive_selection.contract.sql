-- Pure SQL assertions: no tenant fixtures, jobs, images, credits or role writes.
do $contract$
declare checks jsonb; reviewed jsonb; old jsonb; next jsonb; caught boolean;
begin
  checks:=jsonb_build_object('artworkIdentity','PASS','oldSignRemoved','PASS','dayLightsOff','PASS',
    'nightSignPresent','PASS','sceneConsistency','PASS','returnAppearance','PASS');
  reviewed:=jsonb_build_object('state','REVIEWED','review',jsonb_build_object('verdict','PASS','confidence',0.99,'checks',checks),
    'day_result',null,'night_result',null,'candidate_day',jsonb_build_object('hash',repeat('d',64)),
    'candidate_night',jsonb_build_object('hash',repeat('a',64)),'candidate_qa',jsonb_build_object('DAY',true,'NIGHT',true));
  if private.mockup_candidate_improves(reviewed,reviewed,true) then raise exception 'equal must retain first'; end if;
  old:=jsonb_set(reviewed,'{review,confidence}','0.1');
  if private.mockup_candidate_improves(reviewed,old,true) then raise exception 'confidence alone must not replace'; end if;
  old:=jsonb_set(jsonb_set(reviewed,'{review,checks,dayLightsOff}','"FAIL"'),'{review,verdict}','"REJECT"');
  if not private.mockup_candidate_improves(reviewed,old,true) then raise exception 'strict improvement must replace'; end if;
  next:=jsonb_set(jsonb_set(reviewed,'{review,checks,nightSignPresent}','"FAIL"'),'{review,verdict}','"REJECT"');
  if private.mockup_candidate_improves(next,old,true) then raise exception 'one improvement cannot hide regression'; end if;
  if private.mockup_candidate_improves(jsonb_set(reviewed,'{state}','"CALL_STARTED"'),old,true) then
    raise exception 'unreviewed later candidate must not replace'; end if;
  next:=jsonb_set(reviewed,'{candidate_qa,DAY}','false');
  if private.mockup_candidate_improves(next,old,true) then raise exception 'program QA regression must not replace'; end if;
  if private.mockup_candidate_improves(jsonb_set(reviewed,'{candidate_night}','null'),old,true) then
    raise exception 'cannot lose requested NIGHT'; end if;
  old:=jsonb_set(jsonb_set(reviewed,'{review}','null'),'{candidate_night}','null');
  if not private.mockup_candidate_improves(reviewed,old,true) then raise exception 'reviewed complete pair improves missing evidence'; end if;
  if private.select_mockup_generation_attempt(-1) is not null then raise exception 'missing job must return null'; end if;
  if has_function_privilege('anon','api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text)','EXECUTE')
    or has_function_privilege('authenticated','api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text)','EXECUTE')
    or not has_function_privilege('service_role','api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text)','EXECUTE') then
    raise exception 'cancellation execute privilege boundary'; end if;
  perform set_config('request.jwt.claims','{}',true);
  caught:=false;
  begin
    perform api.cancel_mockup_generation(1,1,'00000000-0000-4000-8000-000000000001',repeat('a',32),'cancel','contract');
  exception when insufficient_privilege then caught:=sqlerrm='MOCKUP_WORKER_DENIED'; end;
  if not caught then raise exception 'untrusted caller must be rejected'; end if;
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  caught:=false;
  begin
    perform api.cancel_mockup_generation(0,1,'00000000-0000-4000-8000-000000000001',repeat('a',32),'cancel','contract');
  exception when invalid_parameter_value then caught:=sqlerrm='MOCKUP_COMMAND_INVALID'; end;
  if not caught then raise exception 'invalid command must precede row access'; end if;
  perform set_config('request.jwt.claims','{}',true);
end;
$contract$;
