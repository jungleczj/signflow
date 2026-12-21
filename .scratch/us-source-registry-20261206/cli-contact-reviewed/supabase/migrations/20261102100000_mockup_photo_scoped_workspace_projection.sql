-- source: supabase/schemas/88_mockup_photo_scoped_workspace_projection.sql
-- Recompose the workspace read after the photo-scoped artwork migration.
-- The 2026-10-31 migration must not replace the current Survey projection with
-- the older all-photo-versions query. Preserve the latest Survey and generated
-- mockup projections, then attach each newly uploaded artwork to its photo.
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
      ), '[]'::jsonb)
    ) order by sign.ordinality
  ), '[]'::jsonb)
  into v_signs
  from jsonb_array_elements(coalesce(v_workspace->'signs', '[]'::jsonb))
    with ordinality as sign(value, ordinality);

  return jsonb_set(v_workspace, '{signs}', v_signs);
end;
$$;

revoke all on function private.project_mockup_workspace_with_photo_scoped_artwork(uuid, bigint)
  from public, anon, service_role;
grant execute on function private.project_mockup_workspace_with_photo_scoped_artwork(uuid, bigint)
  to authenticated;

create or replace function api.project_mockup_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
) returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.project_mockup_workspace_with_photo_scoped_artwork(
    p_actor_user_id,
    p_project_id
  )
$$;

revoke all on function api.project_mockup_workspace(uuid, bigint)
  from public, anon, service_role;
grant execute on function api.project_mockup_workspace(uuid, bigint)
  to authenticated;
