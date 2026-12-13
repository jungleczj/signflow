-- source: supabase/schemas/33_project_workspace_api.sql
create index projects_org_updated_desc_idx
on app.projects (organization_id, updated_at desc, id desc);

create index project_contacts_org_project_idx
on app.project_contacts (organization_id, project_id, role, id)
where removed_at is null;

create index project_maps_org_project_idx
on app.project_maps (organization_id, project_id, id);

create index project_surveyors_org_project_idx
on signage.project_surveyors (organization_id, project_id, id)
where removed_at is null;

create index signs_org_project_idx
on signage.signs (organization_id, project_id, id);

create index sign_map_pins_org_project_idx
on signage.sign_map_pins (organization_id, project_id, id);

create index project_opportunity_links_org_project_idx
on app.project_opportunity_links (organization_id, project_id, id)
where unlinked_at is null;

create function api.projects_page(
  p_actor_user_id uuid,
  p_limit integer,
  p_after_updated_at timestamptz default null,
  p_after_id bigint default null
)
returns table (projects jsonb, next_cursor jsonb)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_organization_id bigint;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception using errcode = '22023', message = 'PROJECT_LIMIT_INVALID';
  end if;
  if (p_after_updated_at is null) is distinct from (p_after_id is null) then
    raise exception using errcode = '22023', message = 'PROJECT_CURSOR_INVALID';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = p_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  return query
  with selected_window as materialized (
    select project.*
    from app.projects as project
    where project.organization_id = v_organization_id
      and (
        p_after_updated_at is null
        or (project.updated_at, project.id) < (p_after_updated_at, p_after_id)
      )
    order by project.updated_at desc, project.id desc
    limit p_limit + 1
  ),
  selected as materialized (
    select selected_window.*
    from selected_window
    order by selected_window.updated_at desc, selected_window.id desc
    limit p_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', project.id::text,
          'organization_id', project.organization_id::text,
          'client_id', project.client_id::text,
          'client_name', client.name,
          'name', project.name,
          'notes', project.notes,
          'origin', project.origin,
          'current_milestone', project.current_milestone,
          'address_line_1', location.address_line_1,
          'city', location.city,
          'region', location.region,
          'postal_code', location.postal_code,
          'latitude', location.latitude,
          'longitude', location.longitude,
          'sign_count', (
            select count(*)::integer
            from signage.signs as sign
            where sign.organization_id = project.organization_id
              and sign.project_id = project.id
              and sign.deleted_at is null
          ),
          'map_count', (
            select count(*)::integer
            from app.project_maps as map
            where map.organization_id = project.organization_id
              and map.project_id = project.id
          ),
          'latest_event', (
            select jsonb_build_object(
              'milestone', event.milestone,
              'occurred_at', event.occurred_at
            )
            from app.project_stage_events as event
            where event.organization_id = project.organization_id
              and event.project_id = project.id
            order by event.occurred_at desc, event.id desc
            limit 1
          ),
          'version', project.version,
          'created_at', project.created_at,
          'updated_at', project.updated_at
        ) order by project.updated_at desc, project.id desc
      )
      from selected as project
      join app.clients as client
        on client.organization_id = project.organization_id
       and client.id = project.client_id
      join app.project_sites as site
        on site.organization_id = project.organization_id
       and site.project_id = project.id
      join app.client_locations as location
        on location.organization_id = site.organization_id
       and location.id = site.client_location_id
    ), '[]'::jsonb),
    case
      when (select count(*) from selected_window) > p_limit then (
        select jsonb_build_object(
          'updatedAt', project.updated_at,
          'id', project.id::text
        )
        from selected as project
        order by project.updated_at, project.id
        limit 1
      )
      else null
    end;
end;
$$;

