create or replace function private.authenticated_create_project(p_command jsonb)
returns table (project_id bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid;
  v_organization_id bigint;
  v_idempotency_key text;
  v_command_hash text;
  v_trace_id text;
  v_origin text;
  v_origin_opportunity_id bigint;
  v_existing_project_id bigint;
  v_external_import_ref text;
  v_client_id bigint;
  v_location_id bigint;
  v_project_id bigint;
  v_contact_id bigint;
  v_map_id bigint;
  v_sign_id bigint;
  v_surveyor_user_id uuid;
  v_surveyor_roster_id bigint;
  v_contact jsonb;
  v_map jsonb;
  v_sign jsonb;
  v_pin jsonb;
  v_stored private.idempotency_keys%rowtype;
begin
  if p_command is null or jsonb_typeof(p_command) <> 'object' then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  v_actor_user_id := nullif(p_command ->> 'actorUserId', '')::uuid;
  if auth.uid() is distinct from v_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  v_idempotency_key := btrim(coalesce(p_command ->> 'idempotencyKey', ''));
  v_command_hash := btrim(coalesce(p_command ->> 'commandHash', ''));
  v_trace_id := btrim(coalesce(p_command ->> 'traceId', ''));
  if v_idempotency_key = '' or length(v_idempotency_key) > 200
     or v_command_hash = '' or length(v_command_hash) > 200
     or v_trace_id = '' or length(v_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':CREATE_PROJECT:' || v_idempotency_key,
      0
    )
  );

  select *
  into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'CREATE_PROJECT'
    and stored.idempotency_key = v_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> v_command_hash
       or v_stored.actor_user_id <> v_actor_user_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.result_project_id, true;
    return;
  end if;

  v_origin := p_command ->> 'origin';
  if v_origin not in ('MANUAL', 'OPPORTUNITY_CONVERSION', 'CRM_IMPORT')
     or p_command ->> 'verticalKey' <> 'SIGNAGE'
     or jsonb_typeof(p_command -> 'client') <> 'object'
     or jsonb_typeof(p_command -> 'project') <> 'object'
     or jsonb_typeof(p_command -> 'site') <> 'object'
     or jsonb_typeof(p_command -> 'contacts') <> 'array'
     or jsonb_typeof(p_command -> 'maps') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload') <> 'object'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'surveyorUserIds') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'surveyorRosterIds') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'signs') <> 'array' then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  v_external_import_ref := nullif(btrim(coalesce(p_command ->> 'externalImportRef', '')), '');
  if v_origin = 'CRM_IMPORT' and v_external_import_ref is null then
    raise exception using errcode = '22023', message = 'EXTERNAL_IMPORT_REF_REQUIRED';
  elsif v_origin <> 'CRM_IMPORT' then
    v_external_import_ref := null;
  end if;

  if v_origin = 'OPPORTUNITY_CONVERSION' then
    v_origin_opportunity_id := nullif(p_command ->> 'originOpportunityId', '')::bigint;
    select opportunity.id
    into v_origin_opportunity_id
    from app.opportunities as opportunity
    where opportunity.organization_id = v_organization_id
      and opportunity.id = v_origin_opportunity_id
      and opportunity.stage = 'CONFIRMED'
    for update;
    if v_origin_opportunity_id is null then
      raise exception using errcode = '23514', message = 'OPPORTUNITY_NOT_CONFIRMED';
    end if;

    select origin_link.project_id
    into v_existing_project_id
    from app.project_opportunity_links as origin_link
    where origin_link.organization_id = v_organization_id
      and origin_link.opportunity_id = v_origin_opportunity_id
      and origin_link.link_role = 'ORIGIN'
      and origin_link.unlinked_at is null;

    if v_existing_project_id is not null then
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
        'CREATE_PROJECT',
        v_idempotency_key,
        v_command_hash,
        v_actor_user_id,
        v_existing_project_id,
        jsonb_build_object('projectId', v_existing_project_id::text),
        v_trace_id
      );

      return query select v_existing_project_id, true;
      return;
    end if;
  else
    v_origin_opportunity_id := null;
  end if;

  insert into app.clients (organization_id, name)
  values (v_organization_id, btrim(p_command -> 'client' ->> 'name'))
  returning id into v_client_id;

  insert into app.client_locations (
    organization_id,
    client_id,
    address_line_1,
    city,
    region,
    postal_code,
    country_code,
    latitude,
    longitude
  ) values (
    v_organization_id,
    v_client_id,
    btrim(p_command -> 'site' ->> 'addressLine1'),
    btrim(p_command -> 'site' ->> 'city'),
    btrim(p_command -> 'site' ->> 'region'),
    btrim(p_command -> 'site' ->> 'postalCode'),
    coalesce(nullif(p_command -> 'site' ->> 'countryCode', ''), 'US'),
    nullif(p_command -> 'site' ->> 'latitude', '')::numeric,
    nullif(p_command -> 'site' ->> 'longitude', '')::numeric
  ) returning id into v_location_id;

  insert into app.projects (
    organization_id,
    client_id,
    name,
    notes,
    origin,
    external_import_ref,
    created_by_user_id
  ) values (
    v_organization_id,
    v_client_id,
    btrim(p_command -> 'project' ->> 'name'),
    btrim(p_command -> 'project' ->> 'notes'),
    v_origin,
    v_external_import_ref,
    v_actor_user_id
  ) returning id into v_project_id;

  insert into app.project_sites (
    organization_id,
    project_id,
    client_location_id
  ) values (
    v_organization_id,
    v_project_id,
    v_location_id
  );

  for v_surveyor_user_id in
    select surveyor.value::uuid
    from jsonb_array_elements_text(
      p_command -> 'verticalPayload' -> 'surveyorUserIds'
    ) as surveyor(value)
  loop
    insert into signage.project_surveyors (
      organization_id,
      project_id,
      surveyor_user_id,
      assigned_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      v_surveyor_user_id,
      v_actor_user_id
    );
  end loop;

  for v_surveyor_roster_id in
    select surveyor.value::bigint
    from jsonb_array_elements_text(
      p_command -> 'verticalPayload' -> 'surveyorRosterIds'
    ) as surveyor(value)
  loop
    if not exists (
      select 1
      from signage.organization_surveyors as roster
      where roster.organization_id = v_organization_id
        and roster.id = v_surveyor_roster_id
        and roster.status = 'active'
    ) then
      raise exception using errcode = '42501', message = 'PROJECT_SURVEYOR_ACCESS_DENIED';
    end if;
    insert into signage.project_surveyors (
      organization_id,
      project_id,
      surveyor_user_id,
      organization_surveyor_id,
      assigned_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      null,
      v_surveyor_roster_id,
      v_actor_user_id
    );
  end loop;

  for v_contact in
    select value from jsonb_array_elements(p_command -> 'contacts')
  loop
    insert into app.contacts (
      organization_id,
      client_id,
      name,
      email,
      phone
    ) values (
      v_organization_id,
      v_client_id,
      btrim(v_contact ->> 'name'),
      nullif(btrim(coalesce(v_contact ->> 'email', '')), ''),
      nullif(btrim(coalesce(v_contact ->> 'phone', '')), '')
    ) returning id into v_contact_id;

    insert into app.project_contacts (
      organization_id,
      project_id,
      contact_id,
      role
    ) values (
      v_organization_id,
      v_project_id,
      v_contact_id,
      v_contact ->> 'role'
    );
  end loop;

  for v_map in
    select value from jsonb_array_elements(p_command -> 'maps')
  loop
    insert into app.project_maps (
      organization_id,
      project_id,
      client_map_id,
      map_type,
      label,
      asset_hash
    ) values (
      v_organization_id,
      v_project_id,
      btrim(v_map ->> 'clientMapId'),
      v_map ->> 'type',
      btrim(v_map ->> 'label'),
      nullif(btrim(coalesce(v_map ->> 'assetHash', '')), '')
    );
  end loop;

  for v_sign in
    select value from jsonb_array_elements(p_command -> 'verticalPayload' -> 'signs')
  loop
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
      v_project_id,
      btrim(v_sign ->> 'clientSignId'),
      btrim(v_sign ->> 'name'),
      upper(v_sign ->> 'color'),
      v_sign ->> 'pinShape',
      (v_sign ->> 'border')::boolean,
      btrim(v_sign ->> 'pinLabel')
    ) returning id into v_sign_id;

    for v_pin in
      select value from jsonb_array_elements(v_sign -> 'placements')
    loop
      select map.id
      into v_map_id
      from app.project_maps as map
      where map.organization_id = v_organization_id
        and map.project_id = v_project_id
        and map.client_map_id = btrim(v_pin ->> 'clientMapId');
      if v_map_id is null then
        raise exception using errcode = '23503', message = 'PROJECT_MAP_NOT_FOUND';
      end if;

      insert into signage.sign_map_pins (
        organization_id,
        project_id,
        sign_id,
        map_id,
        x,
        y
      ) values (
        v_organization_id,
        v_project_id,
        v_sign_id,
        v_map_id,
        (v_pin ->> 'x')::numeric,
        (v_pin ->> 'y')::numeric
      );
    end loop;
  end loop;

  if v_origin_opportunity_id is not null then
    insert into app.project_opportunity_links (
      organization_id,
      project_id,
      opportunity_id,
      link_role,
      linked_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      v_origin_opportunity_id,
      'ORIGIN',
      v_actor_user_id
    );
  end if;

  insert into app.project_stage_events (
    organization_id,
    project_id,
    milestone,
    actor_user_id,
    trace_id,
    metadata
  ) values (
    v_organization_id,
    v_project_id,
    'details_complete',
    v_actor_user_id,
    v_trace_id,
    jsonb_build_object('origin', v_origin)
  );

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
    v_project_id,
    v_actor_user_id,
    'PROJECT_CREATED',
    null,
    jsonb_build_object(
      'projectId', v_project_id::text,
      'origin', v_origin,
      'originOpportunityId', v_origin_opportunity_id::text
    ),
    v_trace_id
  );

  insert into private.project_outbox_messages (
    organization_id,
    project_id,
    topic,
    payload,
    trace_id
  ) values (
    v_organization_id,
    v_project_id,
    'project.created',
    jsonb_build_object(
      'organizationId', v_organization_id::text,
      'projectId', v_project_id::text,
      'traceId', v_trace_id
    ),
    v_trace_id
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
    'CREATE_PROJECT',
    v_idempotency_key,
    v_command_hash,
    v_actor_user_id,
    v_project_id,
    jsonb_build_object('projectId', v_project_id::text, 'version', 1),
    v_trace_id
  );

  return query select v_project_id, false;
end;
$$;
