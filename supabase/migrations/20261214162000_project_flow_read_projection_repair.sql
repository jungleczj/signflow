-- source: supabase/schemas/201_project_flow_read_projection_repair.sql
-- Restore the complete existing project-list fact projection in a new forward migration.
-- A prior production definition omitted Survey readiness and Mockup activity fields.
-- Projects list includes current active Mockup activity and up to three recent
-- generated day-image hashes for the grid cards.
-- Survey readiness still gates the uncommitted In Design presentation.
-- OUR DESIGN: Projects page uses the same current Survey photo and PM checklist
-- projections as the workspace. This status is reversible when evidence changes.
-- Recent activity also includes a saved 3D mockup only while its source cleanup
-- remains active; generation does not advance the Project lifecycle milestone.
--
-- Generation tables intentionally deny direct reads to SECURITY INVOKER callers.
-- Aggregate the minimal recent-mockup projection through a SECURITY DEFINER
-- helper guarded by the caller's active membership, matching the existing
-- current_mockup_activity_by_project pattern.
create or replace function private.recent_mockups_by_project(p_organization_id bigint)
returns table (project_id bigint, mockups jsonb, mockup_count integer)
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
  with deduped as (
    select distinct on (job.project_id, job.day_result->>'hash')
      job.project_id,
      job.day_result->>'hash' as hash,
      coalesce(job.completed_at, job.created_at) as created_at,
      job.id
    from signage.mockup_generation_jobs as job
    where job.organization_id = p_organization_id
      and job.status in ('SUCCEEDED','MANUAL_REVIEW')
      and private.mockup_generation_source_is_current(job.organization_id,job.project_id,job.sign_id,job.photo_version_id,job.cleanup_version_id)
      and private.mockup_artwork_is_active_for_photo(job.organization_id,job.project_id,job.sign_id,job.photo_version_id,job.artwork_version_id)
      and job.day_result->>'hash' ~ '^[0-9a-f]{64}$'
    order by job.project_id, job.day_result->>'hash',
      coalesce(job.completed_at, job.created_at) desc, job.id desc
  ), ranked as (
    select deduped.*,
      row_number() over (
        partition by deduped.project_id
        order by deduped.created_at desc, deduped.id desc
      ) as recent_rank
    from deduped
  )
  select
    ranked.project_id,
    coalesce(jsonb_agg(
      jsonb_build_object('hash', ranked.hash, 'createdAt', ranked.created_at)
      order by ranked.created_at desc, ranked.id desc
    ) filter (where ranked.recent_rank <= 3), '[]'::jsonb),
    count(*)::integer
  from ranked
  group by ranked.project_id;
end;
$$;

revoke all on function private.recent_mockups_by_project(bigint)
  from public, anon, service_role;
grant execute on function private.recent_mockups_by_project(bigint)
  to authenticated;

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
  with recent_mockup_projection as materialized (
    select recent.project_id, recent.mockups, recent.mockup_count
    from private.recent_mockups_by_project(v_organization_id) as recent
  ), project_activity as materialized (
    select project.*,
      mockup.last_mockup_at is not null as has_current_mockup,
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
          'has_current_mockup', project.has_current_mockup,
          'recent_mockups', coalesce((
            select projection.mockups
            from recent_mockup_projection as projection
            where projection.project_id = project.id
          ), '[]'::jsonb),
          'recent_mockup_count', coalesce((
            select projection.mockup_count
            from recent_mockup_projection as projection
            where projection.project_id = project.id
          ), 0),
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
