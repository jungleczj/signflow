-- Expose generated day/night mockups as a read-only projection of the active
-- Cleanup version. This does not update project milestones, versions, or
-- timestamps, and does not change Survey metrics.
alter function api.project_mockup_workspace(uuid,bigint) set schema private;
alter function private.project_mockup_workspace(uuid,bigint)
  rename to project_mockup_workspace_before_generated_mockups;
revoke all on function private.project_mockup_workspace_before_generated_mockups(uuid,bigint)
  from public, anon, authenticated, service_role;

create function private.project_mockup_workspace_with_generated_mockups(
  p_actor_user_id uuid,
  p_project_id bigint
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workspace jsonb;
  v_signs jsonb;
  v_org bigint;
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  -- The previous projection retains project access checks, Survey photo data,
  -- and the existing immutable Concept fields.
  v_workspace := private.project_mockup_workspace_before_generated_mockups(
    p_actor_user_id, p_project_id
  );
  v_org := (v_workspace->>'organizationId')::bigint;

  select coalesce(jsonb_agg(
    sign.value || jsonb_build_object(
      'generatedMockups', coalesce((
        select jsonb_agg(jsonb_build_object(
          'photoVersionId', photo.value->>'id',
          'activeCleanupVersionId', session.active_cleanup_version_id::text,
          'latestJobId', latest.id::text,
          'latestStatus', latest.status,
          'latestCreatedAt', latest.created_at,
          'currentJobId', current_job.id::text,
          'currentCleanupVersionId', current_job.cleanup_version_id::text,
          'currentAt', case when current_job.id is null then null else current_pointer.updated_at end,
          'dayAsset', case when current_job.id is null then null else jsonb_build_object(
            'contentHash', current_job.day_result->>'hash',
            'mimeType', current_job.day_result->>'mimeType',
            'widthPixels', current_job.day_result->'widthPixels',
            'heightPixels', current_job.day_result->'heightPixels',
            'createdAt', current_job.completed_at
          ) end,
          'nightAsset', case when current_job.id is null or current_job.night_result is null
            then null else jsonb_build_object(
              'contentHash', current_job.night_result->>'hash',
              'mimeType', current_job.night_result->>'mimeType',
              'widthPixels', current_job.night_result->'widthPixels',
              'heightPixels', current_job.night_result->'heightPixels',
              'createdAt', current_job.completed_at
            ) end
        ) order by photo.ordinality)
        from jsonb_array_elements(coalesce(sign.value->'photos', '[]'::jsonb))
          with ordinality as photo(value, ordinality)
        join signage.cleanup_sessions as session
          on session.organization_id = v_org
          and session.project_id = p_project_id
          and session.sign_id = (sign.value->>'id')::bigint
          and session.baseline_photo_version_id = (photo.value->>'id')::bigint
          and session.active_cleanup_version_id is not null
        cross join lateral (
          select job.id, job.status, job.created_at
          from signage.mockup_generation_jobs as job
          where job.organization_id = v_org
            and job.project_id = p_project_id
            and job.sign_id = (sign.value->>'id')::bigint
            and job.photo_version_id = (photo.value->>'id')::bigint
            and job.cleanup_version_id = session.active_cleanup_version_id
            and job.status in ('QUEUED','RUNNING','SUCCEEDED','FAILED','MANUAL_REVIEW')
          order by job.created_at desc, job.id desc
          limit 1
        ) as latest
        left join signage.mockup_generation_current as current_pointer
          on current_pointer.organization_id = v_org
          and current_pointer.project_id = p_project_id
          and current_pointer.sign_id = (sign.value->>'id')::bigint
          and current_pointer.photo_version_id = (photo.value->>'id')::bigint
        left join signage.mockup_generation_jobs as current_job
          on current_job.organization_id = current_pointer.organization_id
          and current_job.project_id = current_pointer.project_id
          and current_job.sign_id = current_pointer.sign_id
          and current_job.photo_version_id = current_pointer.photo_version_id
          and current_job.id = current_pointer.job_id
          and current_job.cleanup_version_id = session.active_cleanup_version_id
          and current_job.status = 'SUCCEEDED'
        where private.cleanup_photo_is_current(
          v_org,
          p_project_id,
          (sign.value->>'id')::bigint,
          (photo.value->>'id')::bigint
        )
      ), '[]'::jsonb)
    ) order by sign.ordinality
  ), '[]'::jsonb)
  into v_signs
  from jsonb_array_elements(coalesce(v_workspace->'signs', '[]'::jsonb))
    with ordinality as sign(value, ordinality);

  return jsonb_set(v_workspace, '{signs}', v_signs);
end;
$$;

revoke all on function private.project_mockup_workspace_with_generated_mockups(uuid,bigint)
  from public, anon, service_role;
grant execute on function private.project_mockup_workspace_with_generated_mockups(uuid,bigint)
  to authenticated;

create function api.project_mockup_workspace(p_actor_user_id uuid,p_project_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.project_mockup_workspace_with_generated_mockups(
    p_actor_user_id, p_project_id
  )
$$;

revoke all on function api.project_mockup_workspace(uuid,bigint)
  from public, anon, service_role;
grant execute on function api.project_mockup_workspace(uuid,bigint)
  to authenticated;

-- Projects list is SECURITY INVOKER, while generation tables intentionally
-- deny direct table reads. Aggregate the minimal activity projection once per
-- authorized organization instead of running one lookup for every Project.
create function private.current_mockup_activity_by_project(p_organization_id bigint)
returns table (project_id bigint, last_mockup_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or p_organization_id is null
    or not private.has_active_membership(p_organization_id) then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  return query
  select current_pointer.project_id, max(current_pointer.updated_at)
  from signage.mockup_generation_current as current_pointer
  join signage.mockup_generation_jobs as job
    on job.organization_id = current_pointer.organization_id
    and job.project_id = current_pointer.project_id
    and job.sign_id = current_pointer.sign_id
    and job.photo_version_id = current_pointer.photo_version_id
    and job.id = current_pointer.job_id
    and job.status = 'SUCCEEDED'
  join signage.cleanup_sessions as session
    on session.organization_id = job.organization_id
    and session.project_id = job.project_id
    and session.sign_id = job.sign_id
    and session.baseline_photo_version_id = job.photo_version_id
    and session.active_cleanup_version_id = job.cleanup_version_id
  where current_pointer.organization_id = p_organization_id
    and private.cleanup_photo_is_current(
      p_organization_id, current_pointer.project_id,
      current_pointer.sign_id, current_pointer.photo_version_id
    )
  group by current_pointer.project_id;
end;
$$;

revoke all on function private.current_mockup_activity_by_project(bigint)
  from public, anon, service_role;
grant execute on function private.current_mockup_activity_by_project(bigint)
  to authenticated;
