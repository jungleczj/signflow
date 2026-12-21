-- Organization pricing configuration is versioned; saved values are never edited in place.
create table app.pricing_book_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  version bigint not null check (version > 0),
  values_json jsonb not null check (jsonb_typeof(values_json) = 'object'),
  actor_user_id uuid not null,
  idempotency_key text not null unique check (btrim(idempotency_key) <> ''),
  created_at timestamptz not null default now(),
  unique (organization_id, version)
);

create index pricing_book_versions_latest_idx
on app.pricing_book_versions (organization_id, version desc);

alter table app.pricing_book_versions enable row level security;
revoke all on app.pricing_book_versions from public, anon, authenticated, service_role;
revoke all on app.pricing_book_versions_id_seq from public, anon, authenticated, service_role;

create function private.pricing_book_organization_id()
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

create function api.read_pricing_book()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_book app.pricing_book_versions%rowtype;
begin
  select book.* into v_book from app.pricing_book_versions as book
  where book.organization_id = private.pricing_book_organization_id()
  order by book.version desc limit 1;
  if not found then return jsonb_build_object('values', null, 'version', 0); end if;
  return jsonb_build_object('values', v_book.values_json, 'version', v_book.version);
end;
$$;

create function api.save_pricing_book(
  p_values jsonb, p_expected_version bigint,
  p_idempotency_key text, p_actor_user_id uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_organization_id bigint;
  v_current_version bigint;
  v_existing app.pricing_book_versions%rowtype;
  v_version bigint;
begin
  v_organization_id := private.pricing_book_organization_id();
  if p_actor_user_id is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'PRICING_ACTOR_MISMATCH';
  end if;
  if p_expected_version is null or p_expected_version < 0
    or p_idempotency_key is null or btrim(p_idempotency_key) = ''
    or jsonb_typeof(p_values) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_values)) <> 19
    or exists (
      select 1 from jsonb_each(p_values) as item(key, value)
      where item.key not in (
        'baseRate','electrical','raceway','aluminumBase','aluminumPerInch',
        'acrylicBase','acrylicPerInch','ledPerModule','modulesPerLetter',
        'productionHours','installationBaseHours','installationPerLetterHours',
        'materialMarkup','travelPerMile','minimumCharge','rushMultiplier',
        'productionHourlyRate','installationHourlyRate','designHourlyRate'
      )
      or jsonb_typeof(item.value) <> 'string'
      or item.value #>> '{}' !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$'
      or (item.key = 'modulesPerLetter' and item.value #>> '{}' !~ '^[0-9]{1,7}$')
      or (item.key in ('materialMarkup', 'rushMultiplier')
        and item.value #>> '{}' !~ '^[1-9][0-9]{0,6}(\.[0-9]{1,2})?$')
    ) then
    raise exception using errcode = '22023', message = 'PRICING_VALUES_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(v_organization_id);
  select book.* into v_existing from app.pricing_book_versions as book
  where book.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.organization_id is distinct from v_organization_id
      or v_existing.version is distinct from p_expected_version + 1
      or v_existing.values_json is distinct from p_values
      or v_existing.actor_user_id is distinct from p_actor_user_id then
      raise exception using errcode = '23505', message = 'PRICING_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object('values', v_existing.values_json, 'version', v_existing.version);
  end if;
  select coalesce(max(book.version), 0) into v_current_version
  from app.pricing_book_versions as book where book.organization_id = v_organization_id;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'PRICING_VERSION_CONFLICT';
  end if;
  v_version := v_current_version + 1;
  insert into app.pricing_book_versions (
    organization_id, version, values_json, actor_user_id, idempotency_key
  ) values (v_organization_id, v_version, p_values, p_actor_user_id, p_idempotency_key);
  return jsonb_build_object('values', p_values, 'version', v_version);
end;
$$;

revoke all on function private.pricing_book_organization_id() from public, anon, service_role;
revoke all on function api.read_pricing_book() from public, anon, service_role;
revoke all on function api.save_pricing_book(jsonb, bigint, text, uuid) from public, anon, service_role;
grant execute on function private.pricing_book_organization_id() to authenticated;
grant execute on function api.read_pricing_book() to authenticated;
grant execute on function api.save_pricing_book(jsonb, bigint, text, uuid) to authenticated;
