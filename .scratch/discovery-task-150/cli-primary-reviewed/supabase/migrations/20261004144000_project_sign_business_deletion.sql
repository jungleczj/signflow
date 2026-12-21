-- source: supabase/schemas/56_project_sign_business_deletion.sql
-- OUR DESIGN: business deletion hides an active Sign while retaining immutable evidence.
alter table signage.signs add column deleted_at timestamptz;
alter table signage.signs add column deleted_by_user_id uuid;
alter table signage.signs add constraint signs_deletion_actor_pair
  check ((deleted_at is null) = (deleted_by_user_id is null));
alter table signage.signs add constraint signs_deleted_by_member_fk
  foreign key (organization_id, deleted_by_user_id)
  references app.organization_members (organization_id, user_id) on delete restrict;

create function private.guard_project_sign_business_deletion()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '55000', message = 'PROJECT_SIGN_PHYSICAL_DELETE_FORBIDDEN';
  end if;
  if old.deleted_at is not null then
    raise exception using errcode = '55000', message = 'PROJECT_SIGN_DELETED';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_project_sign_business_deletion() from public, anon, authenticated, service_role;
create trigger signs_business_delete_guard before update or delete on signage.signs
for each row execute function private.guard_project_sign_business_deletion();

create function private.guard_active_project_sign_child()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from signage.signs as sign
  where sign.organization_id = new.organization_id
    and sign.project_id = new.project_id
    and sign.id = new.sign_id
    and sign.deleted_at is null
  for share;
  if not found then
    raise exception using errcode = '23503', message = 'PROJECT_SIGN_NOT_ACTIVE';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_active_project_sign_child() from public, anon, authenticated, service_role;
create trigger sign_map_pins_active_sign_guard before insert or update on signage.sign_map_pins
for each row execute function private.guard_active_project_sign_child();
create trigger photo_versions_active_sign_guard before insert on signage.photo_versions
for each row execute function private.guard_active_project_sign_child();
create trigger measurement_versions_active_sign_guard before insert on signage.measurement_versions
for each row execute function private.guard_active_project_sign_child();
create trigger artwork_versions_active_sign_guard before insert on signage.artwork_versions
for each row execute function private.guard_active_project_sign_child();
create trigger cleanup_versions_active_sign_guard before insert or update on signage.cleanup_versions
for each row execute function private.guard_active_project_sign_child();
create trigger sign_spec_versions_active_sign_guard before insert on signage.sign_spec_versions
for each row execute function private.guard_active_project_sign_child();
create trigger placement_versions_active_sign_guard before insert on signage.placement_versions
for each row execute function private.guard_active_project_sign_child();
create trigger sign_concept_versions_active_sign_guard before insert on signage.sign_concept_versions
for each row execute function private.guard_active_project_sign_child();
create trigger render_jobs_active_sign_guard before insert or update on signage.render_jobs
for each row execute function private.guard_active_project_sign_child();
create trigger render_assets_active_sign_guard before insert on signage.render_assets
for each row execute function private.guard_active_project_sign_child();
create trigger concept_decisions_active_sign_guard before insert on signage.concept_decisions
for each row execute function private.guard_active_project_sign_child();

