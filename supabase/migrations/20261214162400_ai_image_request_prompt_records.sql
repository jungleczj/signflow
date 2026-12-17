-- source: supabase/schemas/205_ai_image_request_prompt_records.sql
-- Exact final text submitted to image/vision providers, isolated from runtime
-- logs and from public Data API tables. No headers, API keys or image bytes.
create table private.ai_image_request_prompts (
  id uuid primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  actor_user_id uuid not null,
  job_kind text not null check (job_kind in ('MOCKUP','CLEANUP','PHOTO')),
  job_id bigint not null,
  parent_job_id bigint,
  refinement_trigger text,
  attempt_no integer check (attempt_no between 1 and 4),
  stage text not null check (stage in ('GENERATE','REFINE','REVIEW','SCENE','CLASSIFY','DETECT')),
  mode text not null check (mode in ('DAY','NIGHT','PAIR','SOURCE')),
  route_key text not null,
  provider text not null check (provider='GOOGLE'),
  model_id text not null,
  request_hash text not null check (request_hash ~ '^[a-f0-9]{64}$'),
  prompt_hash text not null check (prompt_hash ~ '^[a-f0-9]{64}$'),
  prompt_text text not null check (char_length(prompt_text) between 1 and 250000),
  text_parts jsonb not null check (jsonb_typeof(text_parts)='array'),
  image_inputs jsonb not null check (jsonb_typeof(image_inputs)='array'),
  request_options jsonb not null check (jsonb_typeof(request_options)='object'),
  record_hash text not null check (record_hash ~ '^[a-f0-9]{64}$'),
  captured_at timestamptz not null default now(),
  capture_boundary text not null default 'FINAL_BODY_BEFORE_PROVIDER_CALL'
    check (capture_boundary='FINAL_BODY_BEFORE_PROVIDER_CALL'),
  foreign key (organization_id,project_id) references app.projects(organization_id,id) on delete restrict,
  foreign key (organization_id,actor_user_id) references app.organization_members(organization_id,user_id) on delete restrict
);
create index ai_image_request_prompts_project_job on private.ai_image_request_prompts
  (organization_id,project_id,job_kind,job_id,captured_at);
alter table private.ai_image_request_prompts enable row level security;
alter table private.ai_image_request_prompts force row level security;
revoke all on private.ai_image_request_prompts from public,anon,authenticated,service_role;

