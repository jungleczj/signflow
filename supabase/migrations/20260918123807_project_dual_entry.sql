-- source: supabase/schemas/31_project_domain.sql
create schema if not exists signage;

revoke all on schema signage from public, anon, authenticated;
grant usage on schema signage to authenticated, service_role;

create table app.clients (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint clients_name_not_blank check (btrim(name) <> ''),
  constraint clients_version_positive check (version > 0),
  constraint clients_org_id_unique unique (organization_id, id)
);

create table app.contacts (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  client_id bigint not null,
  name text not null,
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint contacts_name_not_blank check (btrim(name) <> ''),
  constraint contacts_email_not_blank check (email is null or btrim(email) <> ''),
  constraint contacts_phone_not_blank check (phone is null or btrim(phone) <> ''),
  constraint contacts_version_positive check (version > 0),
  constraint contacts_org_id_unique unique (organization_id, id),
  constraint contacts_client_fk foreign key (organization_id, client_id)
    references app.clients (organization_id, id) on delete restrict
);

create table app.client_locations (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  client_id bigint not null,
  address_line_1 text not null,
  city text not null,
  region text not null,
  postal_code text not null,
  country_code text not null default 'US',
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint client_locations_address_not_blank check (btrim(address_line_1) <> ''),
  constraint client_locations_city_not_blank check (btrim(city) <> ''),
  constraint client_locations_region_not_blank check (btrim(region) <> ''),
  constraint client_locations_postal_not_blank check (btrim(postal_code) <> ''),
  constraint client_locations_country_check check (country_code = 'US'),
  constraint client_locations_latitude_check check (
    latitude is null or latitude between -90 and 90
  ),
  constraint client_locations_longitude_check check (
    longitude is null or longitude between -180 and 180
  ),
  constraint client_locations_coordinates_together check (
    (latitude is null) = (longitude is null)
  ),
  constraint client_locations_version_positive check (version > 0),
  constraint client_locations_org_id_unique unique (organization_id, id),
  constraint client_locations_client_fk foreign key (organization_id, client_id)
    references app.clients (organization_id, id) on delete restrict
);

