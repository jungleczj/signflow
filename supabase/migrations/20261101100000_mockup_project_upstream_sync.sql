-- source: supabase/schemas/85_mockup_generation_project_projection.sql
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

-- source: supabase/schemas/86_projects_page_mockup_activity.sql
-- OUR DESIGN: Projects page uses the same current Survey photo and PM checklist
-- projections as the workspace. This status is reversible when evidence changes.
-- Recent activity also includes a saved 3D mockup only while its source cleanup
-- remains active; generation does not advance the Project lifecycle milestone.
create or replace function api.projects_page(
  p_actor_user_id uuid,
  p_limit integer,
  p_after_updated_at timestamptz default null,
  p_after_id bigint default null
)
returns table (projects jsonb, next_cursor jsonb)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_organization_id bigint;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'PROJECT_LIMIT_INVALID';
  end if;
  if (p_after_updated_at is null) is distinct from (p_after_id is null) then
    raise exception using errcode = '22023', message = 'PROJECT_CURSOR_INVALID';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = p_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  return query
  with project_activity as materialized (
    select project.*,
      greatest(project.updated_at, coalesce(mockup.last_mockup_at, project.updated_at))
        as activity_updated_at
    from app.projects as project
    left join private.current_mockup_activity_by_project(v_organization_id) as mockup
      on mockup.project_id = project.id
    where project.organization_id = v_organization_id
  ), selected_window as materialized (
    select project_activity.*
    from project_activity
    where (
        p_after_updated_at is null
        or (project_activity.activity_updated_at, project_activity.id)
          < (p_after_updated_at, p_after_id)
      )
    order by project_activity.activity_updated_at desc, project_activity.id desc
    limit p_limit + 1
  ),
  selected as materialized (
    select selected_window.*
    from selected_window
    order by selected_window.activity_updated_at desc, selected_window.id desc
    limit p_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', project.id::text,
          'organization_id', project.organization_id::text,
          'client_id', project.client_id::text,
          'client_name', client.name,
          'name', project.name,
          'notes', project.notes,
          'origin', project.origin,
          'current_milestone', project.current_milestone,
          'address_line_1', location.address_line_1,
          'city', location.city,
          'region', location.region,
          'postal_code', location.postal_code,
          'latitude', location.latitude,
          'longitude', location.longitude,
          'sign_count', (
            select count(*)::integer
            from signage.signs as sign
            where sign.organization_id = project.organization_id
              and sign.project_id = project.id
              and sign.deleted_at is null
          ),
          'survey_status', (
            with survey_projection as materialized (
              select
                api.read_project_survey_photos(project.id) as photos,
                api.read_project_survey_checklist(project.id) as checklist
            ), survey_counts as (
              select
                jsonb_array_length(projection.photos->'signs') as sign_count,
                (projection.photos->'counts'->>'activePhotos')::integer as active_photo_count,
                (select count(*)::integer
                 from jsonb_array_elements(projection.photos->'signs') as sign(value)
                 where exists (
                   select 1
                   from jsonb_array_elements(sign.value->'photos') as photo(value)
                   cross join lateral jsonb_array_elements(photo.value->'measurements') as measurement(value)
                   where measurement.value->>'dimensionKind' in ('WIDTH', 'HEIGHT')
                     and measurement.value->>'coreMeasurement' = 'true'
                     and (measurement.value->>'realLengthInches')::numeric > 0
                 )) as ready_sign_count,
                jsonb_array_length(projection.checklist->'items') as checklist_count,
                (select count(*)::integer
                 from jsonb_array_elements(projection.checklist->'items') as item(value)
                 where item.value->>'checked' = 'true') as checked_count
              from survey_projection as projection
            )
            select case
              when sign_count > 0 and checklist_count > 0
                and ready_sign_count = sign_count
                and checked_count = checklist_count
                then 'SURVEY_COMPLETE'
              when active_photo_count > 0 or checked_count > 0
                then 'SURVEY_IN_PROGRESS'
              else 'NEEDS_SURVEY'
            end
            from survey_counts
          ),
          'map_count', (
            select count(*)::integer
            from app.project_maps as map
            where map.organization_id = project.organization_id
              and map.project_id = project.id
          ),
          'latest_event', (
            select jsonb_build_object(
              'milestone', event.milestone,
              'occurred_at', event.occurred_at
            )
            from app.project_stage_events as event
            where event.organization_id = project.organization_id
              and event.project_id = project.id
            order by event.occurred_at desc, event.id desc
            limit 1
          ),
          'version', project.version,
          'created_at', project.created_at,
          'updated_at', project.activity_updated_at
        ) order by project.activity_updated_at desc, project.id desc
      )
      from selected as project
      join app.clients as client
        on client.organization_id = project.organization_id
       and client.id = project.client_id
      join app.project_sites as site
        on site.organization_id = project.organization_id
       and site.project_id = project.id
      join app.client_locations as location
        on location.organization_id = site.organization_id
       and location.id = site.client_location_id
    ), '[]'::jsonb),
    case
      when (select count(*) from selected_window) > p_limit then (
        select jsonb_build_object(
          'updatedAt', project.activity_updated_at,
          'id', project.id::text
        )
        from selected as project
        order by project.activity_updated_at, project.id
        limit 1
      )
      else null
    end;
end;
$$;