create function api.project_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_workspace jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = p_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select jsonb_build_object(
    'project', jsonb_build_object(
      'id', project.id::text,
      'organization_id', project.organization_id::text,
      'client_id', project.client_id::text,
      'client_name', client.name,
      'name', project.name,
      'notes', project.notes,
      'origin', project.origin,
      'external_import_ref', project.external_import_ref,
      'current_milestone', project.current_milestone,
      'version', project.version,
      'created_at', project.created_at,
      'updated_at', project.updated_at
    ),
    'sites', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', site.id::text,
          'organization_id', site.organization_id::text,
          'label', site.label,
          'location_id', location.id::text,
          'address_line_1', location.address_line_1,
          'city', location.city,
          'region', location.region,
          'postal_code', location.postal_code,
          'country_code', location.country_code,
          'latitude', location.latitude,
          'longitude', location.longitude
        ) order by site.id
      )
      from app.project_sites as site
      join app.client_locations as location
        on location.organization_id = site.organization_id
       and location.id = site.client_location_id
      where site.organization_id = project.organization_id
        and site.project_id = project.id
    ), '[]'::jsonb),
    'contacts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', contact.id::text,
          'organization_id', link.organization_id::text,
          'name', contact.name,
          'email', contact.email,
          'phone', contact.phone,
          'role', link.role
        ) order by case link.role when 'PRIMARY' then 0 else 1 end, link.id
      )
      from app.project_contacts as link
      join app.contacts as contact
        on contact.organization_id = link.organization_id
       and contact.id = link.contact_id
      where link.organization_id = project.organization_id
        and link.project_id = project.id
        and link.removed_at is null
    ), '[]'::jsonb),
    'surveyors', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', surveyor.id::text,
          'organization_id', surveyor.organization_id::text,
          'user_id', surveyor.surveyor_user_id::text,
          'assigned_by_user_id', surveyor.assigned_by_user_id::text,
          'assigned_at', surveyor.assigned_at
        ) order by surveyor.id
      )
      from signage.project_surveyors as surveyor
      where surveyor.organization_id = project.organization_id
        and surveyor.project_id = project.id
        and surveyor.removed_at is null
    ), '[]'::jsonb),
    'maps', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', map.id::text,
          'organization_id', map.organization_id::text,
          'client_map_id', map.client_map_id,
          'type', map.map_type,
          'label', map.label,
          'asset_hash', map.asset_hash
        ) order by map.id
      )
      from app.project_maps as map
      where map.organization_id = project.organization_id
        and map.project_id = project.id
    ), '[]'::jsonb),
    'signs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sign.id::text,
          'organization_id', sign.organization_id::text,
          'client_sign_id', sign.client_sign_id,
          'name', sign.name,
          'color', sign.color,
          'pin_shape', sign.pin_shape,
          'border', sign.border,
          'pin_label', sign.pin_label,
          'placements', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', pin.id::text,
                'organization_id', pin.organization_id::text,
                'map_id', pin.map_id::text,
                'x', pin.x,
                'y', pin.y
              ) order by pin.id
            )
            from signage.sign_map_pins as pin
            where pin.organization_id = sign.organization_id
              and pin.project_id = sign.project_id
              and pin.sign_id = sign.id
          ), '[]'::jsonb)
        ) order by sign.id
      )
      from signage.signs as sign
      where sign.organization_id = project.organization_id
        and sign.project_id = project.id
        and sign.deleted_at is null
    ), '[]'::jsonb),
    'opportunity_links', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', link.id::text,
          'organization_id', link.organization_id::text,
          'opportunity_id', link.opportunity_id::text,
          'business_name', opportunity.business_name,
          'link_role', link.link_role,
          'linked_at', link.linked_at
        ) order by case link.link_role when 'ORIGIN' then 0 else 1 end, link.id
      )
      from app.project_opportunity_links as link
      join app.opportunities as opportunity
        on opportunity.organization_id = link.organization_id
       and opportunity.id = link.opportunity_id
      where link.organization_id = project.organization_id
        and link.project_id = project.id
        and link.unlinked_at is null
    ), '[]'::jsonb),
    'stage_events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', event.id::text,
          'organization_id', event.organization_id::text,
          'milestone', event.milestone,
          'actor_user_id', event.actor_user_id::text,
          'trace_id', event.trace_id,
          'metadata', event.metadata,
          'occurred_at', event.occurred_at
        ) order by event.occurred_at, event.id
      )
      from app.project_stage_events as event
      where event.organization_id = project.organization_id
        and event.project_id = project.id
    ), '[]'::jsonb)
  )
  into v_workspace
  from app.projects as project
  join app.clients as client
    on client.organization_id = project.organization_id
   and client.id = project.client_id
  where project.organization_id = v_organization_id
    and project.id = p_project_id;

  if v_workspace is null then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;

  return v_workspace;
end;
$$;
