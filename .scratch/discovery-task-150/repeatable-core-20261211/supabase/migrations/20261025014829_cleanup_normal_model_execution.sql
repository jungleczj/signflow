-- source: supabase/schemas/76_cleanup_normal_model_execution.sql
-- A Cleanup route only needs to be configured and callable by the server.
-- PENDING_EVALUATION is a Registry lifecycle label, not a prerequisite to
-- evaluate at page-load time. Keep DISABLED routes unavailable.
create or replace function private.project_cleanup_workspace(p_actor_user_id uuid,p_project_id bigint,p_sign_id bigint,p_photo_version_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_read jsonb; v_org bigint; v_route record;
begin
  v_read := private.project_cleanup_workspace_before_evaluation(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id);
  v_org := (v_read->>'organizationId')::bigint;
  for v_route in
    select * from (values ('detect','image.cleanup.detect'),('generate','image.cleanup.generate'),('refine','image.cleanup.refine')) as routes(operation,route_key)
  loop
    if exists (select 1 from private.ai_model_registry as registry
      where registry.route_key = v_route.route_key
        and registry.status = 'PENDING_EVALUATION' and registry.evaluated_at is null) then
      v_read := jsonb_set(v_read,array['capabilities',v_route.operation],jsonb_build_object('available',true,'reason',null));
    end if;
  end loop;
  return v_read;
end;
$$;
revoke all on function private.project_cleanup_workspace(uuid,bigint,bigint,bigint) from public,anon,service_role;
grant execute on function private.project_cleanup_workspace(uuid,bigint,bigint,bigint) to authenticated;

create or replace function api.project_cleanup_workspace(p_actor_user_id uuid,p_project_id bigint,p_sign_id bigint,p_photo_version_id bigint)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.project_cleanup_workspace(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id)
$$;
revoke all on function api.project_cleanup_workspace(uuid,bigint,bigint,bigint) from public,anon,service_role;
grant execute on function api.project_cleanup_workspace(uuid,bigint,bigint,bigint) to authenticated;

-- The normal explicit-command claim accepts configured PENDING_EVALUATION
-- routes. It keeps the existing service role, membership, photo, revision,
-- lease, and source-version checks from migration 62.
create or replace function private.claim_cleanup_job(p_job_id bigint,p_trace_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.cleanup_session_jobs%rowtype; v_session signage.cleanup_sessions%rowtype;
  v_photo signage.photo_versions%rowtype; v_version signage.cleanup_versions%rowtype; v_profile jsonb; v_route text; v_source jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode = '42501', message = 'CLEANUP_WORKER_DENIED'; end if;
  if btrim(coalesce(p_trace_id,'')) = '' then raise exception using errcode = '22023', message = 'CLEANUP_TRACE_REQUIRED'; end if;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'CLEANUP_JOB_NOT_FOUND'; end if;
  perform 1 from signage.signs as sign where sign.organization_id = v_job.organization_id and sign.project_id = v_job.project_id and sign.id = v_job.sign_id for no key update;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id;
  select photo.* into v_photo from signage.photo_versions as photo where photo.organization_id = v_job.organization_id and photo.id = v_session.baseline_photo_version_id;
  perform 1 from signage.survey_photo_states as state where state.organization_id = v_job.organization_id
    and state.project_id = v_job.project_id and state.original_photo_version_id = coalesce(v_photo.source_survey_photo_version_id,v_photo.id) for share;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id for update;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id for update;
  if v_job.status = 'RUNNING' and v_job.lease_expires_at <= now() then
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
  select jsonb_build_object('routeKey',registry.route_key,'provider',registry.provider,'modelId',registry.model_id,'purpose',registry.purpose,
    'status',registry.status,'evaluatedAt',registry.evaluated_at,'unitCostMicros',registry.unit_cost_micros,
    'promptTemplate',registry.prompt_template,'requestLimits',registry.request_limits,'outputSchema',registry.output_schema)
  into v_profile from private.ai_model_registry as registry where registry.route_key = v_route
    and ((registry.status = 'APPROVED' and registry.evaluated_at is not null)
      or (registry.status = 'PENDING_EVALUATION' and registry.evaluated_at is null));
  if v_profile is null then raise exception using errcode = '55000', message = 'CLEANUP_MODEL_NOT_APPROVED'; end if;
  v_source := jsonb_build_object('contentHash',v_photo.content_hash,'storageObjectName',v_photo.storage_object_name,
    'mimeType',v_photo.mime_type,'widthPixels',v_photo.width_pixels,'heightPixels',v_photo.height_pixels);
  if v_job.source_cleanup_version_id is not null then
    select version.* into v_version from signage.cleanup_versions as version where version.organization_id = v_job.organization_id and version.id = v_job.source_cleanup_version_id;
    v_source := v_source || jsonb_build_object('contentHash',v_version.clean_plate_hash,'storageObjectName',v_version.clean_plate_storage_object_name,'mimeType','image/png');
  end if;
  update signage.cleanup_session_jobs set status = 'RUNNING',lease_token = gen_random_uuid(),lease_expires_at = now() + interval '10 minutes',
    started_at = now(),profile_snapshot = v_profile where id = p_job_id returning * into v_job;
  return jsonb_build_object('jobId',v_job.id::text,'sessionId',v_session.id::text,'organizationId',v_job.organization_id::text,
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
revoke all on function private.claim_cleanup_job(bigint,text) from public, anon, authenticated;
grant execute on function private.claim_cleanup_job(bigint,text) to service_role;
create or replace function api.claim_cleanup_job(p_job_id bigint,p_trace_id text)
returns jsonb language sql security invoker set search_path = '' as $$ select private.claim_cleanup_job(p_job_id,p_trace_id) $$;
revoke all on function api.claim_cleanup_job(bigint,text) from public, anon, authenticated;
grant execute on function api.claim_cleanup_job(bigint,text) to service_role;
