-- Forward-rolling fact source: keep app.organizations.name in sync with the
-- organization name edited in the Settings -> Organization panel.
--
-- Background: workspace settings are stored as a versioned JSON document in
-- app.workspace_settings.values_json. The Organization panel's company name was
-- only written there, while every other surface (api.active_memberships.organization_name,
-- opportunity/discovery read models, billing attribution, exports) reads
-- app.organizations.name. As a result a rename appeared to succeed but the
-- authoritative organization name never changed.
--
-- Fix: extend api.save_workspace_settings so that, after the settings version
-- is persisted, a non-blank organization.companyName is written back to the
-- organization row. The write is authorization-verified (owner/admin only,
-- mirroring the existing organizations_update RLS policy) and is a no-op when
-- the name is unchanged, so ordinary preference-only saves by other roles are
-- unaffected. A blank company name never clears the organization name.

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
  v_company_name text;
  v_current_org_name text;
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

  -- Sync the authoritative organization name. Only owner/admin may rename,
  -- matching the organizations_update RLS policy. A blank name is ignored so a
  -- partial settings document can never clear the organization name.
  v_company_name := nullif(btrim(p_values #>> '{organization,companyName}'), '');
  if v_company_name is not null then
    select org.name into v_current_org_name
    from app.organizations as org where org.id = v_organization_id;
    if v_current_org_name is distinct from v_company_name then
      if not private.has_organization_role(v_organization_id, array['owner', 'admin']) then
        raise exception using errcode = '42501', message = 'ORGANIZATION_RENAME_FORBIDDEN';
      end if;
      update app.organizations as org
         set name = v_company_name,
             version = org.version + 1,
             updated_at = now()
       where org.id = v_organization_id;
    end if;
  end if;

  return jsonb_build_object('values', p_values, 'version', v_version);
end;
$$;

revoke all on function api.save_workspace_settings(jsonb, bigint, text, uuid) from public, anon, service_role;
grant execute on function api.save_workspace_settings(jsonb, bigint, text, uuid) to authenticated;
