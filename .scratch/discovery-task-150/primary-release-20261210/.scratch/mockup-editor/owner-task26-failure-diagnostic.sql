-- Read-only, sanitized diagnostic for the latest Project 11 mockup attempts.
-- Run manually in Supabase SQL Editor. It does not return prompts, images,
-- actor IDs, organization IDs, artwork paths or API keys.
select
  job.id,
  job.sign_id,
  job.photo_version_id,
  job.cleanup_version_id,
  job.status,
  job.error_code,
  job.manifest->'spec'->>'signType' as sign_type,
  job.manifest->'spec'->>'material' as material,
  job.manifest->'spec'->>'lighting' as lighting,
  job.manifest->'spec'->'face' as face_spec,
  job.manifest->'spec'->'return' as return_spec,
  job.manifest->'spec'->'led' as led_spec,
  (job.night_prompt is not null) as requested_night_view,
  (job.day_result is not null) as day_result_saved,
  (job.night_result is not null) as night_result_saved,
  round(extract(epoch from (job.completed_at - job.started_at))::numeric, 1)
    as run_seconds,
  current_pointer.job_id as current_saved_job_id,
  left(job.command_hash, 12) as command_hash_prefix,
  job.trace_id,
  job.created_at,
  job.started_at,
  job.completed_at
from signage.mockup_generation_jobs as job
left join signage.mockup_generation_current as current_pointer
  on current_pointer.organization_id = job.organization_id
  and current_pointer.project_id = job.project_id
  and current_pointer.sign_id = job.sign_id
  and current_pointer.photo_version_id = job.photo_version_id
where job.project_id = 11
order by job.id desc
limit 8;
