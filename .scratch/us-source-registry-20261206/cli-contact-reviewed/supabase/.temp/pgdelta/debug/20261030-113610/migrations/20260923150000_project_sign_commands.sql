-- source: supabase/schemas/42_project_sign_commands.sql
create function private.authenticated_add_project_sign(
  p_project_id bigint,
  p_expected_version bigint,
  p_name text,
  p_color text,
  p_pin_shape text,
  p_border boolean,
  p_pin_label text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  sign_id bigint,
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
  v_sign_id bigint;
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

  if p_project_id < 1
     or p_expected_version < 1
     or btrim(coalesce(p_name, '')) = ''
     or char_length(btrim(p_name)) > 160
     or coalesce(p_color, '') !~ '^#[0-9A-F]{6}$'
     or p_pin_shape not in ('MONUMENT', 'WALL', 'PYLON')
     or p_border is null
     or char_length(btrim(coalesce(p_pin_label, ''))) not between 1 and 3
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_SIGN_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':ADD_PROJECT_SIGN:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'ADD_PROJECT_SIGN'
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

  insert into signage.signs (
    organization_id,
    project_id,
    client_sign_id,
    name,
    color,
    pin_shape,
    border,
    pin_label
  ) values (
    v_organization_id,
    p_project_id,
    'manual:' || p_idempotency_key,
    btrim(p_name),
    p_color,
    p_pin_shape,
    p_border,
    btrim(p_pin_label)
  ) returning id into v_sign_id;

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
    'SIGN_ADDED',
    jsonb_build_object('version', v_current_version),
    jsonb_build_object(
      'version', v_resulting_version,
      'signId', v_sign_id::text,
      'name', btrim(p_name),
      'pinShape', p_pin_shape,
      'pinLabel', btrim(p_pin_label)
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
    'ADD_PROJECT_SIGN',
    p_idempotency_key,
    p_command_hash,
    v_actor_user_id,
    p_project_id,
    jsonb_build_object(
      'signId', v_sign_id::text,
      'version', v_resulting_version
    ),
    p_trace_id
  );

  return query select
    p_project_id,
    v_sign_id,
    v_resulting_version,
    false;
end;
$$;

create function api.add_project_sign(
  p_project_id bigint,
  p_expected_version bigint,
  p_name text,
  p_color text,
  p_pin_shape text,
  p_border boolean,
  p_pin_label text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  sign_id bigint,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_add_project_sign(
    p_project_id,
    p_expected_version,
    p_name,
    p_color,
    p_pin_shape,
    p_border,
    p_pin_label,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

revoke all on function private.authenticated_add_project_sign(
  bigint, bigint, text, text, text, boolean, text, text, text, text
) from public, anon, service_role;
grant execute on function private.authenticated_add_project_sign(
  bigint, bigint, text, text, text, boolean, text, text, text, text
) to authenticated;

revoke all on function api.add_project_sign(
  bigint, bigint, text, text, text, boolean, text, text, text, text
) from public, anon, service_role;
grant execute on function api.add_project_sign(
  bigint, bigint, text, text, text, boolean, text, text, text, text
) to authenticated;
