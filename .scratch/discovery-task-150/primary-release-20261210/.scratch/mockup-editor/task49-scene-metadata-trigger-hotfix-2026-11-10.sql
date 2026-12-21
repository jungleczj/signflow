begin;
set local lock_timeout = '5s';
set local statement_timeout = '120s';
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_proc p on p.oid = t.tgfoid
    where n.nspname = 'signage' and c.relname = 'photo_versions'
      and t.tgname = 'photo_versions_immutable'
      and p.proname = 'reject_mockup_version_mutation'
  ) then raise exception 'Expected immutable-photo trigger not found; refusing hotfix'; end if;
  if not exists (
    select 1 from pg_catalog.pg_attribute a
    where a.attrelid = 'signage.photo_versions'::pg_catalog.regclass
      and a.attname = 'source_scene_claim_token' and not a.attisdropped
  ) then raise exception 'Scene metadata columns missing; refusing hotfix'; end if;
end;
$$;

create function private.photo_versions_allow_scene_metadata()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
    and coalesce(auth.jwt()->>'role','') = 'service_role'
    and old.source_scene is null
    and (pg_catalog.to_jsonb(new) - array[
      'source_scene', 'source_scene_confidence', 'source_scene_model_id',
      'source_scene_classified_at', 'source_scene_claim_token',
      'source_scene_reserved_at', 'source_scene_call_started_at',
      'source_scene_claim_model_id', 'source_scene_error_code'
    ]) = (pg_catalog.to_jsonb(old) - array[
      'source_scene', 'source_scene_confidence', 'source_scene_model_id',
      'source_scene_classified_at', 'source_scene_claim_token',
      'source_scene_reserved_at', 'source_scene_call_started_at',
      'source_scene_claim_model_id', 'source_scene_error_code'
    ])
  then
    return new;
  end if;
  raise exception using errcode = '55000', message = 'MOCKUP_VERSION_IMMUTABLE';
end;
$$;
revoke all on function private.photo_versions_allow_scene_metadata()
  from public,anon,authenticated,service_role;
drop trigger photo_versions_immutable on signage.photo_versions;
create trigger photo_versions_immutable before update or delete on signage.photo_versions
for each row execute function private.photo_versions_allow_scene_metadata();

commit;
