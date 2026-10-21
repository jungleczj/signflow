-- source: supabase/schemas/64_cleanup_user_evaluation.sql
-- OUR DESIGN: PO-approved exception for one member's explicitly triggered tests.
-- No testing tenants/tables, no forged approval/evaluation, no historical queue.
-- Scope is private Registry configuration; only the database owner can configure.
create function private.cleanup_evaluation_allowed(p_route text,p_organization_id bigint,p_actor_user_id uuid,p_created_at timestamptz,p_started_at timestamptz default null,p_recovery boolean default false)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_start timestamptz; v_end timestamptz; v_max integer; v_count bigint;
begin
  select * into v_registry from private.ai_model_registry where route_key = p_route;
  if not found or v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then return false; end if;
  v_scope := v_registry.request_limits->'evaluation';
  if jsonb_typeof(v_scope) is distinct from 'object'
    or (v_scope->>'organizationId') is distinct from p_organization_id::text
    or (v_scope->>'actorUserId') is distinct from p_actor_user_id::text then return false; end if;
  v_start := (v_scope->>'startsAt')::timestamptz; v_end := (v_scope->>'expiresAt')::timestamptz; v_max := (v_scope->>'maxRequests')::integer;
  if v_start is null or v_end is null or v_max is null or v_max not between 1 and 5
    or v_end <= v_start or v_end - v_start > interval '24 hours' or now() < v_start or (not p_recovery and now() >= v_end)
    or p_created_at is null or p_created_at < v_start or p_created_at > now()
    or (p_started_at is not null and p_started_at is distinct from v_start) then return false; end if;
  if not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = p_organization_id and member.user_id = p_actor_user_id and member.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then return false; end if;
  -- Recovery only marks an already-started expired lease MANUAL_REVIEW. It
  -- returns no provider claim and must not depend on remaining paid quota.
  if p_recovery then return true; end if;
  select count(*) into v_count from signage.cleanup_session_jobs as job
    where job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id and job.created_at >= v_start and job.started_at is not null
      and job.operation = case p_route when 'image.cleanup.detect' then 'DETECT' when 'image.cleanup.generate' then 'GENERATE' when 'image.cleanup.refine' then 'REFINE' else '' end;
  return v_count < v_max;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then return false;
end;
$$;
revoke all on function private.cleanup_evaluation_allowed(text,bigint,uuid,timestamptz,timestamptz,boolean) from public,anon,authenticated,service_role;

