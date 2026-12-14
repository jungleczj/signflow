-- source: supabase/schemas/199_mockup_available_project_projection.sql
-- Available saved images are separate from accepted/current images.
-- Preserve all existing current fields and authorization; do not promote QA failures.
create or replace function private.project_mockup_workspace_with_generated_mockups(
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
          'faceColor', case
            when current_job.id is null then null
            when current_job.manifest->'spec'->'face'->'color'->>'source' = 'CUSTOM'
              and current_job.manifest->'spec'->'face'->'color'->>'srgb' ~ '^#[0-9A-Fa-f]{6}$'
              then current_job.manifest->'spec'->'face'->'color'->>'srgb'
            else null
          end,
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
          , 'available', case when available.id is null then null else jsonb_build_object(
            'jobId', available.id::text,
            'status', available.status,
            'cleanupVersionId', available.cleanup_version_id::text,
            'createdAt', available.completed_at,
            'faceColor', case when available.manifest#>>'{spec,face,color,source}'='CUSTOM'
              then available.manifest#>>'{spec,face,color,srgb}' else null end,
            'dayAsset', jsonb_build_object(
              'contentHash', available.day_result->>'hash',
              'mimeType', available.day_result->>'mimeType',
              'widthPixels', available.day_result->'widthPixels',
              'heightPixels', available.day_result->'heightPixels',
              'createdAt', available.completed_at),
            'nightAsset', case when available.night_result is null then null else jsonb_build_object(
              'contentHash', available.night_result->>'hash',
              'mimeType', available.night_result->>'mimeType',
              'widthPixels', available.night_result->'widthPixels',
              'heightPixels', available.night_result->'heightPixels',
              'createdAt', available.completed_at) end
          ) end
        ) order by photo.ordinality)
        from jsonb_array_elements(coalesce(sign.value->'photos', '[]'::jsonb))
          with ordinality as photo(value, ordinality)
        left join signage.cleanup_sessions as session
          on session.organization_id = v_org
          and session.project_id = p_project_id
          and session.sign_id = (sign.value->>'id')::bigint
          and session.baseline_photo_version_id = (photo.value->>'id')::bigint
        cross join lateral (
          select job.id, job.status, job.created_at, job.cleanup_version_id
          from signage.mockup_generation_jobs as job
          where job.organization_id = v_org
            and job.project_id = p_project_id
            and job.sign_id = (sign.value->>'id')::bigint
            and job.photo_version_id = (photo.value->>'id')::bigint
            and job.cleanup_version_id is not distinct from session.active_cleanup_version_id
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
          and current_job.cleanup_version_id is not distinct from session.active_cleanup_version_id
          and current_job.status = 'SUCCEEDED'
        left join lateral (
          select saved.* from signage.mockup_generation_jobs saved
          where saved.organization_id=v_org and saved.project_id=p_project_id
            and saved.sign_id=(sign.value->>'id')::bigint
            and saved.photo_version_id=(photo.value->>'id')::bigint
            and saved.cleanup_version_id is not distinct from session.active_cleanup_version_id
            and saved.status in ('SUCCEEDED','MANUAL_REVIEW')
            and saved.day_result is not null and saved.completed_at is not null
            and private.mockup_artwork_is_active_for_photo(v_org,p_project_id,saved.sign_id,saved.photo_version_id,saved.artwork_version_id)
          order by saved.id desc limit 1
        ) available on true
        where private.mockup_generation_source_is_current(
          v_org, p_project_id, (sign.value->>'id')::bigint,
          (photo.value->>'id')::bigint, latest.cleanup_version_id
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

create or replace function private.current_mockup_activity_by_project(p_organization_id bigint)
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

  -- This is display activity, never the accepted/current pointer used for QA,
  -- pricing, signature validity or published immutable proposal versions.
  return query
  select job.project_id, max(job.completed_at)
  from signage.mockup_generation_jobs job
  where job.organization_id=p_organization_id
    and job.status in ('SUCCEEDED','MANUAL_REVIEW')
    and job.day_result is not null and job.completed_at is not null
    and private.mockup_generation_source_is_current(
      p_organization_id,job.project_id,job.sign_id,job.photo_version_id,job.cleanup_version_id)
    and private.mockup_artwork_is_active_for_photo(
      p_organization_id,job.project_id,job.sign_id,job.photo_version_id,job.artwork_version_id)
  group by job.project_id;
end;
$$;
