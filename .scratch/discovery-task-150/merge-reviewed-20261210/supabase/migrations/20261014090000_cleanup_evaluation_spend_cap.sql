-- source: supabase/schemas/67_cleanup_evaluation_spend_cap.sql
-- OUR DESIGN: this owner's existing Cleanup evaluation scope has no calendar or
-- request-count limit. Every paid claim instead shares one conservative $5 cap.
-- The accounting cutoff is not a new grant: the original startsAt, actor and
-- organization remain bound to the existing authorization and are not reset.
create or replace function private.cleanup_evaluation_allowed(p_route text,p_organization_id bigint,p_actor_user_id uuid,p_created_at timestamptz,p_started_at timestamptz default null,p_recovery boolean default false)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_start timestamptz; v_budget_start timestamptz;
  v_route_cost integer; v_spent numeric;
begin
  select * into v_registry from private.ai_model_registry where route_key = p_route;
  if not found or v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then return false; end if;
  v_scope := v_registry.request_limits->'evaluation';
  if jsonb_typeof(v_scope) is distinct from 'object'
    or (v_scope->>'organizationId') is distinct from p_organization_id::text
    or (v_scope->>'actorUserId') is distinct from p_actor_user_id::text
    or (v_scope->>'mode') is distinct from 'COST_CAPPED'
    or (v_scope->'expiresAt') is distinct from 'null'::jsonb
    or (v_scope->'budgetMicros') is distinct from '5000000'::jsonb
    or (v_scope->>'budgetStartsAt') is distinct from '2026-10-13T00:00:00.000Z' then return false; end if;
  v_start := (v_scope->>'startsAt')::timestamptz;
  v_budget_start := (v_scope->>'budgetStartsAt')::timestamptz;
  if v_start is null or v_budget_start is null or v_budget_start < v_start or now() < v_budget_start
    or p_created_at is null or p_created_at < v_start or p_created_at < v_budget_start or p_created_at > now()
    or (p_started_at is not null and p_started_at is distinct from v_start) then return false; end if;
  v_route_cost := case p_route when 'image.cleanup.detect' then 900000
    when 'image.cleanup.generate' then 50000 when 'image.cleanup.refine' then 50000 else null end;
  if v_route_cost is null or v_registry.unit_cost_micros is distinct from v_route_cost
    or (v_registry.request_limits->'max_cost_micros') is distinct from to_jsonb(v_route_cost)
    or (v_registry.request_limits->'cost_is_upper_bound') is distinct from 'true'::jsonb
    or (v_registry.request_limits->>'endpoint') is distinct from (case p_route
      when 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
      else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end)
    or (p_route = 'image.cleanup.detect' and (
      v_registry.provider <> 'GOOGLE' or v_registry.model_id <> 'gemini-3.8-flash' or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'
      or (v_registry.request_limits->'max_output_tokens') is distinct from '4096'::jsonb
      or (v_registry.request_limits->'input_price_micros_per_million') is distinct from '750000'::jsonb
      or (v_registry.request_limits->'output_price_micros_per_million') is distinct from '3750000'::jsonb))
    or (p_route <> 'image.cleanup.detect' and (
      v_registry.provider <> 'BLACK_FOREST_LABS' or v_registry.model_id <> 'flux-pro-1.0-fill'
      or v_registry.purpose <> (case p_route when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) then return false; end if;
  if not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = p_organization_id and member.user_id = p_actor_user_id and member.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then return false; end if;
  -- Recovery never calls a provider; it must remain possible after the cap to
  -- resolve an ambiguous lease without double-reserving its already-started job.
  if p_recovery then return true; end if;
  -- Count ALL started work in this owner's evaluation period, across all three
  -- routes. Failures, rejected outputs and ambiguous leases reserve the full
  -- route upper bound. A successful result can use its persisted measured cost
  -- only when it is a positive number within that same upper bound.
  select coalesce(sum(case
    when job.status in ('DETECTED','SUCCEEDED') and jsonb_typeof(job.result->'usage'->'estimatedCostMicros') = 'number'
      then case when (job.result->'usage'->>'estimatedCostMicros')::numeric between 1 and
        (case job.operation when 'DETECT' then 900000 else 50000 end)
        and (job.result->'usage'->>'estimatedCostMicros')::numeric = trunc((job.result->'usage'->>'estimatedCostMicros')::numeric)
        then (job.result->'usage'->>'estimatedCostMicros')::numeric
        else case job.operation when 'DETECT' then 900000 else 50000 end end
    else case job.operation when 'DETECT' then 900000 else 50000 end
  end),0) into v_spent
  from signage.cleanup_session_jobs as job
  where job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id
    and job.started_at >= v_budget_start and job.started_at is not null
    and job.operation in ('DETECT','GENERATE','REFINE');
  return v_spent + v_route_cost <= 5000000;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then return false;
end;
$$;

-- Every paid route takes the same anchor row lock before its authoritative
-- spend check. This serializes DETECT, GENERATE and REFINE across signs and
-- sessions for the same configured evaluation scope.
create or replace function private.claim_cleanup_evaluation_job(p_job_id bigint,p_trace_id text,p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.cleanup_session_jobs%rowtype; v_session signage.cleanup_sessions%rowtype;
  v_photo signage.photo_versions%rowtype; v_version signage.cleanup_versions%rowtype; v_profile jsonb; v_route text; v_source jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode = '42501', message = 'CLEANUP_WORKER_DENIED'; end if;
  if btrim(coalesce(p_trace_id,'')) = '' then raise exception using errcode = '22023', message = 'CLEANUP_TRACE_REQUIRED'; end if;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id and job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id and job.created_at >= p_started_at;
  if not found then raise exception using errcode = '23503', message = 'CLEANUP_JOB_NOT_FOUND'; end if;
  if not private.cleanup_evaluation_allowed(case v_job.operation when 'DETECT' then 'image.cleanup.detect' when 'REFINE' then 'image.cleanup.refine' else 'image.cleanup.generate' end,
    v_job.organization_id,v_job.actor_user_id,v_job.created_at,p_started_at,v_job.status = 'RUNNING' and v_job.lease_expires_at <= now()) then
    raise exception using errcode = '42501', message = 'CLEANUP_EVALUATION_SCOPE_DENIED';
  end if;
  perform 1 from signage.signs as sign where sign.organization_id = v_job.organization_id and sign.project_id = v_job.project_id and sign.id = v_job.sign_id for no key update;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id;
  select photo.* into v_photo from signage.photo_versions as photo where photo.organization_id = v_job.organization_id and photo.id = v_session.baseline_photo_version_id;
  perform 1 from signage.survey_photo_states as state where state.organization_id = v_job.organization_id
    and state.project_id = v_job.project_id and state.original_photo_version_id = coalesce(v_photo.source_survey_photo_version_id,v_photo.id) for share;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id for update;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id for update;
  if v_job.status = 'RUNNING' and v_job.lease_expires_at <= now() then
    -- An ambiguous paid submission is NEVER retried. Provider request recovery,
    -- if supported, requires a future audited action and saved provider receipt.
    update signage.cleanup_session_jobs set status = 'MANUAL_REVIEW', error_code = 'CLEANUP_LEASE_EXPIRED_AMBIGUOUS',completed_at = now() where id = p_job_id;
    if v_session.revision = v_job.session_revision then
      update signage.cleanup_sessions set status = 'MANUAL_REVIEW',updated_at = now() where id = v_session.id;
    end if;
    return null;
  end if;
  if v_job.status <> 'QUEUED' then return null; end if;
  if v_session.revision <> v_job.session_revision
    or not private.cleanup_photo_is_current(v_job.organization_id,v_job.project_id,v_job.sign_id,v_session.baseline_photo_version_id)
    or not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
      where member.organization_id = v_job.organization_id and member.user_id = v_job.actor_user_id and member.status = 'active'
        and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then
    update signage.cleanup_session_jobs set status = 'STALE',error_code = 'CLEANUP_JOB_STALE',completed_at = now() where id = p_job_id;
    return null;
  end if;
  v_route := case v_job.operation when 'DETECT' then 'image.cleanup.detect' when 'REFINE' then 'image.cleanup.refine' else 'image.cleanup.generate' end;
  -- All evaluation claims, irrespective of route, contend on the same anchor.
  -- cleanup_evaluation_allowed is VOLATILE, so after this lock releases it
  -- sees the prior claimant's freshly committed RUNNING lease.
  perform 1 from private.ai_model_registry where route_key = 'image.cleanup.detect' for update;
  perform 1 from private.ai_model_registry where route_key = v_route for update;
  select jsonb_build_object('routeKey',registry.route_key,'provider',registry.provider,'modelId',registry.model_id,'purpose',registry.purpose,
    'status',registry.status,'evaluatedAt',registry.evaluated_at,'unitCostMicros',registry.unit_cost_micros,
    'promptTemplate',registry.prompt_template,'requestLimits',registry.request_limits,'outputSchema',registry.output_schema)
  into v_profile from private.ai_model_registry as registry where registry.route_key = v_route and registry.status = 'PENDING_EVALUATION' and registry.evaluated_at is null
    and private.cleanup_evaluation_allowed(v_route,v_job.organization_id,v_job.actor_user_id,v_job.created_at,p_started_at);
  if v_profile is null then raise exception using errcode = '55000', message = 'CLEANUP_MODEL_NOT_APPROVED'; end if;
  v_source := jsonb_build_object('contentHash',v_photo.content_hash,'storageObjectName',v_photo.storage_object_name,
    'mimeType',v_photo.mime_type,'widthPixels',v_photo.width_pixels,'heightPixels',v_photo.height_pixels);
  if v_job.source_cleanup_version_id is not null then
    select version.* into v_version from signage.cleanup_versions as version where version.organization_id = v_job.organization_id and version.id = v_job.source_cleanup_version_id;
    v_source := v_source || jsonb_build_object('contentHash',v_version.clean_plate_hash,'storageObjectName',v_version.clean_plate_storage_object_name,'mimeType','image/png');
  end if;
  update signage.cleanup_session_jobs set status = 'RUNNING',lease_token = gen_random_uuid(),lease_expires_at = now() + interval '10 minutes',
    started_at = now(),profile_snapshot = v_profile where id = p_job_id returning * into v_job;
  return jsonb_build_object('actorUserId',v_job.actor_user_id::text,'createdAt',to_char(v_job.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'jobId',v_job.id::text,'sessionId',v_session.id::text,'organizationId',v_job.organization_id::text,
    'projectId',v_job.project_id::text,'signId',v_job.sign_id::text,'operation',v_job.operation,'sessionRevision',v_job.session_revision,
    'photoVersionId',v_session.baseline_photo_version_id::text,'source',v_source,
    'baseline',jsonb_build_object('photoVersionId',v_photo.id::text,'contentHash',v_photo.content_hash,'storageObjectName',v_photo.storage_object_name,
      'mimeType',v_photo.mime_type,'widthPixels',v_photo.width_pixels,'heightPixels',v_photo.height_pixels),
    'removeMask',v_job.remove_mask,'keepMask',v_job.keep_mask,
    'inheritedRemoveMask',coalesce(v_version.remove_mask->'polygons','[]'::jsonb),
    'inheritedKeepMask',coalesce(v_version.keep_mask->'polygons','[]'::jsonb),
    'correctionGoal',v_job.correction_goal,'leaseToken',v_job.lease_token::text,'profile',v_profile);
end;
$$;
revoke all on function private.claim_cleanup_evaluation_job(bigint,text,bigint,uuid,timestamptz) from public,anon,authenticated;
grant execute on function private.claim_cleanup_evaluation_job(bigint,text,bigint,uuid,timestamptz) to service_role;
revoke all on function private.cleanup_evaluation_allowed(text,bigint,uuid,timestamptz,timestamptz,boolean) from public,anon,authenticated,service_role;

-- Atomically convert only the three already-authorized, identical pending
-- evaluation profiles. Re-running the owner SQL is an identical-state no-op.
do $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_next jsonb;
  v_actor uuid; v_organization bigint; v_start timestamptz; v_seen integer := 0; v_updated integer;
begin
  for v_registry in select * from private.ai_model_registry
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
    order by route_key for update loop
    v_seen := v_seen + 1;
    if v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then
      raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
    if v_seen = 1 then
      v_scope := v_registry.request_limits->'evaluation';
      if jsonb_typeof(v_scope) is distinct from 'object' then raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      v_actor := (v_scope->>'actorUserId')::uuid;
      v_organization := (v_scope->>'organizationId')::bigint;
      v_start := (v_scope->>'startsAt')::timestamptz;
      if v_actor is null or v_organization is null
        or v_start is distinct from timestamptz '2026-10-12T10:27:29.588Z'
        or v_scope->>'mode' is null or v_scope->>'mode' not in ('BUDGET_BOUNDED','COST_CAPPED')
        or (v_scope->'expiresAt') is distinct from 'null'::jsonb then
        raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      if v_scope->>'mode' = 'BUDGET_BOUNDED' and (
        (v_scope->'maxRequests') is distinct from '5'::jsonb
        or (v_scope->>'priceReviewAt') is distinct from '2027-01-01T00:00:00.000Z'
        or v_scope ? 'budgetMicros' or v_scope ? 'budgetStartsAt') then
        raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      if v_scope->>'mode' = 'COST_CAPPED' and (
        (v_scope->'budgetMicros') is distinct from '5000000'::jsonb
        or (v_scope->>'budgetStartsAt') is distinct from '2026-10-13T00:00:00.000Z'
        or v_scope ? 'maxRequests' or v_scope ? 'priceReviewAt') then
        raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
    elsif v_registry.request_limits->'evaluation' is distinct from v_scope then
      raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH';
    end if;
    if v_registry.unit_cost_micros is distinct from (case v_registry.route_key when 'image.cleanup.detect' then 900000 else 50000 end)
      or (v_registry.request_limits->'max_cost_micros') is distinct from to_jsonb(case v_registry.route_key when 'image.cleanup.detect' then 900000 else 50000 end)
      or (v_registry.request_limits->'cost_is_upper_bound') is distinct from 'true'::jsonb
      or (v_registry.request_limits->>'endpoint') is distinct from (case v_registry.route_key
        when 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
        else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end)
      or (v_registry.route_key = 'image.cleanup.detect' and (
        v_registry.provider <> 'GOOGLE' or v_registry.model_id <> 'gemini-3.8-flash' or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'))
      or (v_registry.route_key <> 'image.cleanup.detect' and (
        v_registry.provider <> 'BLACK_FOREST_LABS' or v_registry.model_id <> 'flux-pro-1.0-fill'
        or v_registry.purpose <> (case v_registry.route_key when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) then
      raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  end loop;
  if v_seen <> 3 or not exists (select 1 from app.organization_members as member
      join app.organizations as organization on organization.id = member.organization_id
      where member.organization_id = v_organization and member.user_id = v_actor and member.status = 'active'
        and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then
    raise exception 'CLEANUP_EVALUATION_MEMBER_REQUIRED'; end if;
  v_next := (v_scope - 'maxRequests' - 'priceReviewAt') || jsonb_build_object(
    'mode','COST_CAPPED','expiresAt',null,'budgetStartsAt','2026-10-13T00:00:00.000Z','budgetMicros',5000000);
  if v_scope = v_next then return; end if;
  update private.ai_model_registry set request_limits = jsonb_set(request_limits,'{evaluation}',v_next,false),updated_at = now()
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
      and status = 'PENDING_EVALUATION' and evaluated_at is null and request_limits->'evaluation' = v_scope;
  get diagnostics v_updated = row_count;
  if v_updated <> 3 then raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH'; end if;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then
  raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED';
end;
$$;
