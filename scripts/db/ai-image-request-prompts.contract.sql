-- Invoke only in a ROLLBACK transaction after schema 205. No provider call.
do $contract$
declare j signage.mockup_generation_jobs%rowtype; req jsonb; v_id uuid:=gen_random_uuid(); saved uuid;
 photo signage.photo_versions%rowtype; model private.ai_model_registry%rowtype;
 c signage.cleanup_session_jobs%rowtype; token uuid:=gen_random_uuid(); next_req jsonb;
 cleanup_checked boolean:=false; photo_checked boolean:=false;
 before_count bigint; recorded private.ai_image_request_prompts%rowtype;
begin
 select * into j from signage.mockup_generation_jobs where id=116 and project_id=19 and sign_id=50;
 if j.id is null or j.status<>'MANUAL_REVIEW' or j.lease_token is null then
  raise exception 'PROMPT_RECORD_DIAGNOSTIC_SCOPE_CHANGED';end if;
 select count(*) into before_count from private.ai_image_request_prompts where organization_id=j.organization_id and project_id=j.project_id;
 update signage.mockup_generation_jobs set status='RUNNING',completed_at=null where id=j.id
  and organization_id=j.organization_id and project_id=j.project_id;
 req:=jsonb_build_object('requestId',v_id,'routeKey',j.profile_snapshot->>'routeKey','provider','GOOGLE',
  'modelId',j.profile_snapshot->>'modelId','requestHash',repeat('a',64),'promptText',E'Frozen complete instruction.\n\nCURRENT_RENDER image:',
  'textParts',jsonb_build_array(jsonb_build_object('index',0,'role','user','text','Frozen complete instruction.'),
    jsonb_build_object('index',1,'role','user','text','CURRENT_RENDER image:')),
  'imageInputs',jsonb_build_array(jsonb_build_object('index',2,'role','user','label','CURRENT_RENDER image',
    'mimeType','image/png','hash',j.day_result->>'hash','byteLength',100)),
  'requestOptions',jsonb_build_object('generationConfig',jsonb_build_object('responseModalities',jsonb_build_array('TEXT','IMAGE'))));
 perform set_config('request.jwt.claims',jsonb_build_object('role','service_role')::text,true);
 set local role service_role;
 saved:=api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','NIGHT',req);
 if saved<>v_id or api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','NIGHT',req)<>v_id then
  raise exception 'PROMPT_RECORD_NOT_CONFIRMED_OR_IDEMPOTENT';end if;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','DAY',req);
  raise exception 'PROMPT_RECORD_CONFLICT_WAS_ACCEPTED';
 exception when sqlstate '23505' then null;end;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',j.id,gen_random_uuid(),null,'REFINE','NIGHT',req);
  raise exception 'PROMPT_RECORD_STALE_LEASE_WAS_ACCEPTED';
 exception when sqlstate '40001' then null;end;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',111,j.lease_token,null,'REFINE','NIGHT',req);
  raise exception 'PROMPT_RECORD_OTHER_JOB_WAS_ACCEPTED';
 exception when sqlstate '40001' then null;end;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','NIGHT',req||jsonb_build_object('headers',jsonb_build_object('Authorization','never-allowed')));
  raise exception 'PROMPT_RECORD_TRANSPORT_SECRET_FIELD_WAS_ACCEPTED';
 exception when sqlstate '22023' then null;end;
 set local role none;
 select * into recorded from private.ai_image_request_prompts where ai_image_request_prompts.id=v_id;
 if recorded.organization_id<>j.organization_id or recorded.project_id<>j.project_id
  or recorded.actor_user_id<>j.actor_user_id or recorded.parent_job_id<>115 or recorded.refinement_trigger<>'AUTOMATIC'
  or recorded.prompt_text<>req->>'promptText' or recorded.text_parts<>req->'textParts'
  or recorded.prompt_hash<>encode(sha256(convert_to(req->>'promptText','UTF8')),'hex')
  or (select count(*) from private.ai_image_request_prompts where organization_id=j.organization_id and project_id=j.project_id)<>before_count+1
 then raise exception 'PROMPT_RECORD_LOST_FULL_TEXT_SCOPE_OR_HASH';end if;
 -- Use an existing attempt on the diagnostic job, without creating a job or
 -- invoking a provider. This is the actual non-null attempt path used by workers.
 update signage.mockup_generation_attempts set state='CALL_STARTED',generation_cost_micros=null,
  review_cost_micros=null,day_result=null,night_result=null,review=null,error_code=null,finished_at=null
 where organization_id=j.organization_id and job_id=j.id and attempt_no=1;
 if not found then raise exception 'PROMPT_RECORD_ATTEMPT_REQUIRED';end if;
 next_req:=req||jsonb_build_object('requestId',gen_random_uuid());
 set local role service_role;
 perform api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,1,'REFINE','NIGHT',next_req);
 set local role none;

 -- Upload classification has no Mockup job. Bind it to the existing original
 -- photo and its real uploader; all temporary reservation changes roll back.
 select * into photo from signage.photo_versions where id=(select coalesce(source_survey_photo_version_id,id)
  from signage.photo_versions where id=j.photo_version_id and organization_id=j.organization_id and project_id=j.project_id)
  and organization_id=j.organization_id and project_id=j.project_id;
 select * into model from private.ai_model_registry where route_key='image.photo.scene_classify';
 if photo.id is null or model.model_id is null then raise exception 'PROMPT_RECORD_PHOTO_SCOPE_REQUIRED';end if;
 if photo.source_scene is null then
 update signage.photo_versions set source_scene=null,source_scene_confidence=null,source_scene_model_id=null,
  source_scene_classified_at=null,source_scene_override=null,source_scene_override_reason=null,source_scene_override_at=null,
  source_scene_claim_token=token,source_scene_reserved_at=now(),source_scene_claim_model_id=model.model_id
 where id=photo.id and organization_id=j.organization_id and project_id=j.project_id;
 next_req:=req||jsonb_build_object('requestId',gen_random_uuid(),'routeKey',model.route_key,'modelId',model.model_id);
 set local role service_role;
 saved:=api.record_ai_image_request_prompt('PHOTO',photo.id,token,null,'CLASSIFY','SOURCE',next_req);
 begin
  perform api.record_ai_image_request_prompt('PHOTO',photo.id,gen_random_uuid(),null,'CLASSIFY','SOURCE',next_req);
  raise exception 'PHOTO_PROMPT_STALE_LEASE_WAS_ACCEPTED';
 exception when sqlstate '40001' then null;end;
 set local role none;
 select * into recorded from private.ai_image_request_prompts where id=saved;
 if recorded.actor_user_id<>photo.created_by_user_id or recorded.organization_id<>j.organization_id
  or recorded.job_kind<>'PHOTO' or recorded.stage<>'CLASSIFY' then raise exception 'PHOTO_PROMPT_SCOPE_LOST';end if;
 photo_checked:=true;
 else
  -- A classified photo is immutable. Do not reset it to manufacture a positive
  -- test fixture; verify the real rejected-state boundary instead.
  next_req:=req||jsonb_build_object('requestId',gen_random_uuid(),'routeKey',model.route_key,'modelId',model.model_id);
  set local role service_role;
  begin
   perform api.record_ai_image_request_prompt('PHOTO',photo.id,token,null,'CLASSIFY','SOURCE',next_req);
   raise exception 'CLASSIFIED_PHOTO_PROMPT_WAS_ACCEPTED';
  exception when sqlstate '40001' then null;end;
  set local role none;
 end if;

 -- Terminal Cleanup jobs are immutable too. Check their rejected-state boundary;
 -- do not reopen them or create a job merely to manufacture a positive fixture.
 select * into c from signage.cleanup_session_jobs where organization_id=j.organization_id
  and project_id=j.project_id and sign_id=j.sign_id and status not in ('RUNNING','QUEUED')
  order by id desc limit 1;
 if found then
  next_req:=req||jsonb_build_object('requestId',gen_random_uuid(),
   'routeKey',c.profile_snapshot->>'routeKey','modelId',c.profile_snapshot->>'modelId');
  set local role service_role;
  begin
   perform api.record_ai_image_request_prompt('CLEANUP',c.id,token,null,c.operation,'SOURCE',next_req);
   raise exception 'TERMINAL_CLEANUP_PROMPT_WAS_ACCEPTED';
  exception when sqlstate '40001' then null;end;
  set local role none;
  cleanup_checked:=true;
 end if;
 perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',j.actor_user_id)::text,true);
 set local role authenticated;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','NIGHT',req);
  raise exception 'AUTHENTICATED_PROMPT_WRITE_WAS_ALLOWED';
 exception when sqlstate '42501' then null;end;
 begin
  perform 1 from private.ai_image_request_prompts limit 1;
  raise exception 'AUTHENTICATED_PRIVATE_PROMPT_READ_WAS_ALLOWED';
 exception when sqlstate '42501' then null;end;
 set local role none;
 set local role anon;
 begin
  perform api.record_ai_image_request_prompt('MOCKUP',j.id,j.lease_token,null,'REFINE','NIGHT',req);
  raise exception 'ANONYMOUS_PROMPT_WRITE_WAS_ALLOWED';
 exception when sqlstate '42501' then null;end;
 set local role none;
 if not exists(select 1 from pg_class cls join pg_namespace n on n.oid=cls.relnamespace
   where n.nspname='private' and cls.relname='ai_image_request_prompts' and cls.relrowsecurity and cls.relforcerowsecurity)
 then raise exception 'PROMPT_RECORD_RLS_NOT_FORCED';end if;
 perform set_config('signflow.prompt_record_contract',jsonb_build_object('fullFinalTextAndPartsPreserved',true,
  'tenantActorDerivedFromJob',true,'parentAndTriggerRecorded',true,'idempotentWrite',true,'conflictingReplayDenied',true,
  'staleLeaseAndOtherJobDenied',true,'transportFieldsRejected',true,'authenticatedAndAnonymousWriteDenied',true,
  'privateTableNotReadableByProductRole',true,'rlsForced',true,'realAttemptPath',true,
  'photoUploadClassification',photo_checked,'classifiedPhotoWriteDenied',not photo_checked,
  'terminalCleanupWriteDenied',cleanup_checked,'cleanupRunningPositivePath',false)::text,true);
end;
$contract$;
select current_setting('signflow.prompt_record_contract')::json;
