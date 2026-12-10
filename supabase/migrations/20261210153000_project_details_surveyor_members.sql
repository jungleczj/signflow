-- Forward migration: update_project_details accepts surveyorUserIds (member-based
-- assignments) in addition to the legacy surveyorRosterIds field.
create or replace function private.authenticated_update_project_details(
  p_project_id bigint,
  p_expected_version bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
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
  v_client_id bigint;
  v_location_id bigint;
  v_current_version bigint;
  v_resulting_version bigint;
  v_contact jsonb;
  v_contact_id bigint;
  v_roster_id bigint;
  v_contact_ids bigint[] := array[]::bigint[];
  v_roster_ids bigint[] := array[]::bigint[];
  v_surveyor_user_ids uuid[] := array[]::uuid[];
  v_surveyor_user_id uuid;
  v_has_user_ids boolean;
  v_before_state jsonb;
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
     or p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = ''
     or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'PROJECT_DETAILS_INVALID';
  end if;
  if p_payload - array[
       'clientName', 'site', 'contacts', 'surveyorRosterIds', 'surveyorUserIds', 'notes'
     ] <> '{}'::jsonb
     or jsonb_typeof(p_payload -> 'clientName') <> 'string'
     or btrim(coalesce(p_payload ->> 'clientName', '')) = ''
     or char_length(btrim(p_payload ->> 'clientName')) > 240
     or jsonb_typeof(p_payload -> 'site') <> 'object'
     or jsonb_typeof(p_payload -> 'contacts') <> 'array'
     or jsonb_typeof(p_payload -> 'notes') <> 'string'
     or (p_payload -> 'surveyorRosterIds' is null and p_payload -> 'surveyorUserIds' is null)
     or (p_payload -> 'surveyorRosterIds' is not null and jsonb_typeof(p_payload -> 'surveyorRosterIds') <> 'array')
     or (p_payload -> 'surveyorUserIds' is not null and jsonb_typeof(p_payload -> 'surveyorUserIds') <> 'array') then
    raise exception using errcode = '22023', message = 'PROJECT_DETAILS_INVALID';
  end if;
  if (p_payload -> 'site') - array[
       'addressLine1', 'city', 'region', 'postalCode', 'countryCode',
       'latitude', 'longitude'
     ] <> '{}'::jsonb
     or btrim(coalesce(p_payload -> 'site' ->> 'addressLine1', '')) = ''
     or btrim(coalesce(p_payload -> 'site' ->> 'city', '')) = ''
     or coalesce(p_payload -> 'site' ->> 'region', '') !~ '^[A-Z]{2}$'
     or coalesce(p_payload -> 'site' ->> 'postalCode', '') !~ '^\d{5}(-\d{4})?$'
     or p_payload -> 'site' ->> 'countryCode' <> 'US'
     or ((p_payload -> 'site' ->> 'latitude') is null) is distinct from
        ((p_payload -> 'site' ->> 'longitude') is null) then
    raise exception using errcode = '22023', message = 'PROJECT_SITE_INVALID';
  end if;
  if (p_payload -> 'site' ->> 'latitude') is not null and (
       (p_payload -> 'site' ->> 'latitude')::numeric not between -90 and 90
       or (p_payload -> 'site' ->> 'longitude')::numeric not between -180 and 180
     ) then
    raise exception using errcode = '22023', message = 'PROJECT_SITE_INVALID';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
    where jsonb_typeof(contact) <> 'object'
       or contact - array['id', 'name', 'email', 'phone', 'role'] <> '{}'::jsonb
       or btrim(coalesce(contact ->> 'name', '')) = ''
       or char_length(btrim(contact ->> 'name')) > 200
       or contact ->> 'role' not in ('PRIMARY', 'ADDITIONAL')
       or (
         contact ->> 'id' is not null
         and coalesce(contact ->> 'id', '') !~ '^[1-9]\d*$'
       )
       or (
         nullif(btrim(coalesce(contact ->> 'email', '')), '') is not null
         and lower(btrim(contact ->> 'email')) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       )
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_CONTACT_INVALID';
  end if;
  if (
    select count(*)
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
    where contact ->> 'role' = 'PRIMARY'
  ) > 1 then
    raise exception using errcode = '22023', message = 'PROJECT_PRIMARY_CONTACT_INVALID';
  end if;

  select coalesce(array_agg((contact ->> 'id')::bigint), array[]::bigint[])
  into v_contact_ids
  from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
  where contact ->> 'id' is not null;
  if cardinality(v_contact_ids) <> (
    select count(distinct contact_id)
    from unnest(v_contact_ids) as existing(contact_id)
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_CONTACT_DUPLICATE';
  end if;

  v_has_user_ids := p_payload -> 'surveyorUserIds' is not null;
  if v_has_user_ids then
    if exists (
      select 1
      from jsonb_array_elements_text(p_payload -> 'surveyorUserIds') as item(user_id)
      where user_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    ) then
      raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_INVALID';
    end if;
    select coalesce(array_agg(user_id::uuid), array[]::uuid[])
    into v_surveyor_user_ids
    from jsonb_array_elements_text(p_payload -> 'surveyorUserIds') as item(user_id);
    if cardinality(v_surveyor_user_ids) <> (
      select count(distinct user_id)
      from unnest(v_surveyor_user_ids) as requested(user_id)
    ) then
      raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_DUPLICATE';
    end if;
  else
    if exists (
      select 1
      from jsonb_array_elements_text(p_payload -> 'surveyorRosterIds') as item(roster_id)
      where roster_id !~ '^[1-9]\d*$'
    ) then
      raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_INVALID';
    end if;
    select coalesce(array_agg(roster_id::bigint), array[]::bigint[])
    into v_roster_ids
    from jsonb_array_elements_text(p_payload -> 'surveyorRosterIds') as item(roster_id);
    if cardinality(v_roster_ids) <> (
      select count(distinct roster_id)
      from unnest(v_roster_ids) as requested(roster_id)
    ) then
      raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_DUPLICATE';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':UPDATE_PROJECT_DETAILS:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'UPDATE_PROJECT_DETAILS'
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
      (v_stored.result_payload ->> 'version')::bigint,
      true;
    return;
  end if;

  select project.client_id, project.version
  into v_client_id, v_current_version
  from app.projects as project
  where project.organization_id = v_organization_id
    and project.id = p_project_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'PROJECT_VERSION_CONFLICT';
  end if;

  select site.client_location_id into v_location_id
  from app.project_sites as site
  where site.organization_id = v_organization_id
    and site.project_id = p_project_id;
  if v_location_id is null then
    raise exception using errcode = 'P0002', message = 'PROJECT_SITE_NOT_FOUND';
  end if;

  if exists (
    select 1
    from unnest(v_contact_ids) as requested(contact_id)
    where not exists (
      select 1
      from app.project_contacts as link
      join app.contacts as contact
        on contact.organization_id = link.organization_id
       and contact.id = link.contact_id
      where link.organization_id = v_organization_id
        and link.project_id = p_project_id
        and link.contact_id = requested.contact_id
        and link.removed_at is null
        and contact.client_id = v_client_id
    )
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_CONTACT_ACCESS_DENIED';
  end if;

  if not v_has_user_ids and exists (
    select 1
    from unnest(v_roster_ids) as requested(roster_id)
    where not exists (
      select 1
      from signage.organization_surveyors as roster
      where roster.organization_id = v_organization_id
        and roster.id = requested.roster_id
        and roster.status = 'active'
    )
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_SURVEYOR_ACCESS_DENIED';
  end if;
  if v_has_user_ids and exists (
    select 1
    from unnest(v_surveyor_user_ids) as requested(user_id)
    where not exists (
      select 1
      from app.organization_members as member
      where member.organization_id = v_organization_id
        and member.user_id = requested.user_id
        and member.status = 'active'
    )
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_SURVEYOR_ACCESS_DENIED';
  end if;

  select jsonb_build_object(
    'version', v_current_version,
    'clientName', client.name,
    'notes', project.notes
  ) into v_before_state
  from app.projects as project
  join app.clients as client
    on client.organization_id = project.organization_id
   and client.id = project.client_id
  where project.organization_id = v_organization_id
    and project.id = p_project_id;

  update app.clients as client
  set name = btrim(p_payload ->> 'clientName'),
      updated_at = now(),
      version = client.version + 1
  where client.organization_id = v_organization_id
    and client.id = v_client_id;

  update app.client_locations as location
  set address_line_1 = btrim(p_payload -> 'site' ->> 'addressLine1'),
      city = btrim(p_payload -> 'site' ->> 'city'),
      region = p_payload -> 'site' ->> 'region',
      postal_code = p_payload -> 'site' ->> 'postalCode',
      country_code = 'US',
      latitude = (p_payload -> 'site' ->> 'latitude')::numeric,
      longitude = (p_payload -> 'site' ->> 'longitude')::numeric,
      updated_at = now(),
      version = location.version + 1
  where location.organization_id = v_organization_id
    and location.id = v_location_id;

  update app.project_contacts as link
  set removed_at = now()
  where link.organization_id = v_organization_id
    and link.project_id = p_project_id
    and link.removed_at is null
    and not (link.contact_id = any(v_contact_ids));

  update app.project_contacts as link
  set role = 'ADDITIONAL'
  where link.organization_id = v_organization_id
    and link.project_id = p_project_id
    and link.removed_at is null
    and link.contact_id = any(v_contact_ids);

  for v_contact in
    select contact
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
  loop
    v_contact_id := nullif(v_contact ->> 'id', '')::bigint;
    if v_contact_id is null then
      insert into app.contacts (
        organization_id, client_id, name, email, phone
      ) values (
        v_organization_id,
        v_client_id,
        btrim(v_contact ->> 'name'),
        nullif(lower(btrim(coalesce(v_contact ->> 'email', ''))), ''),
        nullif(btrim(coalesce(v_contact ->> 'phone', '')), '')
      ) returning id into v_contact_id;
      insert into app.project_contacts (
        organization_id, project_id, contact_id, role
      ) values (
        v_organization_id,
        p_project_id,
        v_contact_id,
        v_contact ->> 'role'
      );
    else
      update app.contacts as contact
      set name = btrim(v_contact ->> 'name'),
          email = nullif(lower(btrim(coalesce(v_contact ->> 'email', ''))), ''),
          phone = nullif(btrim(coalesce(v_contact ->> 'phone', '')), ''),
          updated_at = now(),
          version = contact.version + 1
      where contact.organization_id = v_organization_id
        and contact.id = v_contact_id;
      update app.project_contacts as link
      set role = v_contact ->> 'role'
      where link.organization_id = v_organization_id
        and link.project_id = p_project_id
        and link.contact_id = v_contact_id
        and link.removed_at is null;
    end if;
  end loop;

  update signage.project_surveyors as assignment
  set removed_by_user_id = v_actor_user_id,
      removed_at = now()
  where assignment.organization_id = v_organization_id
    and assignment.project_id = p_project_id
    and assignment.removed_at is null
    and (
      (assignment.organization_surveyor_id is not null and (v_has_user_ids or not (assignment.organization_surveyor_id = any(v_roster_ids))))
      or (assignment.surveyor_user_id is not null and (not v_has_user_ids or not (assignment.surveyor_user_id = any(v_surveyor_user_ids))))
    );

  if v_has_user_ids then
    foreach v_surveyor_user_id in array v_surveyor_user_ids
    loop
      if not exists (
        select 1
        from signage.project_surveyors as assignment
        where assignment.organization_id = v_organization_id
          and assignment.project_id = p_project_id
          and assignment.surveyor_user_id = v_surveyor_user_id
          and assignment.removed_at is null
      ) then
        insert into signage.project_surveyors (
          organization_id, project_id, surveyor_user_id, assigned_by_user_id
        ) values (
          v_organization_id, p_project_id, v_surveyor_user_id, v_actor_user_id
        );
      end if;
    end loop;
  else
    foreach v_roster_id in array v_roster_ids
    loop
      if not exists (
        select 1
        from signage.project_surveyors as assignment
        where assignment.organization_id = v_organization_id
          and assignment.project_id = p_project_id
          and assignment.organization_surveyor_id = v_roster_id
          and assignment.removed_at is null
      ) then
        insert into signage.project_surveyors (
          organization_id, project_id, organization_surveyor_id, assigned_by_user_id
        ) values (
          v_organization_id, p_project_id, v_roster_id, v_actor_user_id
        );
      end if;
    end loop;
  end if;

  v_resulting_version := v_current_version + 1;
  update app.projects as project
  set notes = p_payload ->> 'notes',
      updated_at = now(),
      version = v_resulting_version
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
    'PROJECT_DETAILS_UPDATED',
    v_before_state,
    jsonb_build_object(
      'version', v_resulting_version,
      'clientName', btrim(p_payload ->> 'clientName'),
      'notes', p_payload ->> 'notes',
      'contactCount', jsonb_array_length(p_payload -> 'contacts'),
      'surveyorCount', case when v_has_user_ids then cardinality(v_surveyor_user_ids) else cardinality(v_roster_ids) end
    ),
    p_trace_id
  );

  insert into private.project_outbox_messages (
    organization_id,
    project_id,
    topic,
    payload,
    trace_id
  ) values (
    v_organization_id,
    p_project_id,
    'project.details.updated',
    jsonb_build_object(
      'projectId', p_project_id::text,
      'version', v_resulting_version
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
    'UPDATE_PROJECT_DETAILS',
    p_idempotency_key,
    p_command_hash,
    v_actor_user_id,
    p_project_id,
    jsonb_build_object('version', v_resulting_version),
    p_trace_id
  );

  return query select p_project_id, v_resulting_version, false;
end;
$$;

create or replace function api.update_project_details(
  p_project_id bigint,
  p_expected_version bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_update_project_details(
    p_project_id,
    p_expected_version,
    p_payload,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;
