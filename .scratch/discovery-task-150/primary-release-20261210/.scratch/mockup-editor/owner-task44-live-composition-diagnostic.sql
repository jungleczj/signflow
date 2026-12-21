-- Read-only, Project 11 Task 44 diagnosis. Returns only sign labels, booleans,
-- statuses, and assignment counts; never returns prompts, IDs, image URLs,
-- hashes, user identity, or asset contents.
with readback_capabilities as (
  select
    exists (
      select 1
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and p.proname = 'read_mockup_generation'
        and pg_get_functiondef(p.oid) ilike '%v_job.manifest->''spec''%'
    ) as readback_has_spec,
    exists (
      select 1
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and p.proname = 'read_mockup_generation'
        and pg_get_functiondef(p.oid) ilike '%v_job.manifest->''nightView''%'
    ) as readback_has_night_view,
    exists (
      select 1
      from pg_proc as p
      join pg_namespace as n on n.oid = p.pronamespace
      where n.nspname = 'private'
        and p.proname = 'read_mockup_generation'
        and pg_get_functiondef(p.oid) ilike '%v_job.artwork_version_id%'
    ) as readback_has_artwork_version
), target_signs as (
  select sign.organization_id, sign.project_id, sign.id as sign_id, sign.name
  from app.projects as project
  join signage.signs as sign
    on sign.organization_id = project.organization_id
    and sign.project_id = project.id
  where project.id = 11
    and sign.name in ('Sign 4', 'Sign 6')
), current_jobs as (
  select
    sign.name,
    job.organization_id,
    job.project_id,
    job.sign_id,
    job.photo_version_id,
    job.artwork_version_id,
    job.status,
    job.manifest
  from target_signs as sign
  left join signage.mockup_generation_current as current_pointer
    on current_pointer.organization_id = sign.organization_id
    and current_pointer.project_id = sign.project_id
    and current_pointer.sign_id = sign.sign_id
  left join signage.mockup_generation_jobs as job
    on job.organization_id = current_pointer.organization_id
    and job.project_id = current_pointer.project_id
    and job.sign_id = current_pointer.sign_id
    and job.photo_version_id = current_pointer.photo_version_id
    and job.id = current_pointer.job_id
)
select
  capabilities.readback_has_spec,
  capabilities.readback_has_night_view,
  capabilities.readback_has_artwork_version,
  job.name as sign_name,
  job.status as saved_job_status,
  coalesce(jsonb_typeof(job.manifest->'spec') = 'object', false) as saved_job_has_spec,
  coalesce(jsonb_typeof(job.manifest->'nightView') = 'boolean', false)
    as saved_job_has_night_view,
  coalesce(job.artwork_version_id is not null, false) as saved_job_has_artwork_version,
  coalesce(exists (
    select 1
    from signage.artwork_versions as artwork
    where artwork.organization_id = job.organization_id
      and artwork.project_id = job.project_id
      and artwork.sign_id = job.sign_id
      and artwork.id = job.artwork_version_id
  ), false) as saved_artwork_record_exists,
  coalesce(exists (
    select 1
    from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = job.organization_id
      and assignment.project_id = job.project_id
      and assignment.sign_id = job.sign_id
      and assignment.photo_version_id = job.photo_version_id
      and assignment.artwork_version_id = job.artwork_version_id
      and assignment.superseded_at is null
  ), false) as saved_artwork_is_assigned_to_photo,
  coalesce((
    select count(*)
    from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = job.organization_id
      and assignment.project_id = job.project_id
      and assignment.sign_id = job.sign_id
      and assignment.photo_version_id = job.photo_version_id
      and assignment.superseded_at is null
  ), 0) as active_artwork_count_for_photo
from readback_capabilities as capabilities
cross join current_jobs as job
order by job.name;
