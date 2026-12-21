-- Read-only status for the currently stuck Cleanup generation.
-- Run manually in the Supabase SQL Editor. No actor, prompt, image or key is returned.
select
  job.id,
  job.operation,
  job.status,
  job.error_code,
  job.created_at,
  job.started_at,
  job.lease_expires_at,
  job.completed_at,
  round(extract(epoch from (now() - job.started_at))::numeric, 1) as running_seconds,
  (job.lease_expires_at is not null and job.lease_expires_at <= now()) as lease_expired,
  session.status as session_status,
  session.revision as session_revision
from signage.cleanup_session_jobs as job
join signage.cleanup_sessions as session
  on session.organization_id = job.organization_id
 and session.id = job.session_id
where job.id = 24
  and job.project_id = 11
  and job.sign_id = 38
  and job.session_id = 2;