create function private.record_ai_image_request_prompt(
 p_job_kind text,p_job_id bigint,p_lease_token uuid,p_attempt_no integer,p_stage text,p_mode text,p_request jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype; c signage.cleanup_session_jobs%rowtype; photo signage.photo_versions%rowtype;
 v_org bigint; v_project bigint; v_actor uuid; v_parent bigint; v_trigger text;
 v_id uuid; v_record_hash text; previous private.ai_image_request_prompts%rowtype; full_prompt text;
begin
 if coalesce(auth.jwt()->>'role','')<>'service_role' then
  raise exception using errcode='42501',message='AI_PROMPT_WORKER_DENIED';end if;
 if p_job_kind not in ('MOCKUP','CLEANUP','PHOTO') or p_job_kind is null or p_job_id is null or p_lease_token is null
   or p_stage not in ('GENERATE','REFINE','REVIEW','SCENE','CLASSIFY','DETECT') or p_stage is null
   or p_mode not in ('DAY','NIGHT','PAIR','SOURCE') or p_mode is null
   or (p_attempt_no is not null and p_attempt_no not between 1 and 4)
   or jsonb_typeof(p_request) is distinct from 'object' or pg_column_size(p_request)>1000000
   or p_request-array['requestId','routeKey','provider','modelId','requestHash','promptText','textParts','imageInputs','requestOptions']<>'{}'::jsonb
   or coalesce(p_request->>'requestId','') !~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'
   or p_request->>'provider' is distinct from 'GOOGLE'
   or coalesce(p_request->>'requestHash','') !~ '^[a-f0-9]{64}$'
   or coalesce(char_length(p_request->>'promptText'),0) not between 1 and 250000
   or jsonb_typeof(p_request->'textParts') is distinct from 'array'
   or jsonb_typeof(p_request->'imageInputs') is distinct from 'array'
   or jsonb_typeof(p_request->'requestOptions') is distinct from 'object'
 then raise exception using errcode='22023',message='AI_PROMPT_REQUEST_INVALID';end if;
 if jsonb_array_length(p_request->'textParts') not between 1 and 100
   or jsonb_array_length(p_request->'imageInputs')>50
   or exists(select 1 from jsonb_array_elements(p_request->'textParts') part where
     jsonb_typeof(part->'text') is distinct from 'string' or jsonb_typeof(part->'role') is distinct from 'string'
     or coalesce(part->>'index','') !~ '^[0-9]{1,3}$' or part-array['index','role','text']<>'{}'::jsonb)
   or exists(select 1 from jsonb_array_elements(p_request->'imageInputs') image where
     image-array['index','role','label','mimeType','hash','byteLength']<>'{}'::jsonb
     or coalesce(image->>'hash','') !~ '^[a-f0-9]{64}$'
     or coalesce(image->>'mimeType','') not in ('image/png','image/jpeg','image/webp')
     or coalesce(image->>'index','') !~ '^[0-9]{1,3}$' or coalesce(image->>'byteLength','') !~ '^[0-9]{1,8}$')
   or (p_request->'requestOptions')-array['generationConfig','generation_config','response_format','store']<>'{}'::jsonb
 then raise exception using errcode='22023',message='AI_PROMPT_PARTS_INVALID';end if;
 select string_agg(part->>'text',E'\n\n' order by ordinal) into full_prompt
   from jsonb_array_elements(p_request->'textParts') with ordinality parts(part,ordinal);
 if full_prompt is distinct from p_request->>'promptText' then
  raise exception using errcode='22023',message='AI_PROMPT_TEXT_MISMATCH';end if;
 if not exists(select 1 from private.ai_model_registry model where model.route_key=p_request->>'routeKey'
   and model.model_id=p_request->>'modelId' and model.provider='GOOGLE' and model.status in ('APPROVED','PENDING_EVALUATION'))
 then raise exception using errcode='55000',message='AI_PROMPT_MODEL_NOT_REGISTERED';end if;

 if p_job_kind='MOCKUP' then
  select * into j from signage.mockup_generation_jobs where id=p_job_id;
  if not found or not ((j.status='RUNNING' and j.lease_token=p_lease_token) or (p_stage='REVIEW'
    and exists(select 1 from signage.mockup_ai_review_claims r where r.organization_id=j.organization_id
      and r.job_id=j.id and r.actor_user_id=j.actor_user_id and r.claim_token=p_lease_token and r.state='CALL_STARTED')))
    or not private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
    or (p_attempt_no is not null and not exists(select 1 from signage.mockup_generation_attempts a
      where a.organization_id=j.organization_id and a.job_id=j.id and a.attempt_no=p_attempt_no
        and a.lease_token=p_lease_token and a.state='CALL_STARTED'))
  then raise exception using errcode='40001',message='AI_PROMPT_JOB_STALE';end if;
  v_org:=j.organization_id;v_project:=j.project_id;v_actor:=j.actor_user_id;
  v_parent:=nullif(j.manifest#>>'{refinement,parentJobId}','')::bigint;v_trigger:=j.manifest#>>'{refinement,trigger}';
 elsif p_job_kind='CLEANUP' then
  select * into c from signage.cleanup_session_jobs where id=p_job_id;
  if not found or c.status<>'RUNNING' or c.lease_token is distinct from p_lease_token
    or c.lease_expires_at<=now() or p_attempt_no is not null or p_mode<>'SOURCE' or p_stage<>c.operation
  then raise exception using errcode='40001',message='AI_PROMPT_JOB_STALE';end if;
  v_org:=c.organization_id;v_project:=c.project_id;v_actor:=c.actor_user_id;
 else
  select * into photo from signage.photo_versions where id=p_job_id;
  if not found or photo.source_survey_photo_version_id is not null or photo.source_scene is not null
    or photo.source_scene_claim_token is distinct from p_lease_token
    or photo.source_scene_reserved_at<=now()-interval '2 minutes'
    or photo.source_scene_claim_model_id is distinct from p_request->>'modelId'
    or p_request->>'routeKey' is distinct from 'image.photo.scene_classify'
    or p_stage<>'CLASSIFY' or p_mode<>'SOURCE' or p_attempt_no is not null
  then raise exception using errcode='40001',message='AI_PROMPT_JOB_STALE';end if;
  v_org:=photo.organization_id;v_project:=photo.project_id;v_actor:=photo.created_by_user_id;
 end if;
 if not exists(select 1 from app.organization_members member join app.organizations org on org.id=member.organization_id
   where member.organization_id=v_org and member.user_id=v_actor and member.status='active' and org.status='active')
 then raise exception using errcode='42501',message='AI_PROMPT_ACTOR_INACTIVE';end if;
 v_id:=(p_request->>'requestId')::uuid;
 v_record_hash:=encode(sha256(convert_to(jsonb_build_object('jobKind',p_job_kind,'jobId',p_job_id,
   'attemptNo',p_attempt_no,'stage',p_stage,'mode',p_mode,'request',p_request)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended('image-request-prompt:'||v_id::text,0));
 select * into previous from private.ai_image_request_prompts where id=v_id;
 if found then
  if previous.organization_id<>v_org or previous.project_id<>v_project or previous.actor_user_id<>v_actor
    or previous.record_hash<>v_record_hash then raise exception using errcode='23505',message='AI_PROMPT_IDEMPOTENCY_CONFLICT';end if;
  return v_id;
 end if;
 insert into private.ai_image_request_prompts(id,organization_id,project_id,actor_user_id,job_kind,job_id,parent_job_id,
  refinement_trigger,attempt_no,stage,mode,route_key,provider,model_id,request_hash,prompt_hash,prompt_text,
  text_parts,image_inputs,request_options,record_hash)
 values(v_id,v_org,v_project,v_actor,p_job_kind,p_job_id,v_parent,v_trigger,p_attempt_no,p_stage,p_mode,
  p_request->>'routeKey',p_request->>'provider',p_request->>'modelId',p_request->>'requestHash',
  encode(sha256(convert_to(full_prompt,'UTF8')),'hex'),full_prompt,p_request->'textParts',p_request->'imageInputs',
  p_request->'requestOptions',v_record_hash);
 return v_id;
end;
$$;
revoke all on function private.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb) from public,anon,authenticated,service_role;
create function api.record_ai_image_request_prompt(
 p_job_kind text,p_job_id bigint,p_lease_token uuid,p_attempt_no integer,p_stage text,p_mode text,p_request jsonb
) returns uuid language sql security invoker set search_path='' as $$
 select private.record_ai_image_request_prompt(p_job_kind,p_job_id,p_lease_token,p_attempt_no,p_stage,p_mode,p_request);
$$;
revoke all on function api.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb) from public,anon,authenticated;
grant execute on function private.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb) to service_role;
grant execute on function api.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb) to service_role;

