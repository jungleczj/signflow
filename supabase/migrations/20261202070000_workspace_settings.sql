-- Versioned workspace settings document. Stores organization contact details,
-- branding, preferences, site-survey defaults and section-diagram overrides as
-- a single JSON document, with optimistic-concurrency versioning and
-- idempotent saves (same pattern as app.pricing_book_versions).
create table app.workspace_settings (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  version bigint not null check (version > 0),
  values_json jsonb not null check (jsonb_typeof(values_json) = 'object'),
  actor_user_id uuid not null,
  idempotency_key text not null unique check (btrim(idempotency_key) <> ''),
  created_at timestamptz not null default now(),
  unique (organization_id, version)
);

create index workspace_settings_latest_idx
on app.workspace_settings (organization_id, version desc);

alter table app.workspace_settings enable row level security;
alter table app.workspace_settings force row level security;
revoke all on app.workspace_settings from public, anon, authenticated, service_role;
revoke all on app.workspace_settings_id_seq from public, anon, authenticated, service_role;

create or replace function api.read_workspace_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_settings app.workspace_settings%rowtype;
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

  select settings.* into v_settings from app.workspace_settings as settings
  where settings.organization_id = v_organization_id
  order by settings.version desc limit 1;

  if not found then
    return jsonb_build_object(
      'values', '{}'::jsonb,
      'version', 0,
      'organization', (
        select jsonb_build_object(
          'id', org.id,
          'name', org.name,
          'slug', org.slug,
          'currency', org.currency,
          'timezone', org.timezone
        ) from app.organizations as org where org.id = v_organization_id
      )
    );
  end if;

  return jsonb_build_object(
    'values', v_settings.values_json,
    'version', v_settings.version,
    'organization', (
      select jsonb_build_object(
        'id', org.id,
        'name', org.name,
        'slug', org.slug,
        'currency', org.currency,
        'timezone', org.timezone
      ) from app.organizations as org where org.id = v_organization_id
    )
  );
end;
$$;

create or replace function api.save_workspace_settings(
  p_values jsonb,
  p_expected_version bigint,
  p_idempotency_key text,
  p_actor_user_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_current_version bigint;
  v_existing app.workspace_settings%rowtype;
  v_version bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  if p_actor_user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'SETTINGS_ACTOR_MISMATCH';
  end if;
  select member.organization_id into v_organization_id
  from app.organization_members as member
  where member.user_id = auth.uid() and member.status = 'active'
  order by member.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_expected_version is null or p_expected_version < 0
    or p_idempotency_key is null or btrim(p_idempotency_key) = ''
    or jsonb_typeof(p_values) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'SETTINGS_VALUES_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(v_organization_id);

  select settings.* into v_existing from app.workspace_settings as settings
  where settings.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.organization_id is distinct from v_organization_id
      or v_existing.version is distinct from p_expected_version + 1
      or v_existing.values_json is distinct from p_values
      or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception using errcode = '23505', message = 'SETTINGS_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('values', v_existing.values_json, 'version', v_existing.version);
  end if;

  select coalesce(max(settings.version), 0) into v_current_version
  from app.workspace_settings as settings where settings.organization_id = v_organization_id;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'SETTINGS_VERSION_CONFLICT';
  end if;

  v_version := v_current_version + 1;
  insert into app.workspace_settings (
    organization_id, version, values_json, actor_user_id, idempotency_key
  ) values (v_organization_id, v_version, p_values, p_actor_user_id, p_idempotency_key);
  return jsonb_build_object('values', p_values, 'version', v_version);
end;
$$;

revoke all on function api.read_workspace_settings() from public, anon, service_role;
revoke all on function api.save_workspace_settings(jsonb, bigint, text, uuid) from public, anon, service_role;
grant execute on function api.read_workspace_settings() to authenticated;
grant execute on function api.save_workspace_settings(jsonb, bigint, text, uuid) to authenticated;

-- Team member projection for the Organization settings panel.
create or replace function api.read_workspace_members()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_organization_id bigint; v_members jsonb;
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

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id::text,
    'userId', m.user_id::text,
    'role', m.role,
    'status', m.status,
    'joinedAt', m.created_at,
    'email', coalesce(u.email, ''),
    'displayName', coalesce(p.display_name, split_part(coalesce(u.email, ''), '@', 1))
  ) order by m.created_at), '[]'::jsonb) into v_members
  from app.organization_members as m
  left join auth.users as u on u.id = m.user_id
  left join app.profiles as p on p.id = m.user_id
  where m.organization_id = v_organization_id;

  return jsonb_build_object('members', v_members);
end;
$$;

revoke all on function api.read_workspace_members() from public, anon, service_role;
grant execute on function api.read_workspace_members() to authenticated;
