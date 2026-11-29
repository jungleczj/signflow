-- One-time scoped recovery for the already-authorized project 12 / sign 41
-- job 88. The uploaded first attempt has been independently downloaded and
-- SHA-256-verified. A dry-run appends a deliberate exception inside this
-- single atomic DO statement, so all writes in that rehearsal roll back.
do $recover_job_88$
declare
  v_job signage.mockup_generation_jobs%rowtype;
  v_best signage.mockup_generation_attempts%rowtype;
  v_result jsonb;
begin
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  perform set_config('request.jwt.claim.role','service_role',true);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:25:12:41:23',0));
  select * into strict v_job from signage.mockup_generation_jobs
    where id=88 and organization_id=25 and project_id=12 and sign_id=41
      and photo_version_id=23 for update;
  if v_job.status <> 'MANUAL_REVIEW'
    or v_job.error_code <> 'MOCKUP_ASSET_WRITE_FAILED'
    or v_job.selected_attempt_no is not null
    or v_job.lease_token is null
    or v_job.night_prompt is null
    or v_job.day_result is null
    or v_job.night_result is not null then
    raise exception 'JOB_88_RECOVERY_PRECONDITION_FAILED';
  end if;
  if not private.mockup_generation_source_is_current(
    v_job.organization_id,v_job.project_id,v_job.sign_id,
    v_job.photo_version_id,v_job.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.artwork_version_id) then
    raise exception 'JOB_88_SOURCE_CHANGED';
  end if;
  if exists (
    select 1 from signage.mockup_generation_jobs as newer
    where newer.organization_id=25 and newer.project_id=12
      and newer.sign_id=41 and newer.photo_version_id=23 and newer.id>88
  ) or exists (
    select 1 from signage.mockup_generation_current
    where organization_id=25 and project_id=12 and sign_id=41
      and photo_version_id=23
  ) then
    raise exception 'JOB_88_NEWER_RESULT_EXISTS';
  end if;
  if (select count(*) from signage.mockup_generation_attempts
      where organization_id=25 and job_id=88 and phase='PRIMARY') <> 3
    or not exists (
      select 1 from signage.mockup_generation_attempts
      where organization_id=25 and job_id=88 and attempt_no=3
        and state='CALL_STARTED' and day_result is null
        and night_result is null and review is null
    ) then
    raise exception 'JOB_88_ATTEMPT_HISTORY_CHANGED';
  end if;
  select * into strict v_best from signage.mockup_generation_attempts
    where organization_id=25 and job_id=88 and attempt_no=1
      and state='REVIEWED' and review->>'verdict'='PASS'
      and review->'checks'=jsonb_build_object(
        'artworkIdentity','PASS','oldSignRemoved','PASS',
        'dayLightsOff','PASS','nightSignPresent','PASS',
        'sceneConsistency','PASS','returnAppearance','PASS')
      and (review->>'confidence')::numeric=0.72
      and day_result is not null and night_result is not null;
  if v_best.day_result->>'path' is distinct from
      '25/project-assets/' || (v_best.day_result->>'hash')
    or v_best.night_result->>'path' is distinct from
      '25/project-assets/' || (v_best.night_result->>'hash') then
    raise exception 'JOB_88_CANDIDATE_PATH_INVALID';
  end if;
  update signage.mockup_generation_jobs set status='RUNNING'
    where id=88 and organization_id=25 and status='MANUAL_REVIEW';
  v_result := private.publish_best_mockup_generation_attempt(
    88,v_job.lease_token,'task128-job88-best-eligible-recovery-20261128');
  if v_result->>'status' <> 'SUCCEEDED'
    or v_result->>'selectedAttemptNo' <> '1'
    or v_result->>'selection' <> 'BEST_ELIGIBLE' then
    raise exception 'JOB_88_SELECTION_UNEXPECTED';
  end if;
end;
$recover_job_88$;
