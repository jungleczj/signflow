-- source: supabase/schemas/194_cleanup_photo_background_ownership.sql
-- Keep explicit Original state and photo ownership in the same durable projection.
-- This forward-only replacement includes 191 for installations still on the older projection.

create or replace function private.project_mockup_workspace_with_photo_scoped_artwork(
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
  v_organization_id bigint;
begin
  if auth.uid() is null or auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  v_workspace := private.project_mockup_workspace_with_generated_mockups(
    p_actor_user_id,
    p_project_id
  );
  v_organization_id := (v_workspace->>'organizationId')::bigint;

  select coalesce(jsonb_agg(
    sign.value || jsonb_build_object(
      'cleanupSessionStatus',(
        select session.status from signage.cleanup_sessions as session
        where session.organization_id = v_organization_id
          and session.project_id = p_project_id
          and session.sign_id = (sign.value->>'id')::bigint
          and session.baseline_photo_version_id = (sign.value->'photos'->0->>'id')::bigint),
      'photos', coalesce((
        select jsonb_agg(
          photo.value || jsonb_build_object(
            'cleanupSessionStatus',(
              select session.status from signage.cleanup_sessions as session
              where session.organization_id = v_organization_id
                and session.project_id = p_project_id
                and session.sign_id = (sign.value->>'id')::bigint
                and session.baseline_photo_version_id = (photo.value->>'id')::bigint))
          order by photo.ordinality
        )
        from jsonb_array_elements(coalesce(sign.value->'photos', '[]'::jsonb))
          with ordinality as photo(value, ordinality)
      ), '[]'::jsonb),
      'cleanups', coalesce((
        select jsonb_agg(
          cleanup.value || jsonb_build_object('photo_version_id', version.photo_version_id::text)
          order by cleanup.ordinality
        )
        from jsonb_array_elements(coalesce(sign.value->'cleanups', '[]'::jsonb))
          with ordinality as cleanup(value, ordinality)
        join signage.cleanup_versions as version
          on version.id = (cleanup.value->>'id')::bigint
          and version.organization_id = v_organization_id
          and version.project_id = p_project_id
          and version.sign_id = (sign.value->>'id')::bigint
      ), '[]'::jsonb),
      'artworks', coalesce((
        select jsonb_agg(
          artwork.value || jsonb_build_object(
            'photo_version_id', assignment.photo_version_id::text
          ) order by artwork.ordinality, assignment.photo_version_id
        )
        from jsonb_array_elements(coalesce(sign.value->'artworks', '[]'::jsonb))
          with ordinality as artwork(value, ordinality)
        left join signage.photo_artwork_assignments as assignment
          on assignment.organization_id = v_organization_id
          and assignment.project_id = p_project_id
          and assignment.sign_id = (sign.value->>'id')::bigint
          and assignment.artwork_version_id = (artwork.value->>'id')::bigint
        where assignment.superseded_at is null
      ), '[]'::jsonb)
    ) order by sign.ordinality
  ), '[]'::jsonb)
  into v_signs
  from jsonb_array_elements(coalesce(v_workspace->'signs', '[]'::jsonb))
    with ordinality as sign(value, ordinality);

  return jsonb_set(v_workspace, '{signs}', v_signs);
end;
$$;