create table app.projects (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  client_id bigint not null,
  name text not null,
  notes text not null default '',
  origin text not null,
  external_import_ref text,
  current_milestone text not null default 'details_complete',
  created_by_user_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint projects_name_not_blank check (btrim(name) <> ''),
  constraint projects_origin_check check (
    origin in ('MANUAL', 'OPPORTUNITY_CONVERSION', 'CRM_IMPORT')
  ),
  constraint projects_external_import_check check (
    (origin = 'CRM_IMPORT' and btrim(coalesce(external_import_ref, '')) <> '')
    or (origin <> 'CRM_IMPORT' and external_import_ref is null)
  ),
  constraint projects_milestone_check check (
    current_milestone in (
      'details_complete',
      'codes_ready',
      'survey_complete',
      'concept_selected',
      'pricing_frozen',
      'proposal_published',
      'agreement_executed',
      'handoff_released'
    )
  ),
  constraint projects_version_positive check (version > 0),
  constraint projects_org_id_unique unique (organization_id, id),
  constraint projects_client_fk foreign key (organization_id, client_id)
    references app.clients (organization_id, id) on delete restrict,
  constraint projects_creator_membership_fk foreign key (
    organization_id,
    created_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.project_sites (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  client_location_id bigint not null,
  label text not null default 'Project location',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_sites_label_not_blank check (btrim(label) <> ''),
  constraint project_sites_org_id_unique unique (organization_id, id),
  constraint project_sites_project_unique unique (organization_id, project_id),
  constraint project_sites_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_sites_location_fk foreign key (organization_id, client_location_id)
    references app.client_locations (organization_id, id) on delete restrict
);

create table app.project_contacts (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  contact_id bigint not null,
  role text not null,
  added_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint project_contacts_role_check check (role in ('PRIMARY', 'ADDITIONAL')),
  constraint project_contacts_removed_check check (
    removed_at is null or removed_at >= added_at
  ),
  constraint project_contacts_org_id_unique unique (organization_id, id),
  constraint project_contacts_project_contact_unique unique (
    organization_id,
    project_id,
    contact_id
  ),
  constraint project_contacts_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_contacts_contact_fk foreign key (organization_id, contact_id)
    references app.contacts (organization_id, id) on delete restrict
);

create unique index project_primary_contact_active_unique
on app.project_contacts (organization_id, project_id)
where role = 'PRIMARY' and removed_at is null;

create table app.project_opportunity_links (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  opportunity_id bigint not null,
  link_role text not null,
  linked_by_user_id uuid not null,
  linked_at timestamptz not null default now(),
  unlinked_by_user_id uuid,
  unlinked_at timestamptz,
  constraint project_opportunity_links_role_check check (
    link_role in ('ORIGIN', 'RELATED')
  ),
  constraint project_opportunity_links_unlink_check check (
    (unlinked_at is null and unlinked_by_user_id is null)
    or (unlinked_at is not null and unlinked_by_user_id is not null and unlinked_at >= linked_at)
  ),
  constraint project_opportunity_links_org_id_unique unique (organization_id, id),
  constraint project_opportunity_links_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_opportunity_links_opportunity_fk foreign key (
    organization_id,
    opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint project_opportunity_links_linker_fk foreign key (
    organization_id,
    linked_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint project_opportunity_links_unlinker_fk foreign key (
    organization_id,
    unlinked_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create unique index project_origin_opportunity_active_unique
on app.project_opportunity_links (organization_id, opportunity_id)
where link_role = 'ORIGIN' and unlinked_at is null;

create unique index project_origin_project_active_unique
on app.project_opportunity_links (organization_id, project_id)
where link_role = 'ORIGIN' and unlinked_at is null;

create unique index project_related_opportunity_active_unique
on app.project_opportunity_links (organization_id, project_id, opportunity_id)
where link_role = 'RELATED' and unlinked_at is null;

create table app.project_stage_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  milestone text not null,
  actor_user_id uuid not null,
  trace_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  constraint project_stage_events_milestone_check check (
    milestone in (
      'details_complete',
      'codes_ready',
      'survey_complete',
      'concept_selected',
      'pricing_frozen',
      'proposal_published',
      'agreement_executed',
      'handoff_released'
    )
  ),
  constraint project_stage_events_trace_not_blank check (btrim(trace_id) <> ''),
  constraint project_stage_events_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint project_stage_events_org_id_unique unique (organization_id, id),
  constraint project_stage_events_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_stage_events_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create index project_stage_events_project_order_idx
on app.project_stage_events (organization_id, project_id, occurred_at, id);

create table app.project_maps (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  client_map_id text not null,
  map_type text not null,
  label text not null,
  asset_hash text,
  created_at timestamptz not null default now(),
  constraint project_maps_client_id_not_blank check (btrim(client_map_id) <> ''),
  constraint project_maps_type_check check (
    map_type in ('SATELLITE', 'FLOOR_PLAN', 'INTERIOR')
  ),
  constraint project_maps_label_not_blank check (btrim(label) <> ''),
  constraint project_maps_asset_hash_not_blank check (
    asset_hash is null or btrim(asset_hash) <> ''
  ),
  constraint project_maps_org_id_unique unique (organization_id, id),
  constraint project_maps_org_project_id_unique unique (organization_id, project_id, id),
  constraint project_maps_project_client_unique unique (
    organization_id,
    project_id,
    client_map_id
  ),
  constraint project_maps_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict
);

create table signage.project_surveyors (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  surveyor_user_id uuid not null,
  assigned_by_user_id uuid not null,
  assigned_at timestamptz not null default now(),
  removed_by_user_id uuid,
  removed_at timestamptz,
  constraint project_surveyors_removed_check check (
    (removed_at is null and removed_by_user_id is null)
    or (removed_at is not null and removed_by_user_id is not null and removed_at >= assigned_at)
  ),
  constraint project_surveyors_org_id_unique unique (organization_id, id),
  constraint project_surveyors_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_surveyors_surveyor_fk foreign key (
    organization_id,
    surveyor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint project_surveyors_assigner_fk foreign key (
    organization_id,
    assigned_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint project_surveyors_remover_fk foreign key (
    organization_id,
    removed_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create unique index project_surveyors_active_unique
on signage.project_surveyors (organization_id, project_id, surveyor_user_id)
where removed_at is null;

create table signage.signs (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  client_sign_id text not null,
  name text not null,
  color text not null,
  pin_shape text not null,
  border boolean not null,
  pin_label text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint signs_client_id_not_blank check (btrim(client_sign_id) <> ''),
  constraint signs_name_not_blank check (btrim(name) <> ''),
  constraint signs_color_check check (color ~ '^#[0-9A-F]{6}$'),
  constraint signs_pin_shape_check check (pin_shape in ('MONUMENT', 'WALL', 'PYLON')),
  constraint signs_pin_label_check check (char_length(pin_label) between 1 and 3),
  constraint signs_org_id_unique unique (organization_id, id),
  constraint signs_org_project_id_unique unique (organization_id, project_id, id),
  constraint signs_project_client_unique unique (
    organization_id,
    project_id,
    client_sign_id
  ),
  constraint signs_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict
);

create table signage.sign_map_pins (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  map_id bigint not null,
  x numeric(8, 7) not null,
  y numeric(8, 7) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sign_map_pins_coordinates_check check (x >= 0 and x <= 1 and y >= 0 and y <= 1),
  constraint sign_map_pins_org_id_unique unique (organization_id, id),
  constraint sign_map_pins_sign_map_unique unique (organization_id, sign_id, map_id),
  constraint sign_map_pins_sign_fk foreign key (organization_id, project_id, sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint sign_map_pins_map_fk foreign key (organization_id, project_id, map_id)
    references app.project_maps (organization_id, project_id, id) on delete restrict
);

create table private.project_audit_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  actor_user_id uuid not null,
  action text not null,
  before_state jsonb,
  after_state jsonb not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint project_audit_events_action_not_blank check (btrim(action) <> ''),
  constraint project_audit_events_after_object check (jsonb_typeof(after_state) = 'object'),
  constraint project_audit_events_before_object check (
    before_state is null or jsonb_typeof(before_state) = 'object'
  ),
  constraint project_audit_events_trace_not_blank check (btrim(trace_id) <> ''),
  constraint project_audit_events_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict,
  constraint project_audit_events_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table private.project_outbox_messages (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  topic text not null,
  payload jsonb not null,
  trace_id text not null,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint project_outbox_topic_not_blank check (btrim(topic) <> ''),
  constraint project_outbox_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint project_outbox_trace_not_blank check (btrim(trace_id) <> ''),
  constraint project_outbox_attempts_bounded check (attempts between 0 and 3),
  constraint project_outbox_project_fk foreign key (organization_id, project_id)
    references app.projects (organization_id, id) on delete restrict
);

create index project_outbox_pending_idx
on private.project_outbox_messages (available_at, id)
where published_at is null and attempts < 3;

create function private.reject_project_event_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '55000', message = 'PROJECT_EVENT_APPEND_ONLY';
end;
$$;

revoke all on function private.reject_project_event_mutation()
from public, anon, authenticated;

create trigger project_stage_events_append_only
before update or delete on app.project_stage_events
for each row execute function private.reject_project_event_mutation();

create trigger project_audit_events_append_only
before update or delete on private.project_audit_events
for each row execute function private.reject_project_event_mutation();

create trigger projects_active_creator
before insert or update of organization_id, created_by_user_id on app.projects
for each row execute function private.enforce_active_membership_reference('created_by_user_id');

create trigger project_links_active_linker
before insert or update of organization_id, linked_by_user_id on app.project_opportunity_links
for each row execute function private.enforce_active_membership_reference('linked_by_user_id');

create trigger project_links_active_unlinker
before insert or update of organization_id, unlinked_by_user_id on app.project_opportunity_links
for each row execute function private.enforce_active_membership_reference('unlinked_by_user_id');

create trigger project_stage_events_active_actor
before insert or update of organization_id, actor_user_id on app.project_stage_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create trigger project_surveyors_active_surveyor
before insert or update of organization_id, surveyor_user_id on signage.project_surveyors
for each row execute function private.enforce_active_membership_reference('surveyor_user_id');

create trigger project_surveyors_active_assigner
before insert or update of organization_id, assigned_by_user_id on signage.project_surveyors
for each row execute function private.enforce_active_membership_reference('assigned_by_user_id');

create trigger project_surveyors_active_remover
before insert or update of organization_id, removed_by_user_id on signage.project_surveyors
for each row execute function private.enforce_active_membership_reference('removed_by_user_id');

create trigger project_audit_events_active_actor
before insert or update of organization_id, actor_user_id on private.project_audit_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

alter table app.clients enable row level security;
alter table app.clients force row level security;
alter table app.contacts enable row level security;
alter table app.contacts force row level security;
alter table app.client_locations enable row level security;
alter table app.client_locations force row level security;
alter table app.projects enable row level security;
alter table app.projects force row level security;
alter table app.project_sites enable row level security;
alter table app.project_sites force row level security;
alter table app.project_contacts enable row level security;
alter table app.project_contacts force row level security;
alter table app.project_opportunity_links enable row level security;
alter table app.project_opportunity_links force row level security;
alter table app.project_stage_events enable row level security;
alter table app.project_stage_events force row level security;
alter table app.project_maps enable row level security;
alter table app.project_maps force row level security;
alter table signage.project_surveyors enable row level security;
alter table signage.project_surveyors force row level security;
alter table signage.signs enable row level security;
alter table signage.signs force row level security;
alter table signage.sign_map_pins enable row level security;
alter table signage.sign_map_pins force row level security;
alter table private.project_audit_events enable row level security;
alter table private.project_audit_events force row level security;
alter table private.project_outbox_messages enable row level security;
alter table private.project_outbox_messages force row level security;

create policy clients_select on app.clients for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy contacts_select on app.contacts for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy client_locations_select on app.client_locations for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy projects_select on app.projects for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_sites_select on app.project_sites for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_contacts_select on app.project_contacts for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_opportunity_links_select on app.project_opportunity_links for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_stage_events_select on app.project_stage_events for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_maps_select on app.project_maps for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy project_surveyors_select on signage.project_surveyors for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy signs_select on signage.signs for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy sign_map_pins_select on signage.sign_map_pins for select to authenticated
using ((select private.has_active_membership(organization_id)));

-- source: supabase/schemas/32_project_commands.sql
create table private.idempotency_keys (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  command_scope text not null,
  idempotency_key text not null,
  command_hash text not null,
  actor_user_id uuid not null,
  result_project_id bigint not null,
  result_payload jsonb not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint idempotency_keys_scope_not_blank check (btrim(command_scope) <> ''),
  constraint idempotency_keys_key_not_blank check (btrim(idempotency_key) <> ''),
  constraint idempotency_keys_hash_not_blank check (btrim(command_hash) <> ''),
  constraint idempotency_keys_result_object check (jsonb_typeof(result_payload) = 'object'),
  constraint idempotency_keys_trace_not_blank check (btrim(trace_id) <> ''),
  constraint idempotency_keys_command_unique unique (
    organization_id,
    command_scope,
    idempotency_key
  ),
  constraint idempotency_keys_project_fk foreign key (
    organization_id,
    result_project_id
  ) references app.projects (organization_id, id) on delete restrict,
  constraint idempotency_keys_actor_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

alter table private.idempotency_keys enable row level security;
alter table private.idempotency_keys force row level security;

create trigger idempotency_keys_active_actor
before insert or update of organization_id, actor_user_id on private.idempotency_keys
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create function private.authenticated_create_project(p_command jsonb)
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

create function private.authenticated_link_project_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  opportunity_id bigint,
  resulting_version bigint,
  replayed boolean,
  actor_user_id uuid,
  occurred_at timestamptz,
  before_state jsonb,
  after_state jsonb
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
  v_occurred_at timestamptz;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id and active.status = 'active'
  order by active.organization_id limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_LINK_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':LINK_PROJECT_OPPORTUNITY:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'LINK_PROJECT_OPPORTUNITY'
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
      (v_stored.result_payload ->> 'opportunityId')::bigint,
      (v_stored.result_payload ->> 'version')::bigint,
      true,
      v_stored.actor_user_id,
      (v_stored.result_payload ->> 'occurredAt')::timestamptz,
      v_stored.result_payload -> 'before',
      v_stored.result_payload -> 'after';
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
  if not exists (
    select 1 from app.opportunities as opportunity
    where opportunity.organization_id = v_organization_id
      and opportunity.id = p_opportunity_id
      and opportunity.stage = 'CONFIRMED'
  ) then
    raise exception using errcode = '23514', message = 'OPPORTUNITY_NOT_CONFIRMED';
  end if;

  insert into app.project_opportunity_links (
    organization_id,
    project_id,
    opportunity_id,
    link_role,
    linked_by_user_id
  ) values (
    v_organization_id,
    p_project_id,
    p_opportunity_id,
    'RELATED',
    v_actor_user_id
  );

  v_resulting_version := v_current_version + 1;
  update app.projects
  set version = v_resulting_version, updated_at = now()
  where organization_id = v_organization_id and id = p_project_id;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_organization_id, p_project_id, v_actor_user_id,
    'OPPORTUNITY_LINKED',
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false),
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true),
    p_trace_id
  )
  returning occurred_at into v_occurred_at;

  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'LINK_PROJECT_OPPORTUNITY', p_idempotency_key,
    p_command_hash, v_actor_user_id, p_project_id,
    jsonb_build_object(
      'projectId', p_project_id::text,
      'opportunityId', p_opportunity_id::text,
      'version', v_resulting_version,
      'occurredAt', v_occurred_at,
      'before', jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false),
      'after', jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true)
    ),
    p_trace_id
  );

  return query select
    p_project_id,
    p_opportunity_id,
    v_resulting_version,
    false,
    v_actor_user_id,
    v_occurred_at,
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false),
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true);
end;
$$;

create function private.authenticated_unlink_project_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  opportunity_id bigint,
  resulting_version bigint,
  replayed boolean,
  actor_user_id uuid,
  occurred_at timestamptz,
  before_state jsonb,
  after_state jsonb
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
  v_occurred_at timestamptz;
  v_link_id bigint;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id and active.status = 'active'
  order by active.organization_id limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_UNLINK_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':UNLINK_PROJECT_OPPORTUNITY:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'UNLINK_PROJECT_OPPORTUNITY'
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
      (v_stored.result_payload ->> 'opportunityId')::bigint,
      (v_stored.result_payload ->> 'version')::bigint,
      true,
      v_stored.actor_user_id,
      (v_stored.result_payload ->> 'occurredAt')::timestamptz,
      v_stored.result_payload -> 'before',
      v_stored.result_payload -> 'after';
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

  select link.id into v_link_id
  from app.project_opportunity_links as link
  where link.organization_id = v_organization_id
    and link.project_id = p_project_id
    and link.opportunity_id = p_opportunity_id
    and link.link_role = 'RELATED'
    and link.unlinked_at is null
  for update;
  if v_link_id is null then
    raise exception using errcode = 'P0002', message = 'PROJECT_OPPORTUNITY_LINK_NOT_FOUND';
  end if;

  update app.project_opportunity_links
  set unlinked_by_user_id = v_actor_user_id, unlinked_at = now()
  where organization_id = v_organization_id and id = v_link_id;

  v_resulting_version := v_current_version + 1;
  update app.projects
  set version = v_resulting_version, updated_at = now()
  where organization_id = v_organization_id and id = p_project_id;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_organization_id, p_project_id, v_actor_user_id,
    'OPPORTUNITY_UNLINKED',
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true),
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false),
    p_trace_id
  )
  returning occurred_at into v_occurred_at;

  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'UNLINK_PROJECT_OPPORTUNITY', p_idempotency_key,
    p_command_hash, v_actor_user_id, p_project_id,
    jsonb_build_object(
      'projectId', p_project_id::text,
      'opportunityId', p_opportunity_id::text,
      'version', v_resulting_version,
      'occurredAt', v_occurred_at,
      'before', jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true),
      'after', jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false)
    ),
    p_trace_id
  );

  return query select
    p_project_id,
    p_opportunity_id,
    v_resulting_version,
    false,
    v_actor_user_id,
    v_occurred_at,
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', true),
    jsonb_build_object('opportunityId', p_opportunity_id::text, 'linked', false);
