-- SignFlow: apply the reviewed placement repair and verify it in one execution.
-- Product Owner / Tech Lead executes this entire file in the approved production project.
-- Do not highlight only the final SELECT: use Run All / execute the whole file.
-- Generated from migration 20261002161321_project_sign_placement_runtime_reapply.sql.
-- No Sign or pin data is changed by this bundle; future drags update their existing row.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- source: supabase/schemas/50_project_sign_placement_runtime_fix.sql
-- Forward-only correction for the placement upsert introduced in schema 49.
-- The RETURNS TABLE output variables include sign_id and map_id, so a column-list
-- conflict target is ambiguous inside PL/pgSQL. Naming the table constraint keeps
-- the tenant-scoped uniqueness rule explicit and avoids PostgreSQL 42702 at runtime.
create or replace function private.authenticated_upsert_project_sign_placement(
  p_project_id bigint,
  p_sign_id bigint,
  p_map_id bigint,
  p_expected_version bigint,
  p_x numeric,
  p_y numeric,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  sign_id bigint,
  map_id bigint,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_current_version bigint;
  v_resulting_version bigint;
  v_before_placement jsonb;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  if p_project_id is null or p_project_id < 1
     or p_sign_id is null or p_sign_id < 1
     or p_map_id is null or p_map_id < 1
     or p_expected_version is null or p_expected_version < 1
     or p_x is null or p_x < 0 or p_x > 1
     or p_y is null or p_y < 0 or p_y > 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_SIGN_PLACEMENT_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':UPSERT_PROJECT_SIGN_PLACEMENT:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'UPSERT_PROJECT_SIGN_PLACEMENT'
    and stored.idempotency_key = p_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.actor_user_id <> v_actor_user_id
       or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select
      v_stored.result_project_id,
      (v_stored.result_payload ->> 'signId')::bigint,
      (v_stored.result_payload ->> 'mapId')::bigint,
      (v_stored.result_payload ->> 'version')::bigint,
      true;
    return;
  end if;

  select project.version into v_current_version
  from app.projects as project
  where project.organization_id = v_organization_id
    and project.id = p_project_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  perform 1
  from signage.signs as sign
  where sign.organization_id = v_organization_id
    and sign.project_id = p_project_id
    and sign.id = p_sign_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_SIGN_NOT_FOUND';
  end if;

  perform 1
  from app.project_maps as map
  where map.organization_id = v_organization_id
    and map.project_id = p_project_id
    and map.id = p_map_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_MAP_NOT_FOUND';
  end if;

  select jsonb_build_object(
    'mapId', pin.map_id::text,
    'x', pin.x,
    'y', pin.y
  ) into v_before_placement
  from signage.sign_map_pins as pin
  where pin.organization_id = v_organization_id
    and pin.project_id = p_project_id
    and pin.sign_id = p_sign_id
    and pin.map_id = p_map_id;

  insert into signage.sign_map_pins (
    organization_id,
    project_id,
    sign_id,
    map_id,
    x,
    y
  ) values (
    v_organization_id,
    p_project_id,
    p_sign_id,
    p_map_id,
    p_x,
    p_y
  )
  on conflict on constraint sign_map_pins_sign_map_unique
  do update set
    x = excluded.x,
    y = excluded.y,
    updated_at = now();

  v_resulting_version := v_current_version + 1;
  update app.projects as project
  set version = v_resulting_version,
      updated_at = now()
  where project.organization_id = v_organization_id
    and project.id = p_project_id;

  insert into private.project_audit_events (
    organization_id,
    project_id,
    actor_user_id,
    action,
    before_state,
    after_state,
    trace_id
  ) values (
    v_organization_id,
    p_project_id,
    v_actor_user_id,
    'SIGN_PLACEMENT_UPDATED',
    jsonb_build_object(
      'version', v_current_version,
      'signId', p_sign_id::text,
      'placement', v_before_placement
    ),
    jsonb_build_object(
      'version', v_resulting_version,
      'signId', p_sign_id::text,
      'placement', jsonb_build_object(
        'mapId', p_map_id::text,
        'x', p_x,
        'y', p_y
      )
    ),
    p_trace_id
  );

  insert into private.idempotency_keys (
    organization_id,
    command_scope,
    idempotency_key,
    command_hash,
    actor_user_id,
    result_project_id,
    result_payload,
    trace_id
  ) values (
    v_organization_id,
    'UPSERT_PROJECT_SIGN_PLACEMENT',
    p_idempotency_key,
    p_command_hash,
    v_actor_user_id,
    p_project_id,
    jsonb_build_object(
      'signId', p_sign_id::text,
      'mapId', p_map_id::text,
      'version', v_resulting_version
    ),
    p_trace_id
  );

  return query select
    p_project_id,
    p_sign_id,
    p_map_id,
    v_resulting_version,
    false;
end;
$$;

revoke all on function private.authenticated_upsert_project_sign_placement(
  bigint, bigint, bigint, bigint, numeric, numeric, text, text, text
) from public, anon, service_role;
grant execute on function private.authenticated_upsert_project_sign_placement(
  bigint, bigint, bigint, bigint, numeric, numeric, text, text, text
) to authenticated;

-- Fail the transaction unless the exact runtime function was replaced.
do $verify_placement_repair$
declare
  v_body text;
begin
  select lower(p.prosrc) into v_body
  from pg_catalog.pg_proc as p
  where p.oid = to_regprocedure(
    'private.authenticated_upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)'
  );
  if v_body is null
     or position('on conflict on constraint sign_map_pins_sign_map_unique' in v_body) = 0
     or position('on conflict (organization_id, sign_id, map_id)' in v_body) > 0 then
    raise exception using
      errcode = 'P0001',
      message = 'SIGN_PLACEMENT_REPAIR_NOT_APPLIED';
  end if;
end;
$verify_placement_repair$;
commit;

-- A successful whole-file run must return SIGN_PLACEMENT_REPAIR_APPLIED.
-- This SELECT independently reads the stored body after COMMIT.
select
  case
    when position('on conflict on constraint sign_map_pins_sign_map_unique' in lower(p.prosrc)) > 0
     and position('on conflict (organization_id, sign_id, map_id)' in lower(p.prosrc)) = 0
    then 'SIGN_PLACEMENT_REPAIR_APPLIED'
    else 'SIGN_PLACEMENT_REPAIR_NOT_APPLIED'
  end as repair_status,
  position('on conflict (organization_id, sign_id, map_id)' in lower(p.prosrc)) > 0
    as legacy_ambiguous_conflict_present,
  position('on conflict on constraint sign_map_pins_sign_map_unique' in lower(p.prosrc)) > 0
    as placement_runtime_fix_present
from pg_catalog.pg_proc as p
where p.oid = to_regprocedure(
  'private.authenticated_upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)'
);

