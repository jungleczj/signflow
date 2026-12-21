-- Internal mockup QA. The route cannot publish until a frozen visual evaluation
-- has been recorded and the registry entry is explicitly approved. This does
-- not waive the human ACCEPT/REVISE gate before customer-visible publication.
insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, evaluated_at,
  unit_cost_micros, request_limits, prompt_template, output_schema
) values (
  'image.mockup.visual_review', 'GOOGLE', 'gemini-3.8-flash',
  'SIGN_MOCKUP_VISUAL_REVIEW', 'PENDING_EVALUATION', null, 900000,
  jsonb_build_object(
    'endpoint', 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
    'timeout_ms', 30000, 'max_input_bytes', 8388608,
    'max_output_bytes', 8192, 'max_output_tokens', 2048,
    'max_cost_micros', 900000
  ),
  'Compare the labeled frozen CLEAN_PLATE, ARTWORK, DAY_CANDIDATE and optional NIGHT_CANDIDATE. Inspect only visible evidence. Check artwork identity and logo geometry, removal of the previous sign, switched-off source lights in DAY, presence and correct lighting of the new sign in NIGHT, unchanged building/doors/windows/measurement references, and the requested Return sidewall appearance. For a missing NIGHT_CANDIDATE, mark nightSignPresent PASS as not applicable. Any uncertainty or failure must not pass; PASS requires confidence at least 0.95. Return only the schema JSON; never infer hidden geometry or waive deterministic checks.',
  jsonb_build_object(
    'type', 'OBJECT',
    'properties', jsonb_build_object(
      'verdict', jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','REJECT','UNCERTAIN')),
      'confidence', jsonb_build_object('type','NUMBER'),
      'checks', jsonb_build_object('type','OBJECT','properties',jsonb_build_object(
        'artworkIdentity',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'oldSignRemoved',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'dayLightsOff',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'nightSignPresent',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'sceneConsistency',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN')),
        'returnAppearance',jsonb_build_object('type','STRING','enum',jsonb_build_array('PASS','FAIL','UNCERTAIN'))
      ),'required',jsonb_build_array('artworkIdentity','oldSignRemoved','dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'))
    ),
    'required', jsonb_build_array('verdict','confidence','checks')
  )
)
on conflict (route_key) do nothing;

create table signage.mockup_ai_visual_reviews (
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  input_hash text not null,
  output_hash text not null,
  day_hash text not null,
  night_hash text,
  route_key text not null,
  model_id text not null,
  verdict text not null,
  confidence numeric(5,4) not null,
  checks jsonb not null,
  usage jsonb not null,
  estimated_cost_micros bigint not null,
  elapsed_ms integer not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  primary key (organization_id,job_id),
  constraint mockup_ai_review_job_fk foreign key
    (organization_id,project_id,sign_id,photo_version_id,job_id)
    references signage.mockup_generation_jobs
      (organization_id,project_id,sign_id,photo_version_id,id) on delete restrict,
  constraint mockup_ai_review_actor_fk foreign key (organization_id,actor_user_id)
    references app.organization_members(organization_id,user_id) on delete restrict,
  constraint mockup_ai_review_route_fk foreign key (route_key)
    references private.ai_model_registry(route_key) on delete restrict,
  constraint mockup_ai_review_hashes_check check (
    input_hash ~ '^[0-9a-f]{64}$' and output_hash ~ '^[0-9a-f]{64}$'
    and day_hash ~ '^[0-9a-f]{64}$'
    and (night_hash is null or night_hash ~ '^[0-9a-f]{64}$')),
  constraint mockup_ai_review_verdict_check check (
    verdict in ('PASS','REJECT','UNCERTAIN') and confidence between 0 and 1
    and (verdict <> 'PASS' or confidence >= 0.95)),
  constraint mockup_ai_review_values_check check (
    estimated_cost_micros between 0 and 900000
    and elapsed_ms between 0 and 60000
    and jsonb_typeof(checks) = 'object' and jsonb_typeof(usage) = 'object'
    and char_length(idempotency_key) between 1 and 200
    and char_length(trace_id) between 1 and 200)
);
alter table signage.mockup_ai_visual_reviews enable row level security;
alter table signage.mockup_ai_visual_reviews force row level security;
create policy mockup_ai_visual_reviews_select on signage.mockup_ai_visual_reviews
  for select to authenticated using ((select private.has_active_membership(organization_id)));
