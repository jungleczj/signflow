-- source: supabase/schemas/131_mockup_temporary_candidate_preview.sql
-- A temporary image is readable only through the same authenticated project
-- boundary as the job read. It never changes the published current pointer.
create function private.read_mockup_generation_preview(
  p_project_id bigint, p_job_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_org bigint;
  v_job signage.mockup_generation_jobs%rowtype;
  v_attempt signage.mockup_generation_attempts%rowtype;
  v_day_hash text;
  v_night_hash text;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select organization_id into v_org from app.projects
    where id = p_project_id and private.has_active_membership(organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  select * into v_job from signage.mockup_generation_jobs
    where organization_id = v_org and project_id = p_project_id
      and id = p_job_id and status in ('QUEUED','RUNNING');
  if not found then return null; end if;
  if not private.mockup_generation_source_is_current(
    v_org,p_project_id,v_job.sign_id,v_job.photo_version_id,v_job.cleanup_version_id
  ) or not private.mockup_artwork_is_active_for_photo(
    v_org,p_project_id,v_job.sign_id,v_job.photo_version_id,v_job.artwork_version_id
  ) then
    return null;
  end if;
  select * into v_attempt from signage.mockup_generation_attempts as attempt
    where organization_id = v_org and project_id = p_project_id
      and sign_id = v_job.sign_id and photo_version_id = v_job.photo_version_id
      and job_id = p_job_id and state = 'REVIEWED'
      and day_result->>'hash' ~ '^[a-f0-9]{64}$'
      and (coalesce((v_job.manifest->>'nightView')::boolean,false) = false
        or night_result->>'hash' ~ '^[a-f0-9]{64}$')
    -- Prefer the same six-check PASS rule used for final publication, then
    -- higher calibrated confidence. Ties and missing scores keep the first
    -- available image instead of replacing it just because it is newer.
    order by case when attempt.review->>'verdict' = 'PASS'
      and attempt.review->'checks' = jsonb_build_object(
        'artworkIdentity','PASS','oldSignRemoved','PASS','dayLightsOff','PASS',
        'nightSignPresent','PASS','sceneConsistency','PASS','returnAppearance','PASS')
      then 1 else 0 end desc,
      case when jsonb_typeof(attempt.review->'confidence') = 'number'
        then (attempt.review->>'confidence')::numeric end desc nulls last,
      attempt.attempt_no asc limit 1;
  if not found then return null; end if;
  v_day_hash := v_attempt.day_result->>'hash';
  v_night_hash := v_attempt.night_result->>'hash';
  return jsonb_build_object(
    'candidateId', md5(v_day_hash || ':' || coalesce(v_night_hash,'')),
    'dayHash', v_day_hash,
    'nightHash', v_night_hash,
    'organizationId', v_org::text
  );
end;
$$;
revoke all on function private.read_mockup_generation_preview(bigint,bigint)
  from public, anon, service_role;
grant execute on function private.read_mockup_generation_preview(bigint,bigint)
  to authenticated;

create function api.read_mockup_generation_preview(
  p_project_id bigint, p_job_id bigint
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.read_mockup_generation_preview(p_project_id,p_job_id)
$$;
revoke all on function api.read_mockup_generation_preview(bigint,bigint)
  from public, anon, service_role;
grant execute on function api.read_mockup_generation_preview(bigint,bigint)
  to authenticated;
