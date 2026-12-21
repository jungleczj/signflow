-- Read-only, sanitized diagnostic for the current Sign 1 Generate failure.
-- Run manually in Supabase SQL Editor. It returns no prompts, images, actor IDs,
-- organization IDs, Artwork paths, content hashes, or API keys.
select
  job.id as job_id,
  job.photo_version_id,
  job.cleanup_version_id,
  job.status,
  job.error_code,
  job.trace_id,
  job.created_at,
  job.started_at,
  job.completed_at,
  case
    when job.started_at is null or job.completed_at is null then null
    else round(
      extract(epoch from (job.completed_at - job.started_at))::numeric,
      1
    )
  end as run_seconds
from signage.mockup_generation_jobs as job
where job.project_id = 11
  and job.sign_id = 39
order by job.id desc
limit 8;

-- Follow-up 1: did a no-Cleanup request actually create a generation job?
-- An empty result means no job was inserted with the original-photo source.
select
  job.id as job_id,
  job.photo_version_id,
  job.status,
  job.error_code,
  job.trace_id,
  job.created_at,
  job.started_at,
  job.completed_at
from signage.mockup_generation_jobs as job
where job.project_id = 11
  and job.sign_id = 39
  and job.cleanup_version_id is null
order by job.id desc
limit 10;

-- Follow-up 2: show the selected Sign's photo IDs and whether each has an
-- active, successful Cleanup plate. This distinguishes the original-photo
-- source from a saved Cleanup source without returning image paths or hashes.
select
  photo.id as photo_version_id,
  session.status as cleanup_session_status,
  session.active_cleanup_version_id,
  (cleanup.id is not null
    and cleanup.status = 'SUCCEEDED'
    and cleanup.clean_plate_hash is not null) as has_active_clean_plate
from signage.photo_versions as photo
left join signage.cleanup_sessions as session
  on session.organization_id = photo.organization_id
  and session.project_id = photo.project_id
  and session.sign_id = photo.sign_id
  and session.baseline_photo_version_id = photo.id
left join signage.cleanup_versions as cleanup
  on cleanup.organization_id = session.organization_id
  and cleanup.project_id = session.project_id
  and cleanup.sign_id = session.sign_id
  and cleanup.photo_version_id = session.baseline_photo_version_id
  and cleanup.id = session.active_cleanup_version_id
where photo.project_id = 11
  and photo.sign_id = 39
order by photo.id desc
limit 20;