end;
$$;

create function api.create_project(p_command jsonb)
returns table (project_id bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_create_project(p_command);
$$;

create function api.link_project_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  opportunity_id bigint,
  resulting_version bigint,
  replayed boolean,
  actor_user_id uuid,
  occurred_at timestamptz,
  before_state jsonb,
  after_state jsonb
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_link_project_opportunity(
    p_project_id,
    p_opportunity_id,
    p_expected_version,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

create function api.unlink_project_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  opportunity_id bigint,
  resulting_version bigint,
  replayed boolean,
  actor_user_id uuid,
  occurred_at timestamptz,
  before_state jsonb,
  after_state jsonb
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_unlink_project_opportunity(
    p_project_id,
    p_opportunity_id,
    p_expected_version,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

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

-- source: supabase/schemas/99_project_grants.sql
revoke all on all tables in schema signage from public, anon, authenticated;
revoke all on all sequences in schema signage from public, anon, authenticated;

revoke all on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps
from public, anon, authenticated;

revoke all on private.idempotency_keys,
  private.project_audit_events,
  private.project_outbox_messages
from public, anon, authenticated;

grant select, insert, update, delete
on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps,
  signage.project_surveyors,
  signage.signs,
  signage.sign_map_pins
to service_role;

grant select, insert, update, delete
on private.idempotency_keys,
  private.project_audit_events,
  private.project_outbox_messages
to service_role;

grant select
on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps,
  signage.project_surveyors,
  signage.signs,
  signage.sign_map_pins
to authenticated;

grant usage, select on all sequences in schema signage to service_role;
grant usage, select on all sequences in schema app to service_role;
grant usage, select on all sequences in schema private to service_role;

revoke all on function private.authenticated_create_project(jsonb)
from public, anon, service_role;
revoke all on function private.authenticated_link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function private.authenticated_unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;

grant execute on function private.authenticated_create_project(jsonb)
to authenticated;
grant execute on function private.authenticated_link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function private.authenticated_unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;

revoke all on function api.create_project(jsonb)
from public, anon, service_role;
revoke all on function api.link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function api.unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function api.projects_page(uuid, integer, timestamptz, bigint)
from public, anon, service_role;
revoke all on function api.project_workspace(uuid, bigint)
from public, anon, service_role;

grant execute on function api.create_project(jsonb)
to authenticated;
grant execute on function api.link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function api.unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function api.projects_page(uuid, integer, timestamptz, bigint)
to authenticated;
grant execute on function api.project_workspace(uuid, bigint)
to authenticated;

alter default privileges in schema signage revoke all on tables
from public, anon, authenticated;
alter default privileges in schema signage revoke all on sequences
from public, anon, authenticated;
