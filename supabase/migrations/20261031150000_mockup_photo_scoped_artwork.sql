-- source: supabase/schemas/39a_mockup_photo_artwork_assignments.sql
-- A new artwork upload is explicitly attached to the photo selected in the
-- mockup editor. Existing artwork versions remain available as legacy,
-- sign-wide assets until a photo assignment is created for them.
create table signage.photo_artwork_assignments (
  organization_id bigint not null,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  artwork_version_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint photo_artwork_assignments_pk primary key (
    organization_id, project_id, sign_id, photo_version_id, artwork_version_id
  ),
  constraint photo_artwork_assignments_idempotency_unique
    unique (organization_id, idempotency_key),
  constraint photo_artwork_assignments_photo_fk foreign key (
    organization_id, project_id, sign_id, photo_version_id
  ) references signage.photo_versions (organization_id, project_id, sign_id, id)
    on delete restrict,
  constraint photo_artwork_assignments_artwork_fk foreign key (
    organization_id, project_id, sign_id, artwork_version_id
  ) references signage.artwork_versions (organization_id, project_id, sign_id, id)
    on delete restrict,
  constraint photo_artwork_assignments_actor_fk foreign key (
    organization_id, actor_user_id
  ) references app.organization_members (organization_id, user_id)
    on delete restrict,
  constraint photo_artwork_assignments_key_check check (
    char_length(idempotency_key) between 1 and 200
  ),
  constraint photo_artwork_assignments_hash_check check (
    command_hash ~ '^[0-9a-f]{64}$'
  )
);

alter table signage.photo_artwork_assignments enable row level security;
alter table signage.photo_artwork_assignments force row level security;
create policy photo_artwork_assignments_select
  on signage.photo_artwork_assignments for select to authenticated
  using ((select private.has_active_membership(organization_id)));
revoke all on signage.photo_artwork_assignments
  from public, anon, authenticated, service_role;

create function api.upload_artwork_to_photo(
  p_project_id bigint,
  p_sign_id bigint,
  p_photo_version_id bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (artifact_id bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_organization_id bigint;
  v_artwork_id bigint;
  v_command_replayed boolean;
  v_link signage.photo_artwork_assignments%rowtype;
  v_rows integer;
begin
  if v_actor is null then
    raise exception using errcode = '28000', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_project_id is null or p_sign_id is null or p_photo_version_id is null
    or jsonb_typeof(p_payload) <> 'object'
    or p_command_hash !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key, '')) not between 1 and 200
    or btrim(coalesce(p_trace_id, '')) = ''
  then
    raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID';
  end if;

  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  perform 1 from signage.photo_versions as photo
  where photo.organization_id = v_organization_id
    and photo.project_id = p_project_id
    and photo.sign_id = p_sign_id
    and photo.id = p_photo_version_id;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_VERSION_NOT_FOUND';
  end if;

  select result.artifact_id, result.replayed
  into v_artwork_id, v_command_replayed
  from private.authenticated_apply_mockup_command(
    p_project_id, p_sign_id, 'UPLOAD_ARTWORK', p_payload,
    p_idempotency_key, p_command_hash, p_trace_id
  ) as result;

  insert into signage.photo_artwork_assignments (
    organization_id, project_id, sign_id, photo_version_id,
    artwork_version_id, actor_user_id, idempotency_key, command_hash
  ) values (
    v_organization_id, p_project_id, p_sign_id, p_photo_version_id,
    v_artwork_id, v_actor, p_idempotency_key, p_command_hash
  ) on conflict do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    select * into v_link from signage.photo_artwork_assignments as link
    where link.organization_id = v_organization_id
      and link.idempotency_key = p_idempotency_key;
    if found then
      if v_link.project_id <> p_project_id or v_link.sign_id <> p_sign_id
        or v_link.photo_version_id <> p_photo_version_id
        or v_link.artwork_version_id <> v_artwork_id
        or v_link.command_hash <> p_command_hash
      then
        raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
      end if;
      return query select v_artwork_id, true;
      return;
    end if;
    perform 1 from signage.photo_artwork_assignments as link
    where link.organization_id = v_organization_id
      and link.project_id = p_project_id and link.sign_id = p_sign_id
      and link.photo_version_id = p_photo_version_id
      and link.artwork_version_id = v_artwork_id;
    if not found then
      raise exception using errcode = '23505', message = 'ARTWORK_PHOTO_LINK_CONFLICT';
    end if;
    return query select v_artwork_id, true;
    return;
  end if;

  return query select v_artwork_id, v_command_replayed;
end;
$$;

revoke all on function api.upload_artwork_to_photo(
  bigint, bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
grant execute on function api.upload_artwork_to_photo(
  bigint, bigint, bigint, jsonb, text, text, text
) to authenticated;

-- source: supabase/schemas/41_mockup_workspace_cleanup_projection.sql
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

-- source: supabase/schemas/83_mockup_photo_scoped_artwork.sql
-- Newly photo-scoped assets cannot be used to start a mockup for another photo.
create function private.enforce_mockup_artwork_photo_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.artwork_version_id = new.artwork_version_id
  ) and not exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.photo_version_id = new.photo_version_id
      and assignment.artwork_version_id = new.artwork_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_ARTWORK_PHOTO_MISMATCH';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_mockup_artwork_photo_scope()
  from public, anon, authenticated, service_role;

create trigger mockup_generation_artwork_photo_scope
  before insert on signage.mockup_generation_jobs
  for each row execute function private.enforce_mockup_artwork_photo_scope();
create trigger sign_concept_artwork_photo_scope
  before insert on signage.sign_concept_versions
  for each row execute function private.enforce_mockup_artwork_photo_scope();