revoke all on signage.mockup_ai_visual_reviews from public, anon, authenticated;

create function private.mockup_ai_review_profile(p_job_id bigint, p_lease_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_model private.ai_model_registry%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs
    where id = p_job_id and status = 'RUNNING' and lease_token = p_lease_token;
  if not found then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.status <> 'APPROVED' or v_model.evaluated_at is null
    or v_model.evaluated_at > now() or v_model.unit_cost_micros is null
    or v_model.unit_cost_micros > 900000
    or v_model.model_id !~ '^[a-zA-Z0-9._-]+$'
    or v_model.request_limits->>'endpoint' <>
      'https://generativelanguage.googleapis.com/v1beta/models/' || v_model.model_id || ':generateContent'
    or coalesce(v_model.request_limits->>'timeout_ms','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_input_bytes','') !~ '^[1-9][0-9]{0,8}$'
    or coalesce(v_model.request_limits->>'max_output_bytes','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_output_tokens','') !~ '^[1-9][0-9]{0,5}$'
    or jsonb_typeof(v_model.output_schema) <> 'object'
    or coalesce(char_length(v_model.prompt_template),0) < 20 then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  return jsonb_build_object(
    'routeKey',v_model.route_key,'provider',v_model.provider,
    'modelId',v_model.model_id,'status',v_model.status,
    'evaluatedAt',v_model.evaluated_at,
    'endpoint',v_model.request_limits->>'endpoint',
    'promptTemplate',v_model.prompt_template,'outputSchema',v_model.output_schema,
    'timeoutMs',(v_model.request_limits->>'timeout_ms')::integer,
    'maxInputBytes',(v_model.request_limits->>'max_input_bytes')::integer,
    'maxOutputBytes',(v_model.request_limits->>'max_output_bytes')::integer,
    'maxOutputTokens',(v_model.request_limits->>'max_output_tokens')::integer,
    'unitCostMicros',v_model.unit_cost_micros
  );
end;
$$;
revoke all on function private.mockup_ai_review_profile(bigint,uuid)
  from public, anon, authenticated;
grant execute on function private.mockup_ai_review_profile(bigint,uuid) to service_role;
create function api.mockup_ai_review_profile(p_job_id bigint, p_lease_token uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.mockup_ai_review_profile(p_job_id,p_lease_token)
$$;
revoke all on function api.mockup_ai_review_profile(bigint,uuid)
  from public, anon, authenticated;
grant execute on function api.mockup_ai_review_profile(bigint,uuid) to service_role;

create function private.complete_mockup_ai_review(
  p_job_id bigint, p_lease_token uuid, p_day jsonb, p_night jsonb,
  p_review jsonb, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_existing signage.mockup_ai_visual_reviews%rowtype;
  v_model private.ai_model_registry%rowtype;
  v_current_job_id bigint;
  v_verdict text;
  v_status text;
  v_check text;
  v_check_name text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  if p_job_id is null or p_job_id < 1 or p_lease_token is null
    or jsonb_typeof(p_review) <> 'object'
    or p_review - array['verdict','confidence','checks','inputHash','outputHash','modelId',
      'routeKey','usage','estimatedCostMicros','elapsedMs'] <> '{}'::jsonb
    or coalesce(p_review->>'inputHash','') !~ '^[0-9a-f]{64}$'
    or coalesce(p_review->>'outputHash','') !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_review->'checks') <> 'object'
    or jsonb_typeof(p_review->'usage') <> 'object'
    or coalesce(p_review->>'estimatedCostMicros','') !~ '^(0|[1-9][0-9]{0,8})$'
    or coalesce(p_review->>'elapsedMs','') !~ '^(0|[1-9][0-9]{0,5})$'
    or jsonb_typeof(p_review->'confidence') <> 'number'
    or coalesce(p_review->>'confidence','') !~ '^(0(\.[0-9]+)?|1(\.0+)?)$'
    or char_length(coalesce(p_trace_id,'')) not between 1 and 200 then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
  end if;
  v_verdict := p_review->>'verdict';
  if v_verdict not in ('PASS','REJECT','UNCERTAIN') or v_verdict is null
    or (v_verdict = 'PASS' and (p_review->>'confidence')::numeric < 0.95)
    or (p_review->'checks') - array['artworkIdentity','oldSignRemoved',
      'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'] <> '{}'::jsonb
    or (select count(*) from jsonb_object_keys(p_review->'checks')) <> 6 then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
  end if;
  foreach v_check_name in array array['artworkIdentity','oldSignRemoved',
    'dayLightsOff','nightSignPresent','sceneConsistency','returnAppearance'] loop
    v_check := p_review#>>array['checks',v_check_name];
    if v_check not in ('PASS','FAIL','UNCERTAIN') or v_check is null
      or (v_verdict = 'PASS' and v_check <> 'PASS') then
      raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_EVIDENCE_INVALID';
    end if;
  end loop;

  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  select * into v_existing from signage.mockup_ai_visual_reviews
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if found then
    if v_job.lease_token <> p_lease_token
      or v_existing.input_hash <> p_review->>'inputHash'
      or v_existing.output_hash <> p_review->>'outputHash'
      or v_existing.day_hash <> p_day->>'hash'
      or v_existing.night_hash is distinct from p_night->>'hash'
      or v_existing.trace_id <> p_trace_id then
      raise exception using errcode = '23505', message = 'MOCKUP_REVIEW_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,'replayed',true);
  end if;
  if v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.status <> 'APPROVED'
    or v_model.evaluated_at is null or v_model.evaluated_at > now()
    or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.model_id <> p_review->>'modelId'
    or v_model.route_key <> p_review->>'routeKey'
    or v_model.unit_cost_micros is null
    or (p_review->>'estimatedCostMicros')::bigint > v_model.unit_cost_micros then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  if jsonb_typeof(p_day) <> 'object'
    or coalesce(p_day->>'hash','') !~ '^[0-9a-f]{64}$'
    or p_day->>'path' <> v_job.organization_id::text || '/project-assets/' || p_day->>'hash'
    or p_day->>'mimeType' <> 'image/png'
    or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
    or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
    or (v_job.night_prompt is null) <> (p_night is null)
    or (p_night is not null and (
      jsonb_typeof(p_night) <> 'object'
      or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
      or p_night->>'path' <> v_job.organization_id::text || '/project-assets/' || p_night->>'hash'
      or p_night->>'mimeType' <> 'image/png'
      or coalesce(p_night->>'widthPixels','') !~ '^[1-9][0-9]*$'
      or coalesce(p_night->>'heightPixels','') !~ '^[1-9][0-9]*$')) then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_RESULT_INVALID';
  end if;

  if v_verdict = 'PASS' then
    if coalesce(v_job.manifest ? 'cardUpdate', false)
      or coalesce(v_job.manifest->'spec' ? 'composition', false) then
      raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_COMPOSITION_UNSUPPORTED';
    end if;
    if not private.mockup_generation_source_is_current(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.cleanup_version_id) then
      raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
    end if;
    if not private.mockup_artwork_is_active_for_photo(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.artwork_version_id) then
      raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
    end if;
    perform 1 from signage.mockup_generation_jobs as newer
      where newer.organization_id = v_job.organization_id
        and newer.project_id = v_job.project_id
        and newer.sign_id = v_job.sign_id
        and newer.photo_version_id = v_job.photo_version_id
        and newer.id > p_job_id;
    if found then
      raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_STALE';
    end if;
    select current_pointer.job_id into v_current_job_id
      from signage.mockup_generation_current as current_pointer
      where current_pointer.organization_id = v_job.organization_id
        and current_pointer.project_id = v_job.project_id
        and current_pointer.sign_id = v_job.sign_id
        and current_pointer.photo_version_id = v_job.photo_version_id for update;
    if v_current_job_id is not null and v_current_job_id >= p_job_id then
      raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
    end if;
    if v_job.manifest ? 'cardUpdate' then
      if v_current_job_id::text is distinct from
        v_job.manifest#>>'{cardUpdate,expectedCurrentJobId}' then
        raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
      end if;
      perform private.require_mockup_card_parent(
        v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
        v_job.cleanup_version_id,v_job.manifest->'cardUpdate',v_job.night_prompt is not null);
      perform private.require_mockup_card_result_layers(
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_day);
      if p_night is not null then
        perform private.require_mockup_card_result_layers(
          v_job.manifest->'cardUpdate',v_job.artwork_version_id,p_night);
      end if;
    end if;
  end if;

  insert into signage.mockup_ai_visual_reviews (
    organization_id,project_id,sign_id,photo_version_id,job_id,actor_user_id,
    idempotency_key,input_hash,output_hash,day_hash,night_hash,route_key,
    model_id,verdict,confidence,checks,usage,estimated_cost_micros,elapsed_ms,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
    p_job_id,v_job.actor_user_id,'AI_REVIEW:' || p_job_id::text,
    p_review->>'inputHash',p_review->>'outputHash',p_day->>'hash',
    p_night->>'hash',v_model.route_key,v_model.model_id,v_verdict,
    (p_review->>'confidence')::numeric,
    p_review->'checks',p_review->'usage',
    (p_review->>'estimatedCostMicros')::bigint,
    (p_review->>'elapsedMs')::integer,p_trace_id
  );
  v_status := case when v_verdict = 'PASS' then 'SUCCEEDED' else 'MANUAL_REVIEW' end;
  perform private.complete_mockup_generation(
    p_job_id,p_lease_token,v_status,p_day,p_night,
    case when v_verdict = 'REJECT' then 'MOCKUP_AI_REVIEW_REJECTED'
      when v_verdict = 'UNCERTAIN' then 'MOCKUP_AI_REVIEW_UNCERTAIN'
      else null end,p_trace_id
  );
  insert into private.project_audit_events (
    organization_id,project_id,actor_user_id,action,
    before_state,after_state,trace_id
  ) values (
    v_job.organization_id,v_job.project_id,v_job.actor_user_id,
    case when v_status = 'SUCCEEDED' then 'MOCKUP_AI_VISUAL_REVIEW_PUBLISHED'
      else 'MOCKUP_AI_VISUAL_REVIEW_HELD' end,
    jsonb_build_object('jobId',v_current_job_id::text),
    jsonb_build_object('jobId',p_job_id::text,'verdict',v_verdict,
      'inputHash',p_review->>'inputHash','outputHash',p_review->>'outputHash'),
    p_trace_id
  );
  return jsonb_build_object('jobId',p_job_id::text,'status',v_status,'replayed',false);
end;
$$;
revoke all on function private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  to service_role;
create function api.complete_mockup_ai_review(
  p_job_id bigint, p_lease_token uuid, p_day jsonb, p_night jsonb,
  p_review jsonb, p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.complete_mockup_ai_review(
    p_job_id,p_lease_token,p_day,p_night,p_review,p_trace_id)
$$;
revoke all on function api.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function api.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)
  to service_role;

-- A previously finished candidate needs a separate one-time review lease.
-- Once an external call starts, an uncertain response is never retried by a
-- page reload. The existing generated DAY/NIGHT objects are reused as-is.
create table signage.mockup_ai_review_claims (
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  claim_token uuid not null,
  state text not null,
  reserved_at timestamptz not null default now(),
  call_started_at timestamptz,
  completed_at timestamptz,
  primary key (organization_id,job_id),
  constraint mockup_ai_claim_job_fk foreign key
    (organization_id,project_id,sign_id,photo_version_id,job_id)
    references signage.mockup_generation_jobs
      (organization_id,project_id,sign_id,photo_version_id,id) on delete restrict,
  constraint mockup_ai_claim_actor_fk foreign key (organization_id,actor_user_id)
    references app.organization_members(organization_id,user_id) on delete restrict,
  constraint mockup_ai_claim_state_check check (state in ('RESERVED','CALL_STARTED','COMPLETE')),
  constraint mockup_ai_claim_times_check check (
    (state = 'RESERVED' and call_started_at is null and completed_at is null)
    or (state = 'CALL_STARTED' and call_started_at is not null and completed_at is null)
    or (state = 'COMPLETE' and call_started_at is not null and completed_at is not null)),
  constraint mockup_ai_claim_key_check check (char_length(idempotency_key) between 1 and 200)
);
alter table signage.mockup_ai_review_claims enable row level security;
alter table signage.mockup_ai_review_claims force row level security;
revoke all on signage.mockup_ai_review_claims from public, anon, authenticated;

create function private.claim_existing_mockup_ai_review(p_job_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_claim signage.mockup_ai_review_claims%rowtype;
  v_model private.ai_model_registry%rowtype;
  v_photo signage.photo_versions%rowtype;
  v_cleanup signage.cleanup_versions%rowtype;
  v_artwork signage.artwork_versions%rowtype;
  v_current_job_id bigint;
  v_profile jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if v_job.status = 'SUCCEEDED' and exists (
    select 1 from signage.mockup_ai_visual_reviews as review
    where review.organization_id = v_job.organization_id and review.job_id = p_job_id
      and review.verdict = 'PASS') then
    return jsonb_build_object('state','COMPLETE','jobId',p_job_id::text);
  end if;
  if v_job.status <> 'MANUAL_REVIEW'
    or coalesce(v_job.manifest ? 'cardUpdate', false)
    or coalesce(v_job.manifest->'spec' ? 'composition', false)
    or coalesce(v_job.error_code,'') not in (
      'MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED',
      'MOCKUP_SIGN_COLOR_REVIEW_REQUIRED',
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED')
    or v_job.day_result is null
    or (v_job.night_prompt is null) <> (v_job.night_result is null) then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_NOT_READY';
  end if;
  select * into v_claim from signage.mockup_ai_review_claims
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if found then
    if v_claim.state = 'COMPLETE' then
      return jsonb_build_object('state','COMPLETE','jobId',p_job_id::text);
    end if;
    if v_claim.state = 'CALL_STARTED' then
      return jsonb_build_object('state','AMBIGUOUS','jobId',p_job_id::text);
    end if;
    if v_claim.reserved_at > now() - interval '2 minutes' then
      return jsonb_build_object('state','IN_PROGRESS','jobId',p_job_id::text);
    end if;
  end if;
  select * into v_model from private.ai_model_registry
    where route_key = 'image.mockup.visual_review';
  if not found or v_model.status <> 'APPROVED'
    or v_model.evaluated_at is null or v_model.evaluated_at > now()
    or v_model.provider <> 'GOOGLE'
    or v_model.purpose <> 'SIGN_MOCKUP_VISUAL_REVIEW'
    or v_model.unit_cost_micros is null or v_model.unit_cost_micros > 900000
    or v_model.model_id !~ '^[a-zA-Z0-9._-]+$'
    or v_model.request_limits->>'endpoint' <>
      'https://generativelanguage.googleapis.com/v1beta/models/' || v_model.model_id || ':generateContent'
    or coalesce(v_model.request_limits->>'timeout_ms','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_input_bytes','') !~ '^[1-9][0-9]{0,8}$'
    or coalesce(v_model.request_limits->>'max_output_bytes','') !~ '^[1-9][0-9]{0,5}$'
    or coalesce(v_model.request_limits->>'max_output_tokens','') !~ '^[1-9][0-9]{0,5}$'
    or jsonb_typeof(v_model.output_schema) <> 'object' then
    raise exception using errcode = '55000', message = 'MOCKUP_REVIEW_MODEL_NOT_APPROVED';
  end if;
  if not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;
  if not private.mockup_artwork_is_active_for_photo(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception using errcode = '40001', message = 'MOCKUP_ARTWORK_ASSIGNMENT_STALE';
  end if;
  perform 1 from signage.mockup_generation_jobs as newer
    where newer.organization_id = v_job.organization_id
      and newer.project_id = v_job.project_id and newer.sign_id = v_job.sign_id
      and newer.photo_version_id = v_job.photo_version_id and newer.id > p_job_id;
  if found then raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_STALE'; end if;
  select current_pointer.job_id into v_current_job_id
    from signage.mockup_generation_current as current_pointer
    where current_pointer.organization_id = v_job.organization_id
      and current_pointer.project_id = v_job.project_id
      and current_pointer.sign_id = v_job.sign_id
      and current_pointer.photo_version_id = v_job.photo_version_id for update;
  if v_current_job_id is not null and v_current_job_id >= p_job_id then
    raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
  end if;
  if v_job.manifest ? 'cardUpdate' then
    if v_current_job_id::text is distinct from
      v_job.manifest#>>'{cardUpdate,expectedCurrentJobId}' then
      raise exception using errcode = '40001', message = 'MOCKUP_GENERATION_CURRENT_CONFLICT';
    end if;
    perform private.require_mockup_card_parent(
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
      v_job.cleanup_version_id,v_job.manifest->'cardUpdate',v_job.night_prompt is not null);
    perform private.require_mockup_card_result_layers(
      v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.day_result);
    if v_job.night_result is not null then
      perform private.require_mockup_card_result_layers(
        v_job.manifest->'cardUpdate',v_job.artwork_version_id,v_job.night_result);
    end if;
  end if;
  select * into v_photo from signage.photo_versions
    where organization_id = v_job.organization_id and project_id = v_job.project_id
      and sign_id = v_job.sign_id and id = v_job.photo_version_id;
  if v_job.cleanup_version_id is not null then
    select * into v_cleanup from signage.cleanup_versions
      where organization_id = v_job.organization_id and project_id = v_job.project_id
        and sign_id = v_job.sign_id and photo_version_id = v_job.photo_version_id
        and id = v_job.cleanup_version_id and status = 'SUCCEEDED';
  end if;
  select * into v_artwork from signage.artwork_versions
    where organization_id = v_job.organization_id and project_id = v_job.project_id
      and sign_id = v_job.sign_id and id = v_job.artwork_version_id;
  if v_photo.id is null or v_artwork.id is null
    or (v_job.cleanup_version_id is not null and v_cleanup.id is null)
    or coalesce(v_job.day_result->>'hash','') !~ '^[0-9a-f]{64}$'
    or v_job.day_result->>'path' <>
      v_job.organization_id::text || '/project-assets/' || v_job.day_result->>'hash'
    or (v_job.night_result is not null and (
      coalesce(v_job.night_result->>'hash','') !~ '^[0-9a-f]{64}$'
      or v_job.night_result->>'path' <>
        v_job.organization_id::text || '/project-assets/' || v_job.night_result->>'hash')) then
    raise exception using errcode = '22023', message = 'MOCKUP_REVIEW_RESULT_INVALID';
  end if;
  if v_claim.job_id is null then
    insert into signage.mockup_ai_review_claims (
      organization_id,project_id,sign_id,photo_version_id,job_id,
      actor_user_id,idempotency_key,claim_token,state
    ) values (
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,
      v_job.id,v_job.actor_user_id,'AI_REVIEW:' || v_job.id::text,
      gen_random_uuid(),'RESERVED'
    ) returning * into v_claim;
  else
    update signage.mockup_ai_review_claims
      set claim_token = gen_random_uuid(), reserved_at = now()
      where organization_id = v_job.organization_id and job_id = p_job_id
        and state = 'RESERVED' and call_started_at is null
      returning * into v_claim;
  end if;
  v_profile := jsonb_build_object(
    'routeKey',v_model.route_key,'provider',v_model.provider,
    'modelId',v_model.model_id,'status',v_model.status,
    'evaluatedAt',v_model.evaluated_at,
    'endpoint',v_model.request_limits->>'endpoint',
    'promptTemplate',v_model.prompt_template,'outputSchema',v_model.output_schema,
    'timeoutMs',(v_model.request_limits->>'timeout_ms')::integer,
    'maxInputBytes',(v_model.request_limits->>'max_input_bytes')::integer,
    'maxOutputBytes',(v_model.request_limits->>'max_output_bytes')::integer,
    'maxOutputTokens',(v_model.request_limits->>'max_output_tokens')::integer,
    'unitCostMicros',v_model.unit_cost_micros
  );
  return jsonb_build_object(
    'state','CLAIMED','claimToken',v_claim.claim_token::text,
    'jobId',v_job.id::text,'organizationId',v_job.organization_id::text,
    'projectId',v_job.project_id::text,'signId',v_job.sign_id::text,
    'photoVersionId',v_job.photo_version_id::text,
    'cleanPlate',case when v_job.cleanup_version_id is null then
      jsonb_build_object('path',v_photo.storage_object_name,
        'hash',v_photo.content_hash,'mimeType',v_photo.mime_type)
      else jsonb_build_object('path',v_cleanup.clean_plate_storage_object_name,
        'hash',v_cleanup.clean_plate_hash,'mimeType','image/png') end,
    'artwork',jsonb_build_object('path',v_artwork.storage_object_name,
      'hash',v_artwork.content_hash,'mimeType',v_artwork.mime_type),
    'day',jsonb_build_object('path',v_job.day_result->>'path',
      'hash',v_job.day_result->>'hash','mimeType','image/png'),
    'night',case when v_job.night_result is null then null else
      jsonb_build_object('path',v_job.night_result->>'path',
        'hash',v_job.night_result->>'hash','mimeType','image/png') end,
    'spec',v_job.manifest->'spec','placement',v_job.manifest->'placement',
    'profile',v_profile
  );
end;
$$;
revoke all on function private.claim_existing_mockup_ai_review(bigint)
  from public, anon, authenticated;
grant execute on function private.claim_existing_mockup_ai_review(bigint) to service_role;
create function api.claim_existing_mockup_ai_review(p_job_id bigint)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_existing_mockup_ai_review(p_job_id)
$$;
revoke all on function api.claim_existing_mockup_ai_review(bigint)
  from public, anon, authenticated;
grant execute on function api.claim_existing_mockup_ai_review(bigint) to service_role;

create function private.begin_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid
) returns void language plpgsql security definer set search_path = '' as $$
declare v_claim signage.mockup_ai_review_claims%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_claim from signage.mockup_ai_review_claims
    where job_id = p_job_id for update;
  if not found or v_claim.claim_token <> p_claim_token
    or v_claim.state <> 'RESERVED' or v_claim.call_started_at is not null
    or v_claim.reserved_at < now() - interval '2 minutes' then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_CLAIM_STALE';
  end if;
  update signage.mockup_ai_review_claims
    set state = 'CALL_STARTED', call_started_at = now()
    where organization_id = v_claim.organization_id and job_id = p_job_id;
end;
$$;
revoke all on function private.begin_existing_mockup_ai_review(bigint,uuid)
  from public, anon, authenticated;
grant execute on function private.begin_existing_mockup_ai_review(bigint,uuid)
  to service_role;
create function api.begin_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid
) returns void language sql security invoker set search_path = '' as $$
  select private.begin_existing_mockup_ai_review(p_job_id,p_claim_token)
$$;
revoke all on function api.begin_existing_mockup_ai_review(bigint,uuid)
  from public, anon, authenticated;
grant execute on function api.begin_existing_mockup_ai_review(bigint,uuid)
  to service_role;

create function private.complete_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid, p_review jsonb, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_claim signage.mockup_ai_review_claims%rowtype;
  v_review signage.mockup_ai_visual_reviews%rowtype;
  v_result jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'MOCKUP_REVIEW_WORKER_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_job.organization_id || ':' || v_job.project_id || ':'
      || v_job.sign_id || ':' || v_job.photo_version_id, 0));
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  select * into v_claim from signage.mockup_ai_review_claims
    where organization_id = v_job.organization_id and job_id = p_job_id for update;
  if not found or v_claim.claim_token <> p_claim_token then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_CLAIM_STALE';
  end if;
  if v_claim.state = 'COMPLETE' then
    select * into v_review from signage.mockup_ai_visual_reviews
      where organization_id = v_job.organization_id and job_id = p_job_id;
    if not found or v_review.output_hash is distinct from p_review->>'outputHash' then
      raise exception using errcode = '23505', message = 'MOCKUP_REVIEW_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('jobId',p_job_id::text,'status',v_job.status,'replayed',true);
  end if;
  if v_claim.state <> 'CALL_STARTED' or v_claim.call_started_at is null
    or v_job.status <> 'MANUAL_REVIEW'
    or coalesce(v_job.error_code,'') not in (
      'MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED',
      'MOCKUP_SIGN_COLOR_REVIEW_REQUIRED',
      'MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED')
    or v_job.lease_token is null then
    raise exception using errcode = '40001', message = 'MOCKUP_REVIEW_JOB_STALE';
  end if;
  -- The intermediate transition is private to this transaction. The shared
  -- completion function rechecks every candidate/source/current guard and
  -- publishes the exact stored image hashes with no regeneration.
  update signage.mockup_generation_jobs set status = 'RUNNING'
    where organization_id = v_job.organization_id and id = p_job_id;
  v_result := private.complete_mockup_ai_review(
    p_job_id,v_job.lease_token,v_job.day_result,v_job.night_result,
    p_review,p_trace_id);
  update signage.mockup_ai_review_claims
    set state = 'COMPLETE', completed_at = now()
    where organization_id = v_job.organization_id and job_id = p_job_id;
  return v_result;
end;
$$;
revoke all on function private.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function private.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  to service_role;
create function api.complete_existing_mockup_ai_review(
  p_job_id bigint, p_claim_token uuid, p_review jsonb, p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.complete_existing_mockup_ai_review(
    p_job_id,p_claim_token,p_review,p_trace_id)
$$;
revoke all on function api.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  from public, anon, authenticated;
grant execute on function api.complete_existing_mockup_ai_review(bigint,uuid,jsonb,text)
  to service_role;
