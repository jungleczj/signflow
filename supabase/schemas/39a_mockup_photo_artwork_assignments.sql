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
