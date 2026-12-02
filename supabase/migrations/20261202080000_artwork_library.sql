-- Independent artwork library: reusable logos/assets not tied to a specific
-- sign. Files live in the shared "project-assets" bucket; metadata is stored
-- here. The content hash is the storage object name and the download key.
create table app.artwork_library_items (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  tags text[] not null default '{}',
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  mime_type text not null check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml',
                  'application/pdf', 'application/postscript',
                  'application/illustrator')
  ),
  width_pixels integer,
  height_pixels integer,
  size_presets jsonb not null default '[]'::jsonb check (jsonb_typeof(size_presets) = 'array'),
  project_id bigint,
  background_removed boolean not null default false,
  created_by_user_id uuid not null,
  created_at timestamptz not null default now(),
  constraint artwork_library_org_id_unique unique (organization_id, id),
  constraint artwork_library_dimensions_check check (
    (width_pixels is null and height_pixels is null)
    or (width_pixels > 0 and height_pixels > 0)
  )
);

create index artwork_library_org_created_idx
on app.artwork_library_items (organization_id, created_at desc);

alter table app.artwork_library_items enable row level security;
alter table app.artwork_library_items force row level security;
revoke all on app.artwork_library_items from public, anon, authenticated, service_role;
revoke all on app.artwork_library_items_id_seq from public, anon, authenticated, service_role;

create or replace function private.artwork_library_organization_id()
returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v_organization_id bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select member.organization_id into v_organization_id
  from app.organization_members as member
  where member.user_id = auth.uid() and member.status = 'active'
  order by member.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  return v_organization_id;
end;
$$;

create or replace function api.read_artwork_library()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_organization_id bigint; v_items jsonb;
begin
  v_organization_id := private.artwork_library_organization_id();
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', item.id::text,
    'name', item.name,
    'tags', to_jsonb(item.tags),
    'contentHash', item.content_hash,
    'mimeType', item.mime_type,
    'width', item.width_pixels,
    'height', item.height_pixels,
    'sizePresets', item.size_presets,
    'projectId', case when item.project_id is null then null else item.project_id::text end,
    'backgroundRemoved', item.background_removed,
    'createdAt', item.created_at
  ) order by item.created_at desc), '[]'::jsonb) into v_items
  from app.artwork_library_items as item
  where item.organization_id = v_organization_id;
  return jsonb_build_object('items', v_items);
end;
$$;

create or replace function api.add_artwork_library_item(
  p_name text, p_tags text[], p_content_hash text, p_mime_type text,
  p_width integer, p_height integer, p_size_presets jsonb,
  p_project_id bigint, p_background_removed boolean,
  p_actor_user_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_id bigint;
begin
  v_organization_id := private.artwork_library_organization_id();
  if p_actor_user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'ARTWORK_ACTOR_MISMATCH';
  end if;
  if p_name is null or btrim(p_name) = '' or p_content_hash is null
    or p_content_hash !~ '^[0-9a-f]{64}$' or p_mime_type is null
    or jsonb_typeof(p_size_presets) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'ARTWORK_ITEM_INVALID';
  end if;
  if p_project_id is not null and not exists (
    select 1 from app.projects as p
    where p.id = p_project_id and p.organization_id = v_organization_id
  ) then
    raise exception using errcode = '22023', message = 'ARTWORK_PROJECT_INVALID';
  end if;

  insert into app.artwork_library_items (
    organization_id, name, tags, content_hash, mime_type,
    width_pixels, height_pixels, size_presets, project_id,
    background_removed, created_by_user_id
  ) values (
    v_organization_id, btrim(p_name), coalesce(p_tags, '{}'),
    p_content_hash, p_mime_type, p_width, p_height, p_size_presets,
    p_project_id, coalesce(p_background_removed, false), p_actor_user_id
  ) returning id into v_id;

  return jsonb_build_object(
    'id', v_id::text,
    'name', btrim(p_name),
    'contentHash', p_content_hash,
    'mimeType', p_mime_type
  );
end;
$$;

create or replace function api.update_artwork_library_item(
  p_id bigint, p_name text, p_tags text[], p_size_presets jsonb, p_project_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_organization_id bigint;
begin
  v_organization_id := private.artwork_library_organization_id();
  if p_name is null or btrim(p_name) = '' or jsonb_typeof(p_size_presets) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'ARTWORK_ITEM_INVALID';
  end if;
  if p_project_id is not null and not exists (
    select 1 from app.projects as p
    where p.id = p_project_id and p.organization_id = v_organization_id
  ) then
    raise exception using errcode = '22023', message = 'ARTWORK_PROJECT_INVALID';
  end if;
  update app.artwork_library_items as item set
    name = btrim(p_name),
    tags = coalesce(p_tags, '{}'),
    size_presets = p_size_presets,
    project_id = p_project_id
  where item.id = p_id and item.organization_id = v_organization_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'ARTWORK_ITEM_NOT_FOUND';
  end if;
  return jsonb_build_object('id', p_id::text, 'name', btrim(p_name));
end;
$$;

create or replace function api.delete_artwork_library_item(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_organization_id bigint; v_hash text;
begin
  v_organization_id := private.artwork_library_organization_id();
  select item.content_hash into v_hash from app.artwork_library_items as item
  where item.id = p_id and item.organization_id = v_organization_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'ARTWORK_ITEM_NOT_FOUND';
  end if;
  delete from app.artwork_library_items as item
  where item.id = p_id and item.organization_id = v_organization_id;
  return jsonb_build_object('id', p_id::text, 'contentHash', v_hash);
end;
$$;

revoke all on function private.artwork_library_organization_id() from public, anon, service_role;
revoke all on function api.read_artwork_library() from public, anon, service_role;
revoke all on function api.add_artwork_library_item(text, text[], text, text, integer, integer, jsonb, bigint, boolean, uuid) from public, anon, service_role;
revoke all on function api.update_artwork_library_item(bigint, text, text[], jsonb, bigint) from public, anon, service_role;
revoke all on function api.delete_artwork_library_item(bigint) from public, anon, service_role;
grant execute on function private.artwork_library_organization_id() to authenticated;
grant execute on function api.read_artwork_library() to authenticated;
grant execute on function api.add_artwork_library_item(text, text[], text, text, integer, integer, jsonb, bigint, boolean, uuid) to authenticated;
grant execute on function api.update_artwork_library_item(bigint, text, text[], jsonb, bigint) to authenticated;
grant execute on function api.delete_artwork_library_item(bigint) to authenticated;
