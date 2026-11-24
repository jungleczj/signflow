-- Owner-run, read-only diagnosis for the current Project 11 Mockup failure.
-- Returns only job identity, safe status/code/trace, and lighting-mode flags.
-- Does not return prompts, images, paths, hashes, actor IDs, or credentials.
select
  job.id as job_id,
  job.sign_id,
  job.photo_version_id,
  job.status,
  job.error_code,
  job.trace_id,
  job.cleanup_version_id is null as uses_original_photo,
  job.night_prompt is not null as includes_night_render,
  job.manifest #>> '{spec,led,enabled}' as led_enabled,
  job.manifest #>> '{spec,lighting}' as lighting_mode,
  job.created_at,
  job.started_at,
  job.completed_at
from signage.mockup_generation_jobs as job
where job.project_id = 11
order by job.id desc
limit 20;