create or replace function api.projects_page(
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


create or replace function api.project_workspace(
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


create or replace function api.project_mockup_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_result jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  select jsonb_build_object(
    'projectId', p_project_id::text,
    'organizationId', v_organization_id::text,
    'signs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sign.id::text,
        'name', sign.name,
        'photos', coalesce((select jsonb_agg(jsonb_build_object(
          'id', photo.id::text, 'content_hash', photo.content_hash,
          'mime_type', photo.mime_type, 'width_pixels', photo.width_pixels,
          'height_pixels', photo.height_pixels, 'captured_at', photo.captured_at,
          'created_at', photo.created_at
        ) order by photo.created_at desc)
          from signage.photo_versions as photo where photo.organization_id = v_organization_id
            and photo.project_id = p_project_id and photo.sign_id = sign.id), '[]'::jsonb),
        'measurements', coalesce((select jsonb_agg(jsonb_build_object(
          'id', measurement.id::text, 'photo_version_id', measurement.photo_version_id::text,
          'accuracy', measurement.accuracy, 'pixels_per_inch', measurement.pixels_per_inch,
          'real_length_inches', measurement.real_length_inches,
          'verification_error_percent', measurement.verification_error_percent,
          'created_at', measurement.created_at
        ) order by measurement.created_at desc)
          from signage.measurement_versions as measurement where measurement.organization_id = v_organization_id
            and measurement.project_id = p_project_id and measurement.sign_id = sign.id), '[]'::jsonb),
        'artworks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', artwork.id::text, 'content_hash', artwork.content_hash,
          'mime_type', artwork.mime_type, 'width_pixels', artwork.width_pixels,
          'height_pixels', artwork.height_pixels, 'created_at', artwork.created_at
        ) order by artwork.created_at desc)
          from signage.artwork_versions as artwork where artwork.organization_id = v_organization_id
            and artwork.project_id = p_project_id and artwork.sign_id = sign.id), '[]'::jsonb),
        'cleanups', coalesce((select jsonb_agg(jsonb_build_object(
          'id', cleanup.id::text, 'status', cleanup.status,
          'clean_plate_hash', cleanup.clean_plate_hash, 'created_at', cleanup.created_at
        ) order by cleanup.created_at desc)
          from signage.cleanup_versions as cleanup where cleanup.organization_id = v_organization_id
            and cleanup.project_id = p_project_id and cleanup.sign_id = sign.id), '[]'::jsonb),
        'concepts', coalesce((select jsonb_agg(
          jsonb_build_object(
            'id', concept.id::text, 'photo_version_id', concept.photo_version_id::text,
            'artwork_version_id', concept.artwork_version_id::text,
            'measurement_version_id', concept.measurement_version_id::text,
            'cleanup_version_id', concept.cleanup_version_id::text,
            'artwork_hash', concept.artwork_hash, 'accuracy', concept.accuracy,
            'visual_adjustments', concept.visual_adjustments, 'created_at', concept.created_at,
            'signSpec', jsonb_build_object(
              'sign_type', spec.sign_type, 'raceway', spec.raceway, 'face_color', spec.face_color
            ),
            'placement', jsonb_build_object(
              'anchor_x', placement.anchor_x, 'anchor_y', placement.anchor_y,
              'width_ratio', placement.width_ratio, 'width_inches', placement.width_inches,
              'rotation_degrees', placement.rotation_degrees
            ),
            'renderJobs', coalesce((select jsonb_agg(
              jsonb_build_object(
                'id', render.id::text, 'status', render.status,
                'assets', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', asset.id::text, 'asset_kind', asset.asset_kind,
                  'content_hash', asset.content_hash, 'mime_type', asset.mime_type,
                  'width_pixels', null, 'height_pixels', null, 'created_at', asset.created_at
                ) order by asset.id)
                  from signage.render_assets as asset
                  where asset.organization_id = v_organization_id and asset.render_job_id = render.id), '[]'::jsonb)
              ) order by render.created_at desc)
              from signage.render_jobs as render
              where render.organization_id = v_organization_id and render.concept_version_id = concept.id), '[]'::jsonb),
            'decision', (select jsonb_build_object(
              'decision', decision.decision,
              'note', decision.note,
              'created_at', decision.decided_at
            )
              from signage.concept_decisions as decision
              where decision.organization_id = v_organization_id and decision.concept_version_id = concept.id)
          ) order by concept.created_at desc)
          from signage.sign_concept_versions as concept
          join signage.sign_spec_versions as spec on spec.organization_id = concept.organization_id and spec.id = concept.sign_spec_version_id
          join signage.placement_versions as placement on placement.organization_id = concept.organization_id and placement.id = concept.placement_version_id
          where concept.organization_id = v_organization_id and concept.project_id = p_project_id
            and concept.sign_id = sign.id), '[]'::jsonb)
      ) order by sign.id)
      from signage.signs as sign
      where sign.organization_id = v_organization_id and sign.project_id = p_project_id
        and sign.deleted_at is null
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;