-- The application that records provider prompts must never start a paid edit
-- through a pre-archive deployment. Install the entry point with the recorder.
-- Delegate to the existing transactions, including their actor, replay,
-- automatic limit, and manual credit checks. This adds no client round trip.
create function api.start_mockup_refinement_with_prompt_log(
 p_project_id bigint,p_actor_user_id uuid,p_current_job_id bigint,p_idempotency_key text,
 p_trace_id text,p_environment text,p_gate_mode text,p_automatic boolean
) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_automatic is null then
  raise exception using errcode='22023',message='MOCKUP_COMMAND_INVALID';
 end if;
 if not coalesce(has_function_privilege(
     to_regprocedure('api.record_ai_image_request_prompt(text,bigint,uuid,integer,text,text,jsonb)'),
     'EXECUTE'),false) then
  raise exception using errcode='55000',message='MOCKUP_SCHEMA_NOT_DEPLOYED';
 end if;
 if p_automatic then
  return api.start_mockup_automatic_refinement(p_project_id,p_actor_user_id,p_current_job_id,
    p_idempotency_key,p_trace_id,p_environment,p_gate_mode);
 end if;
 return api.start_mockup_refinement(p_project_id,p_actor_user_id,p_current_job_id,
   p_idempotency_key,p_trace_id,p_environment,p_gate_mode);
end;
$$;
revoke all on function api.start_mockup_refinement_with_prompt_log(bigint,uuid,bigint,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function api.start_mockup_refinement_with_prompt_log(bigint,uuid,bigint,text,text,text,text,boolean) to service_role;
