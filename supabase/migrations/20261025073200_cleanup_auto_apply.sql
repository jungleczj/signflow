-- source: supabase/schemas/77_cleanup_auto_apply.sql
-- Successful Cleanup generation becomes the active version in the same transaction
-- that writes the immutable output. A client can navigate away without losing it.
create or replace function private.complete_cleanup_job(p_job_id bigint,p_lease_token uuid,p_result jsonb,p_trace_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.cleanup_session_jobs%rowtype; v_session signage.cleanup_sessions%rowtype;
  v_photo signage.photo_versions%rowtype; v_source_version signage.cleanup_versions%rowtype;
  v_status text; v_version_id bigint; v_candidate jsonb; v_cumulative_remove jsonb; v_cumulative_keep jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception using errcode = '42501', message = 'CLEANUP_WORKER_DENIED'; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' or btrim(coalesce(p_trace_id,'')) = ''
    or coalesce(p_result->>'status','') not in ('DETECTED','SUCCEEDED','FAILED','REJECTED') then
    raise exception using errcode = '22023', message = 'CLEANUP_RESULT_INVALID';
  end if;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id;
  if not found then raise exception using errcode = '23503', message = 'CLEANUP_JOB_NOT_FOUND'; end if;
  perform 1 from signage.signs as sign where sign.organization_id = v_job.organization_id and sign.project_id = v_job.project_id and sign.id = v_job.sign_id for no key update;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id;
  select photo.* into v_photo from signage.photo_versions as photo where photo.organization_id = v_job.organization_id and photo.id = v_session.baseline_photo_version_id;
  perform 1 from signage.survey_photo_states as state where state.organization_id = v_job.organization_id
    and state.project_id = v_job.project_id and state.original_photo_version_id = coalesce(v_photo.source_survey_photo_version_id,v_photo.id) for share;
  select session.* into v_session from signage.cleanup_sessions as session where session.organization_id = v_job.organization_id and session.id = v_job.session_id for update;
  select job.* into v_job from signage.cleanup_session_jobs as job where job.id = p_job_id for update;
  if p_lease_token is null or p_lease_token is distinct from v_job.lease_token then raise exception using errcode = '42501', message = 'CLEANUP_LEASE_INVALID'; end if;
  if v_job.status in ('DETECTED','SUCCEEDED','FAILED','REJECTED') then
    if v_job.result is distinct from p_result then raise exception using errcode = '23505', message = 'CLEANUP_COMPLETION_CONFLICT'; end if;
    return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status,'cleanupVersionId',v_job.cleanup_version_id::text,'replayed',true);
  end if;
  if v_job.status <> 'RUNNING' then
    return jsonb_build_object('jobId',v_job.id::text,'status',v_job.status,'cleanupVersionId',null,'replayed',false);
  end if;
  if v_session.revision <> v_job.session_revision
    or not private.cleanup_photo_is_current(v_job.organization_id,v_job.project_id,v_job.sign_id,v_session.baseline_photo_version_id)
    or not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
      where member.organization_id = v_job.organization_id and member.user_id = v_job.actor_user_id and member.status = 'active'
        and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then
    update signage.cleanup_session_jobs set status = 'STALE',error_code = 'CLEANUP_JOB_STALE',completed_at = now() where id = p_job_id;
    return jsonb_build_object('jobId',v_job.id::text,'status','STALE','cleanupVersionId',null,'replayed',false);
  end if;
  if v_job.lease_expires_at <= now() then
    update signage.cleanup_session_jobs set status = 'MANUAL_REVIEW', error_code = 'CLEANUP_LEASE_EXPIRED_AMBIGUOUS',completed_at = now() where id = p_job_id;
    update signage.cleanup_sessions set status = 'MANUAL_REVIEW',updated_at = now() where id = v_session.id;
    return jsonb_build_object('jobId',v_job.id::text,'status','MANUAL_REVIEW','cleanupVersionId',null,'replayed',false);
  end if;
  v_status := p_result->>'status';
  if v_job.source_cleanup_version_id is not null then
    select version.* into v_source_version from signage.cleanup_versions as version
    where version.organization_id = v_job.organization_id and version.id = v_job.source_cleanup_version_id;
  end if;
  if v_status = 'DETECTED' then
    if v_job.operation <> 'DETECT' or jsonb_typeof(p_result->'candidates') is distinct from 'array'
      or jsonb_array_length(p_result->'candidates') > 16
      or p_result->>'inputHash' is distinct from coalesce(v_source_version.clean_plate_hash,v_photo.content_hash)
      or jsonb_typeof(p_result->'modelSnapshot') is distinct from 'object'
      or p_result->'modelSnapshot'->>'provider' is distinct from v_job.profile_snapshot->>'provider'
      or p_result->'modelSnapshot'->>'modelId' is distinct from v_job.profile_snapshot->>'modelId'
      or jsonb_typeof(p_result->'usage') is distinct from 'object' then
      raise exception using errcode = '22023', message = 'CLEANUP_DETECTION_INVALID';
    end if;
    for v_candidate in select value from jsonb_array_elements(p_result->'candidates') loop
      if jsonb_typeof(v_candidate) <> 'object' or btrim(coalesce(v_candidate->>'id','')) = '' or char_length(v_candidate->>'id') > 100
        or v_candidate - array['id','label','confidence','ambiguous','removeMask','keepMask'] <> '{}'::jsonb
        or btrim(coalesce(v_candidate->>'label','')) = '' or char_length(v_candidate->>'label') > 200
        or jsonb_typeof(v_candidate->'confidence') is distinct from 'number' or jsonb_typeof(v_candidate->'ambiguous') is distinct from 'boolean'
        or not private.cleanup_polygons_valid(v_candidate->'removeMask') or not private.cleanup_polygons_valid(v_candidate->'keepMask') then
        raise exception using errcode = '22023', message = 'CLEANUP_DETECTION_INVALID';
      end if;
      if (v_candidate->>'confidence')::numeric not between 0 and 1 or jsonb_array_length(v_candidate->'removeMask') = 0 then
        raise exception using errcode = '22023', message = 'CLEANUP_DETECTION_INVALID';
      end if;
    end loop;
    if (select count(*) from jsonb_array_elements(p_result->'candidates')) <>
      (select count(distinct value->>'id') from jsonb_array_elements(p_result->'candidates')) then
      raise exception using errcode = '22023', message = 'CLEANUP_DETECTION_DUPLICATE_ID';
    end if;
  elsif v_status = 'SUCCEEDED' then
    if v_job.source_cleanup_version_id is not null then
      select version.* into v_source_version from signage.cleanup_versions as version
      where version.organization_id = v_job.organization_id and version.id = v_job.source_cleanup_version_id;
    end if;
    v_cumulative_remove := coalesce(v_source_version.remove_mask->'polygons','[]'::jsonb) || v_job.remove_mask;
    v_cumulative_keep := coalesce(v_source_version.keep_mask->'polygons','[]'::jsonb) || v_job.keep_mask;
    if not private.cleanup_polygons_valid(v_cumulative_remove) or not private.cleanup_polygons_valid(v_cumulative_keep)
      or jsonb_array_length(v_cumulative_remove) + jsonb_array_length(v_cumulative_keep) > 32
      or p_result->'cumulativeRemoveMask' is distinct from v_cumulative_remove
      or p_result->'cumulativeKeepMask' is distinct from v_cumulative_keep then
      raise exception using errcode = '23514', message = 'CLEANUP_CUMULATIVE_MASK_INVALID';
    end if;
    if v_job.operation = 'DETECT' or coalesce(p_result->>'contentHash','') !~ '^[0-9a-f]{64}$'
      or p_result->>'storageObjectName' is distinct from v_job.organization_id::text || '/project-assets/' || (p_result->>'contentHash')
      or (p_result->>'widthPixels')::integer is distinct from v_photo.width_pixels
      or (p_result->>'heightPixels')::integer is distinct from v_photo.height_pixels
      or p_result->>'mimeType' is distinct from 'image/png'
      or coalesce(p_result->>'inputHash','') !~ '^[0-9a-f]{64}$'
      or p_result->>'inputHash' is distinct from coalesce(v_source_version.clean_plate_hash,v_photo.content_hash)
      or jsonb_typeof(p_result->'qaReport') is distinct from 'object'
      or p_result->'qaReport'->'accepted' is distinct from 'true'::jsonb
      or p_result->'qaReport'->'outsideChangedPixels' is distinct from '0'::jsonb
      or p_result->'qaReport'->>'baselineHash' is distinct from v_session.baseline_content_hash
      or jsonb_typeof(p_result->'modelSnapshot') is distinct from 'object'
      or p_result->'modelSnapshot'->>'provider' is distinct from v_job.profile_snapshot->>'provider'
      or p_result->'modelSnapshot'->>'modelId' is distinct from v_job.profile_snapshot->>'modelId'
      or jsonb_typeof(p_result->'usage') is distinct from 'object' then
      raise exception using errcode = '23514', message = 'CLEANUP_OUTPUT_QA_INVALID';
    end if;
    perform 1 from storage.objects as object where object.bucket_id = 'project-assets' and object.name = p_result->>'storageObjectName';
    if not found then raise exception using errcode = '23503', message = 'CLEANUP_OUTPUT_NOT_FOUND'; end if;
    insert into signage.cleanup_versions (organization_id,project_id,sign_id,photo_version_id,remove_mask,keep_mask,
      clean_plate_storage_object_name,clean_plate_hash,status,provider_route_key,created_by_user_id,idempotency_key,command_hash)
    values (v_job.organization_id,v_job.project_id,v_job.sign_id,v_session.baseline_photo_version_id,
      jsonb_build_object('polygons',v_cumulative_remove),jsonb_build_object('polygons',v_cumulative_keep),
      p_result->>'storageObjectName',p_result->>'contentHash','SUCCEEDED',v_job.profile_snapshot->>'routeKey',
      v_job.actor_user_id,'cleanup-session-job:' || v_job.id::text,v_job.command_hash) returning id into v_version_id;
  elsif coalesce(p_result->>'errorCode','') !~ '^CLEANUP_[A-Z0-9_]{1,80}$' then
    raise exception using errcode = '22023', message = 'CLEANUP_ERROR_CODE_INVALID';
  end if;
  update signage.cleanup_session_jobs set status = v_status,result = p_result,cleanup_version_id = v_version_id,
    error_code = case when v_status in ('FAILED','REJECTED') then p_result->>'errorCode' else null end,completed_at = now() where id = p_job_id;
  -- Commit the saved image and its active selection in this same transaction.
  update signage.cleanup_sessions set status = case v_status when 'DETECTED' then 'READY' when 'SUCCEEDED' then 'APPLIED' else v_status end,
    active_cleanup_version_id = case when v_status = 'SUCCEEDED' then v_version_id else active_cleanup_version_id end,
    updated_at = now() where id = v_session.id;
  return jsonb_build_object('jobId',v_job.id::text,'status',v_status,'cleanupVersionId',v_version_id::text,'replayed',false);
end;
$$;
revoke all on function private.complete_cleanup_job(bigint,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function private.complete_cleanup_job(bigint,uuid,jsonb,text) to service_role;
