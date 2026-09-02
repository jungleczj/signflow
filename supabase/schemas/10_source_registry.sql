create table app.source_definitions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_key text not null,
  provider text not null,
  endpoint_url text not null,
  dataset_id text,
  license_decision text not null,
  license_url text,
  status text not null default 'disabled',
  refresh_interval_minutes integer not null default 1440,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint source_definitions_source_key_not_blank check (btrim(source_key) <> ''),
  constraint source_definitions_provider_not_blank check (btrim(provider) <> ''),
  constraint source_definitions_endpoint_https check (endpoint_url ~ '^https://'),
  constraint source_definitions_license_decision_check check (
    license_decision in ('PUBLIC_DOMAIN', 'APPROVED', 'DISABLED')
  ),
  constraint source_definitions_status_check check (
    status in ('enabled', 'disabled', 'quarantined')
  ),
  constraint source_definitions_refresh_positive check (refresh_interval_minutes > 0),
  constraint source_definitions_version_positive check (version > 0),
  constraint source_definitions_org_id_unique unique (organization_id, id),
  constraint source_definitions_org_key_unique unique (organization_id, source_key)
);

create index source_definitions_org_status_idx
on app.source_definitions (organization_id, status, source_key);

alter table app.source_definitions enable row level security;
alter table app.source_definitions force row level security;

create policy source_definitions_select
on app.source_definitions
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create policy source_definitions_insert
on app.source_definitions
for insert
to authenticated
with check (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);

create policy source_definitions_update
on app.source_definitions
for update
to authenticated
using (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
)
with check (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);

create policy source_definitions_delete
on app.source_definitions
for delete
to authenticated
using (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);
