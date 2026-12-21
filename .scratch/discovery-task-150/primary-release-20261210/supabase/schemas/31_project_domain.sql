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