-- Preserve the entire existing read, including its identity, membership and
-- current-photo checks. Only availability is extended for the configured actor.
alter function private.project_cleanup_workspace(uuid,bigint,bigint,bigint) rename to project_cleanup_workspace_before_evaluation;
revoke all on function private.project_cleanup_workspace_before_evaluation(uuid,bigint,bigint,bigint) from public,anon,authenticated,service_role;
create function private.project_cleanup_workspace(p_actor_user_id uuid,p_project_id bigint,p_sign_id bigint,p_photo_version_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_read jsonb; v_org bigint; v_route record; v_allowed boolean;
begin
  v_read := private.project_cleanup_workspace_before_evaluation(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id);
  v_org := (v_read->>'organizationId')::bigint;
  for v_route in select * from (values ('detect','image.cleanup.detect'),('generate','image.cleanup.generate'),('refine','image.cleanup.refine')) as routes(operation,route_key) loop
    v_allowed := private.cleanup_evaluation_allowed(v_route.route_key,v_org,p_actor_user_id,now());
    if v_allowed then
      v_read := jsonb_set(v_read,array['capabilities',v_route.operation],jsonb_build_object('available',true,'reason',null));
    end if;
  end loop;
  return v_read;
end;
$$;
revoke all on function private.project_cleanup_workspace(uuid,bigint,bigint,bigint) from public,anon,service_role;
grant execute on function private.project_cleanup_workspace(uuid,bigint,bigint,bigint) to authenticated;

-- The previous SQL-language API body may bind to the renamed function OID.
create or replace function api.project_cleanup_workspace(p_actor_user_id uuid,p_project_id bigint,p_sign_id bigint,p_photo_version_id bigint)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.project_cleanup_workspace(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id)
$$;
revoke all on function api.project_cleanup_workspace(uuid,bigint,bigint,bigint) from public,anon,service_role;
grant execute on function api.project_cleanup_workspace(uuid,bigint,bigint,bigint) to authenticated;

create function private.pending_cleanup_evaluation_jobs(p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz,p_limit integer default 10)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode = '42501', message = 'CLEANUP_WORKER_DENIED'; end if;
  if p_limit is null or p_limit not between 1 and 10 or p_started_at is null then raise exception using errcode = '22023', message = 'CLEANUP_EVALUATION_SCOPE_REQUIRED'; end if;
  return (select coalesce(jsonb_agg(pending.id::text order by pending.created_at,pending.id),'[]'::jsonb)
    from (select job.id,job.created_at from signage.cleanup_session_jobs as job
      where job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id and job.created_at >= p_started_at
        and (job.status = 'QUEUED' or (job.status = 'RUNNING' and job.lease_expires_at <= now()))
        and private.cleanup_evaluation_allowed(case job.operation when 'DETECT' then 'image.cleanup.detect' when 'REFINE' then 'image.cleanup.refine' else 'image.cleanup.generate' end,
          p_organization_id,p_actor_user_id,job.created_at,p_started_at,job.status = 'RUNNING' and job.lease_expires_at <= now())
      order by job.created_at,job.id limit p_limit) as pending);
end;
$$;
revoke all on function private.pending_cleanup_evaluation_jobs(bigint,uuid,timestamptz,integer) from public,anon,authenticated;
grant execute on function private.pending_cleanup_evaluation_jobs(bigint,uuid,timestamptz,integer) to service_role;
create function api.pending_cleanup_evaluation_jobs(p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz,p_limit integer default 10)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.pending_cleanup_evaluation_jobs(p_organization_id,p_actor_user_id,p_started_at,p_limit)
$$;
revoke all on function api.pending_cleanup_evaluation_jobs(bigint,uuid,timestamptz,integer) from public,anon,authenticated;
grant execute on function api.pending_cleanup_evaluation_jobs(bigint,uuid,timestamptz,integer) to service_role;

-- Manual owner configuration AFTER forward migration. Never called by the agent
-- or client/worker. Scope values are private data, not committed user fixtures.
create function private.configure_cleanup_user_evaluation(p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz,p_expires_at timestamptz)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_scope jsonb; v_updated integer;
begin
  if p_started_at is null or p_expires_at is null or p_started_at < now() - interval '5 minutes' or p_started_at > now()
    or p_expires_at <= now() or p_expires_at - p_started_at > interval '24 hours' then raise exception 'CLEANUP_EVALUATION_WINDOW_INVALID'; end if;
  if p_expires_at >= timestamptz '2027-01-01T00:00:00Z' then raise exception 'CLEANUP_EVALUATION_PRICE_REVIEW_REQUIRED'; end if;
  if not exists (select 1 from app.organization_members where organization_id = p_organization_id and user_id = p_actor_user_id and status = 'active'
    and role in ('owner','admin','sales','estimator','designer','surveyor')) then raise exception 'CLEANUP_EVALUATION_MEMBER_REQUIRED'; end if;
  perform 1 from private.ai_model_registry where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine') order by route_key for update;
  if (select count(*) from private.ai_model_registry where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine') and status = 'PENDING_EVALUATION' and evaluated_at is null
    and ((route_key = 'image.cleanup.detect' and provider = 'GOOGLE' and model_id = 'gemini-3.8-flash' and purpose = 'SIGN_COMPONENT_DETECTION')
      or (route_key in ('image.cleanup.generate','image.cleanup.refine') and provider = 'BLACK_FOREST_LABS' and model_id = 'flux-pro-1.0-fill'
        and purpose = case route_key when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) <> 3 then raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  v_scope := jsonb_build_object('organizationId',p_organization_id::text,'actorUserId',p_actor_user_id::text,
    'startsAt',to_char(p_started_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'expiresAt',to_char(p_expires_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'maxRequests',5);
  update private.ai_model_registry set request_limits = jsonb_build_object(
    'evaluation',v_scope,'max_input_bytes',12582912,'max_output_bytes',12582912,'max_pixels',4000000,'timeout_ms',60000,
    'endpoint',case when route_key = 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent' else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end,
    'max_cost_micros',case when route_key = 'image.cleanup.detect' then 900000 else 50000 end,
    'cost_is_upper_bound',true) || case when route_key = 'image.cleanup.detect' then jsonb_build_object(
      'max_output_tokens',4096,'temperature',0,'input_price_micros_per_million',750000,'output_price_micros_per_million',3750000)
    else jsonb_build_object('steps',50,'guidance',30,'safety_tolerance',2,'max_poll_attempts',60,'poll_interval_ms',2000) end,
    unit_cost_micros = case when route_key = 'image.cleanup.detect' then 900000 else 50000 end, updated_at = now()
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine') and status = 'PENDING_EVALUATION' and evaluated_at is null;
  get diagnostics v_updated = row_count;
  if v_updated <> 3 then raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  return v_scope;
end;
$$;
revoke all on function private.configure_cleanup_user_evaluation(bigint,uuid,timestamptz,timestamptz) from public,anon,authenticated,service_role;

-- source: supabase/schemas/65_cleanup_evaluation_claim.sql
-- OUR DESIGN: scoped evaluation variant; production claim in 62 remains unchanged.
create function private.claim_cleanup_evaluation_job(p_job_id bigint,p_trace_id text,p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz)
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
create function api.claim_cleanup_evaluation_job(p_job_id bigint,p_trace_id text,p_organization_id bigint,p_actor_user_id uuid,p_started_at timestamptz)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_cleanup_evaluation_job(p_job_id,p_trace_id,p_organization_id,p_actor_user_id,p_started_at)
$$;
revoke all on function api.claim_cleanup_evaluation_job(bigint,text,bigint,uuid,timestamptz) from public,anon,authenticated;
grant execute on function api.claim_cleanup_evaluation_job(bigint,text,bigint,uuid,timestamptz) to service_role;
