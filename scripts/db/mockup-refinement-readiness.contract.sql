-- Run after definitions 201–205 in the caller's transaction. Synthetic inputs and catalog metadata only.
do $$
declare
  candidate jsonb := '{"qa":{"DAY":true,"NIGHT":true},"review":{"verdict":"PASS","confidence":0.8,
    "checks":{"artworkIdentity":"PASS","frontFaceShape":"PASS","oldSignRemoved":"PASS",
    "dayLightsOff":"PASS","nightSignPresent":"PASS","sceneConsistency":"PASS","returnAppearance":"PASS"}}}';
  key_name text; body text; fn text; principal name;
begin
  if (private.mockup_available_candidate_rank(candidate,true))[1] is distinct from 1
    or (private.mockup_available_candidate_rank(candidate #- '{qa,NIGHT}',false))[1] is distinct from 1
    or (private.mockup_available_candidate_rank(candidate #- '{qa,DAY}',false))[1] is distinct from 0 then
    raise exception '204: accept seven PASS checks at 0.8 with QA for every requested view';
  end if;
  foreach key_name in array array['DAY','NIGHT'] loop
    if (private.mockup_available_candidate_rank(candidate #- array['qa',key_name],true))[1] is distinct from 0
      or (private.mockup_available_candidate_rank(jsonb_set(candidate,array['qa',key_name],'false'),true))[1] is distinct from 0 then
      raise exception '204: missing or failed % QA must block PASS',key_name;
    end if;
  end loop;
  for key_name in select jsonb_object_keys(candidate#>'{review,checks}') loop
    if (private.mockup_available_candidate_rank(jsonb_set(candidate,array['review','checks',key_name],'"FAIL"'),true))[1] is distinct from 0 then
      raise exception '204: a failed % must override a contradictory PASS',key_name;
    end if;
  end loop;

  body:=pg_get_functiondef('api.projects_page(uuid,integer,timestamptz,bigint)'::regprocedure);
  if position('ready_sign_count = sign_count' in body)=0 or position('checked_count = checklist_count' in body)=0
    or position('private.recent_mockups_by_project' in body)=0 or position('recent_mockup_count' in body)=0
    or position('has_current_mockup' in body)=0 then
    raise exception '201: restore survey readiness and current mockup activity in projects_page';
  end if;
  body:=pg_get_functiondef('private.recent_mockups_by_project(bigint)'::regprocedure);
  if position('private.has_active_membership' in body)=0 or position('MANUAL_REVIEW' in body)=0
    or position('private.mockup_generation_source_is_current' in body)=0
    or position('private.mockup_artwork_is_active_for_photo' in body)=0 then
    raise exception '201: scope saved mockups to active membership, source and artwork';
  end if;
  body:=pg_get_functiondef('private.claim_mockup_generation(bigint)'::regprocedure);
  if position('''refinement'',v_job.manifest->''refinement''' in body)=0
    or position('m.status=''active'' and o.status=''active''' in body)=0
    or position('v_job.ready_at <= now() - interval ''5 minutes''' in body)=0
    or position('v_job.started_at < now() - interval ''5 minutes''' in body)=0 then
    raise exception '202: restore frozen inputs, active membership and five-minute expiry';
  end if;
  body:=pg_get_functiondef('private.start_mockup_refinement_with_trigger(bigint,uuid,bigint,text,text,text,text,text)'::regprocedure);
  if position('previousReview' in body)=0 or position('previousQaFailure' in body)=0
    or position('a.day_result->>''qaFailureCode''' in body)=0 or position('a.night_result->>''qaFailureCode''' in body)=0 then
    raise exception '202: pass previous review and both QA failure sources to Refine';
  end if;
  body:=pg_get_functiondef('api.cancel_mockup_generation(bigint,bigint,uuid,text,text,text)'::regprocedure);
  if position('{refinement,trigger}'' is distinct from ''AUTOMATIC''' in body)=0
    or position('{refinement,currentDay,hash}' in body)=0 or position('{refinement,currentNight,hash}' in body)=0
    or position('keepRefinementParent' in body)=0 or position('MOCKUP_REFINEMENT_UNCHANGED' in body)=0 then
    raise exception '203: verify the automatic child and retain its exact parent pair on cancellation';
  end if;
  body:=pg_get_functiondef('private.publish_mockup_refinement(bigint,uuid,text)'::regprocedure);
  if position('j.cancellation_request is null and a.state=''REVIEWED''' in body)=0
    or position('a.review->>''verdict''=''PASS''' in body)=0
    or position('j.manifest#>>''{refinement,trigger}''=''AUTOMATIC'' or (a.review->>''confidence'')::numeric > (current_review->>''confidence'')::numeric' in body)=0
    or position('0.95' in body)>0 then
    raise exception '203–204: stop on automatic PASS, require higher confidence for manual replacement, preserve cancelled pairs';
  end if;
  body:=pg_get_functiondef('private.best_mockup_automatic_chain_candidate(bigint)'::regprocedure);
  if position('if depth=3' in body)=0 or position('depth>=3' in body)=0
    or position('candidate_rank>best_rank' in body)=0 then
    raise exception '204: select the best complete pair only after the third automatic refinement';
  end if;

  foreach fn in array array[
    'api.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb)',
    'private.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb)',
    'api.start_mockup_refinement_with_prompt_log(bigint,uuid,bigint,text,text,text,text,boolean)'
  ] loop
    if not has_function_privilege('service_role',fn,'EXECUTE')
      or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') then
      raise exception '205: restrict execution to the worker for %',fn;
    end if;
  end loop;
  foreach principal in array array['anon','authenticated','service_role'] loop
    if has_table_privilege(principal,'private.ai_image_request_prompts','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') then
      raise exception '205: deny direct prompt table access to %',principal;
    end if;
  end loop;
  if not exists(select 1 from pg_catalog.pg_class where oid='private.ai_image_request_prompts'::regclass
    and relrowsecurity and relforcerowsecurity) then
    raise exception '205: enable and force RLS for the prompt archive';
  end if;
end;
$$;
