create or replace function api.project_mockup_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_result jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  select jsonb_build_object(
    'projectId', p_project_id::text,
    'organizationId', v_organization_id::text,
    'signs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sign.id::text,
        'name', sign.name,
        'photos', coalesce((select jsonb_agg(jsonb_build_object(
          'id', photo.id::text, 'content_hash', photo.content_hash,
          'mime_type', photo.mime_type, 'width_pixels', photo.width_pixels,
          'height_pixels', photo.height_pixels, 'captured_at', photo.captured_at,
          'created_at', photo.created_at
        ) order by photo.created_at desc)
          from signage.photo_versions as photo where photo.organization_id = v_organization_id
            and photo.project_id = p_project_id and photo.sign_id = sign.id), '[]'::jsonb),
        'measurements', coalesce((select jsonb_agg(jsonb_build_object(
          'id', measurement.id::text, 'photo_version_id', measurement.photo_version_id::text,
          'accuracy', measurement.accuracy, 'pixels_per_inch', measurement.pixels_per_inch,
          'real_length_inches', measurement.real_length_inches,
          'verification_error_percent', measurement.verification_error_percent,
          'created_at', measurement.created_at
        ) order by measurement.created_at desc)
          from signage.measurement_versions as measurement where measurement.organization_id = v_organization_id
            and measurement.project_id = p_project_id and measurement.sign_id = sign.id), '[]'::jsonb),
        'artworks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', artwork.id::text, 'content_hash', artwork.content_hash,
          'mime_type', artwork.mime_type, 'width_pixels', artwork.width_pixels,
          'height_pixels', artwork.height_pixels,
          'photo_version_id', assignment.photo_version_id::text,
          'created_at', artwork.created_at
        ) order by artwork.created_at desc)
          from signage.artwork_versions as artwork
          left join signage.photo_artwork_assignments as assignment
            on assignment.organization_id = artwork.organization_id
            and assignment.project_id = artwork.project_id
            and assignment.sign_id = artwork.sign_id
            and assignment.artwork_version_id = artwork.id
          where artwork.organization_id = v_organization_id
            and artwork.project_id = p_project_id and artwork.sign_id = sign.id), '[]'::jsonb),
        'cleanups', coalesce((select jsonb_agg(jsonb_build_object(
          'id', cleanup.id::text, 'status', cleanup.status,
          'clean_plate_hash', cleanup.clean_plate_hash, 'created_at', cleanup.created_at
        ) order by cleanup.created_at desc)
          from signage.cleanup_versions as cleanup where cleanup.organization_id = v_organization_id
            and cleanup.project_id = p_project_id and cleanup.sign_id = sign.id), '[]'::jsonb),
        'concepts', coalesce((select jsonb_agg(
          jsonb_build_object(
            'id', concept.id::text, 'photo_version_id', concept.photo_version_id::text,
            'artwork_version_id', concept.artwork_version_id::text,
            'measurement_version_id', concept.measurement_version_id::text,
            'cleanup_version_id', concept.cleanup_version_id::text,
            'artwork_hash', concept.artwork_hash, 'accuracy', concept.accuracy,
            'visual_adjustments', concept.visual_adjustments, 'created_at', concept.created_at,
            'signSpec', jsonb_build_object(
              'sign_type', spec.sign_type, 'raceway', spec.raceway, 'face_color', spec.face_color
            ),
            'placement', jsonb_build_object(
              'anchor_x', placement.anchor_x, 'anchor_y', placement.anchor_y,
              'width_ratio', placement.width_ratio, 'width_inches', placement.width_inches,
              'rotation_degrees', placement.rotation_degrees
            ),
            'renderJobs', coalesce((select jsonb_agg(
              jsonb_build_object(
                'id', render.id::text, 'status', render.status,
                'assets', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', asset.id::text, 'asset_kind', asset.asset_kind,
                  'content_hash', asset.content_hash, 'mime_type', asset.mime_type,
                  'width_pixels', null, 'height_pixels', null, 'created_at', asset.created_at
                ) order by asset.id)
                  from signage.render_assets as asset
                  where asset.organization_id = v_organization_id and asset.render_job_id = render.id), '[]'::jsonb)
              ) order by render.created_at desc)
              from signage.render_jobs as render
              where render.organization_id = v_organization_id and render.concept_version_id = concept.id), '[]'::jsonb),
            'decision', (select jsonb_build_object(
              'decision', decision.decision,
              'note', decision.note,
              'created_at', decision.decided_at
            )
              from signage.concept_decisions as decision
              where decision.organization_id = v_organization_id and decision.concept_version_id = concept.id)
          ) order by concept.created_at desc)
          from signage.sign_concept_versions as concept
          join signage.sign_spec_versions as spec on spec.organization_id = concept.organization_id and spec.id = concept.sign_spec_version_id
          join signage.placement_versions as placement on placement.organization_id = concept.organization_id and placement.id = concept.placement_version_id
          where concept.organization_id = v_organization_id and concept.project_id = p_project_id
            and concept.sign_id = sign.id), '[]'::jsonb)
      ) order by sign.id)
      from signage.signs as sign
      where sign.organization_id = v_organization_id and sign.project_id = p_project_id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function api.project_mockup_workspace(uuid, bigint)
from public, anon, service_role;
grant execute on function api.project_mockup_workspace(uuid, bigint)
to authenticated;

