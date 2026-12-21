-- source: supabase/schemas/92_mockup_generation_composition_readback.sql
-- Read back the frozen, photo-scoped input that produced a saved Mockup.
-- Keep the authorization and source-current checks from the active generation
-- read path; expose only the selected artwork id and editable Composition data.
create or replace function private.read_mockup_generation(
  p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_job signage.mockup_generation_jobs%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select organization_id into v_org from app.projects where id = p_project_id
    and private.has_active_membership(organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  if p_job_id is not null then
    select * into v_job from signage.mockup_generation_jobs
    where organization_id = v_org and project_id = p_project_id and id = p_job_id
    for update;
    if v_job.status = 'QUEUED' and v_job.created_at < now() - interval '2 minutes' then
      update signage.mockup_generation_jobs set status = 'FAILED',
        error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
    if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
      update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
        error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
  elsif p_sign_id is not null and p_photo_version_id is not null then
    select job.* into v_job from signage.mockup_generation_current as current
      join signage.mockup_generation_jobs as job
        on job.organization_id = current.organization_id and job.id = current.job_id
      where current.organization_id = v_org and current.project_id = p_project_id
        and current.sign_id = p_sign_id and current.photo_version_id = p_photo_version_id
        and job.status = 'SUCCEEDED'
        and private.mockup_generation_source_is_current(
          v_org,p_project_id,p_sign_id,p_photo_version_id,job.cleanup_version_id
        );
  end if;
  if v_job.id is null then return null; end if;
  return jsonb_build_object(
    'id', v_job.id::text,
    'organizationId', v_org::text,
    'cleanupVersionId', v_job.cleanup_version_id::text,
    'status', v_job.status,
    'dayHash', v_job.day_result->>'hash',
    'nightHash', v_job.night_result->>'hash',
    'placement', v_job.manifest->'placement',
    'spec', v_job.manifest->'spec',
    'nightView', v_job.manifest->'nightView',
    'artworkVersionId', v_job.artwork_version_id::text,
    'errorCode', v_job.error_code
  );
end;
$$;

revoke all on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  from public, anon, service_role;
grant execute on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  to authenticated;
