-- Pure rules plus scoped read-only calibration execution; no tenant fixtures,
-- images, jobs, credit consumption or Auth account writes.
do $contract$
declare checks jsonb; first_image jsonb; next_image jsonb; j record; scale jsonb;
 body text; axis_order text; selected_ppi numeric; axis integer;
begin
 checks:=jsonb_build_object('artworkIdentity','PASS','frontFaceShape','PASS','oldSignRemoved','PASS',
  'dayLightsOff','PASS','nightSignPresent','PASS','sceneConsistency','PASS','returnAppearance','PASS');
 first_image:=jsonb_build_object('state','REVIEWED','review',jsonb_build_object('verdict','REJECT','confidence',0.8,
  'checks',checks||jsonb_build_object('frontFaceShape','FAIL')),'candidate_day',jsonb_build_object('hash',repeat('d',64)),
  'candidate_night',jsonb_build_object('hash',repeat('n',64)),'candidate_qa',jsonb_build_object('DAY',true,'NIGHT',true));
 next_image:=jsonb_set(first_image,'{review}',jsonb_build_object('verdict','PASS','confidence',0.99,'checks',checks));
 if not private.mockup_candidate_improves(next_image,first_image,true) then raise exception 'complete PASS and higher confidence must replace';end if;
 if private.mockup_candidate_improves(jsonb_set(next_image,'{review,confidence}','0.7'),first_image,true) then raise exception 'lower confidence must keep original';end if;
 if private.mockup_candidate_improves(jsonb_set(next_image,'{candidate_qa,DAY}','false'),first_image,true) then raise exception 'QA failure cannot replace';end if;
 if private.mockup_candidate_improves(next_image,jsonb_set(first_image,'{review}','null'),true) then raise exception 'no baseline cannot replace';end if;
 if private.mockup_candidate_improves(jsonb_set(next_image,'{candidate_night}','null'),first_image,true) then raise exception 'missing requested NIGHT cannot replace';end if;
 body:=pg_get_functiondef('private.mockup_confirmed_scale(bigint,bigint,bigint,bigint)'::regprocedure);
 for axis in 2..3 loop
  axis_order:=split_part(split_part(body,'from valid order by ',axis),' limit 1)',1);
  if axis_order='' then raise exception 'calibration sorting contract missing';end if;
  execute 'select pixels_per_inch from (values (null::text,10,false,3),(''WIDTH'',20,false,1),(''HEIGHT'',30,false,2)) as valid(dimension_kind,pixels_per_inch,core_measurement,id) order by '||axis_order||' limit 1' into selected_ppi;
  if selected_ppi<>(case when axis=2 then 20 else 30 end) then
   raise exception 'axis-specific calibration must outrank generic null calibration';end if;
 end loop;
 if position('project-artifacts:' in pg_get_functiondef('private.broadcast_mockup_job_terminal()'::regprocedure))=0 then
  raise exception 'terminal mockup must wake project status projection';end if;
 if position('case when p_manifest ? ''refinement'' then coalesce(nullif(p_manifest->''confirmedScale''' in
  pg_get_functiondef('private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)'::regprocedure))=0 then
   raise exception 'Refine must inherit its frozen scale';end if;
 if private.mockup_auto_refinement_available(-1,'00000000-0000-4000-8000-000000000001') then raise exception 'missing parent cannot auto refine';end if;
 if has_function_privilege('anon','api.start_mockup_automatic_refinement(bigint,uuid,bigint,text,text,text,text)','EXECUTE')
  or has_function_privilege('authenticated','api.start_mockup_automatic_refinement(bigint,uuid,bigint,text,text,text,text)','EXECUTE')
  or not has_function_privilege('service_role','api.start_mockup_automatic_refinement(bigint,uuid,bigint,text,text,text,text)','EXECUTE') then raise exception 'automatic refine privilege boundary';end if;
 perform private.require_mockup_card_result_layers('{"kind":"batch","id":"all"}',1,
  '{"cardLayers":[{"kind":"text","id":"line1","artworkVersionId":"1"},{"kind":"artwork","id":"2","artworkVersionId":"2"}]}',
  '{"textLines":[{"id":"line1"}],"artworkElements":[{"artworkVersionId":"2"}]}');
 begin
  perform private.require_mockup_card_result_layers('{"kind":"batch","id":"all"}',1,'{"cardLayers":[]}',
   '{"textLines":[{"id":"line1"}],"artworkElements":[]}');
  raise exception 'missing batch card must reject';
 exception when invalid_parameter_value then if sqlerrm<>'MOCKUP_CARD_RESULT_INVALID' then raise;end if;end;
 for j in select id,actor_user_id,manifest,organization_id,project_id,sign_id,photo_version_id from signage.mockup_generation_jobs order by id desc limit 1 loop
  if j.manifest->>'deliveryPolicy' is distinct from 'BROWSER_REFINE_V1' and private.mockup_auto_refinement_available(j.id,j.actor_user_id) then raise exception 'historical jobs must not auto-generate on reload';end if;
  scale:=private.mockup_confirmed_scale(j.organization_id,j.project_id,j.sign_id,j.photo_version_id);
  if scale->>'accuracy' not in ('VISUAL_ONLY','CALIBRATION_REVIEW_REQUIRED','FIELD_CALIBRATED') then raise exception 'invalid frozen scale';end if;
 end loop;
end;$contract$;