create or replace function private.authenticated_delete_project_sign(
  p_project_id bigint, p_sign_id bigint, p_expected_version bigint,
  p_idempotency_key text, p_command_hash text, p_trace_id text
)
returns table (project_id bigint, sign_id bigint, resulting_version bigint, replayed boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_current_version bigint;
  v_current_milestone text;
  v_invalidate_concept boolean;
  v_resulting_version bigint;
  v_before jsonb;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id and active.status = 'active'
  order by active.organization_id limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_project_id is null or p_project_id < 1 or p_sign_id is null or p_sign_id < 1
     or p_expected_version is null or p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_SIGN_DELETE_INVALID';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_organization_id::text || ':DELETE_PROJECT_SIGN:' || p_idempotency_key, 0
  ));
  select * into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'DELETE_PROJECT_SIGN'
    and stored.idempotency_key = p_idempotency_key for update;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.actor_user_id <> v_actor_user_id
       or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.result_project_id,
      (v_stored.result_payload ->> 'signId')::bigint,
      (v_stored.result_payload ->> 'version')::bigint, true;
    return;
  end if;
  select project.version, project.current_milestone
  into v_current_version, v_current_milestone from app.projects as project
  where project.organization_id = v_organization_id and project.id = p_project_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND'; end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if exists (
    select 1 from app.project_stage_events as event
    where event.organization_id = v_organization_id
      and event.project_id = p_project_id
      and event.milestone in ('proposal_published', 'agreement_executed', 'handoff_released')
  ) then
    raise exception using errcode = '23514', message = 'PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN';
  end if;

  select jsonb_build_object(
    'name', sign.name, 'color', sign.color, 'pinShape', sign.pin_shape,
    'border', sign.border, 'pinLabel', sign.pin_label
  ) into v_before from signage.signs as sign
  where sign.organization_id = v_organization_id
    and sign.project_id = p_project_id and sign.id = p_sign_id
    and sign.deleted_at is null for update;
  if not found then raise exception using errcode = 'P0002', message = 'PROJECT_SIGN_NOT_FOUND'; end if;

  -- Legacy workflow events have no signId. Invalidate conservatively rather
  -- than let a possibly deleted Sign remain publishable via the milestone.
  select v_current_milestone = 'concept_selected' and (
    nullif(latest.metadata ->> 'signId', '') is null
    or (latest.metadata ->> 'signId') = p_sign_id::text
  )
  into v_invalidate_concept
  from app.project_stage_events as latest
  where latest.organization_id = v_organization_id
    and latest.project_id = p_project_id
    and latest.milestone = 'concept_selected'
  order by latest.occurred_at desc, latest.id desc limit 1;
  v_invalidate_concept := coalesce(v_invalidate_concept, false);

  update signage.render_jobs as render
  set status = 'CANCELLED',
    completed_at = case when render.started_at is not null then now() else null end
  where render.organization_id = v_organization_id
    and render.project_id = p_project_id
    and render.sign_id = p_sign_id
    and render.status in ('QUEUED', 'RUNNING', 'QA_PENDING');
  delete from signage.sign_map_pins as pin
  where pin.organization_id = v_organization_id
    and pin.project_id = p_project_id and pin.sign_id = p_sign_id;
  update signage.signs as sign
  set deleted_at = now(), deleted_by_user_id = v_actor_user_id, updated_at = now()
  where sign.organization_id = v_organization_id
    and sign.project_id = p_project_id and sign.id = p_sign_id;

  v_resulting_version := v_current_version + 1;
  update app.projects as project set version = v_resulting_version,
    current_milestone = case when v_invalidate_concept then 'survey_complete'
      else project.current_milestone end,
    updated_at = now()
  where project.organization_id = v_organization_id and project.id = p_project_id;
  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action, before_state, after_state, trace_id
  ) values (
    v_organization_id, p_project_id, v_actor_user_id, 'SIGN_DELETED',
    v_before || jsonb_build_object('version', v_current_version, 'signId', p_sign_id::text),
    jsonb_build_object('version', v_resulting_version, 'signId', p_sign_id::text,
      'conceptInvalidated', v_invalidate_concept), p_trace_id
  );
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'DELETE_PROJECT_SIGN', p_idempotency_key, p_command_hash,
    v_actor_user_id, p_project_id,
    jsonb_build_object('signId', p_sign_id::text, 'version', v_resulting_version), p_trace_id
  );
  return query select p_project_id, p_sign_id, v_resulting_version, false;
end;
$$;
