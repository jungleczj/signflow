-- source: supabase/schemas/36_project_map_assets.sql
alter table app.project_maps
add constraint project_maps_asset_hash_format_check check (
  (map_type = 'SATELLITE' and asset_hash is null)
  or (
    map_type in ('FLOOR_PLAN', 'INTERIOR')
    and asset_hash ~ '^[0-9a-f]{64}$'
  )
);

create policy project_map_assets_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'project-maps'
  and pg_catalog.array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
  and (storage.foldername(name))[2] = 'project-maps'
  and storage.filename(name) ~ '^[0-9a-f]{64}$'
  and private.has_active_membership(
    case
      when (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
        then ((storage.foldername(name))[1])::bigint
      else null
    end
  )
);

create policy project_map_assets_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'project-maps'
  and pg_catalog.array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
  and (storage.foldername(name))[2] = 'project-maps'
  and storage.filename(name) ~ '^[0-9a-f]{64}$'
  and private.has_active_membership(
    case
      when (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
        then ((storage.foldername(name))[1])::bigint
      else null
    end
  )
);

create function private.enforce_project_map_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.map_type = 'SATELLITE' then
    if new.asset_hash is not null then
      raise exception using
        errcode = '23514',
        message = 'PROJECT_MAP_ASSET_INVALID';
    end if;
    return new;
  end if;

  if new.asset_hash is null or new.asset_hash !~ '^[0-9a-f]{64}$' then
    raise exception using
      errcode = '23514',
      message = 'PROJECT_MAP_ASSET_INVALID';
  end if;

  perform 1
  from storage.objects as object
  where object.bucket_id = 'project-maps'
    and object.name = (
      new.organization_id::text || '/project-maps/' || new.asset_hash
    );
  if not found then
    raise exception using
      errcode = '23503',
      message = 'PROJECT_MAP_ASSET_NOT_FOUND';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_project_map_asset() from public, anon, authenticated;
grant execute on function private.enforce_project_map_asset() to service_role;

create trigger project_maps_asset_exists
before insert or update of organization_id, map_type, asset_hash
on app.project_maps
for each row execute function private.enforce_project_map_asset();
