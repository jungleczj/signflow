-- Read-only: inspect the latest Cleanup jobs for the open Project 11.
-- Returns job lifecycle/error metadata only; no identities or image/storage data.
select
  id::text as job_id,
  operation,
  status,
  error_code,
  trace_id,
  created_at,
  started_at,
  completed_at,
  case
    when started_at is null then null
    else round(
      extract(epoch from (coalesce(completed_at, now()) - started_at))::numeric,
      1
    )
  end as elapsed_seconds
from signage.cleanup_session_jobs
where project_id = 11
order by created_at desc
limit 10;
