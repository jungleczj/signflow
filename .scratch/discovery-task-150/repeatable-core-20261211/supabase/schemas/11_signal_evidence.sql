create table private.raw_source_snapshots (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_definition_id bigint not null,
  source_key text not null,
  source_record_id text not null,
  source_url text not null,
  observed_at timestamptz not null,
  raw_hash text not null,
  license_decision text not null,
  license_url text,
  response_headers jsonb not null default '{}'::jsonb,
  raw_payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint raw_source_snapshots_source_key_not_blank check (btrim(source_key) <> ''),
  constraint raw_source_snapshots_record_id_not_blank check (btrim(source_record_id) <> ''),
  constraint raw_source_snapshots_source_url_https check (source_url ~ '^https://'),
  constraint raw_source_snapshots_hash_not_blank check (btrim(raw_hash) <> ''),
  constraint raw_source_snapshots_license_decision_check check (
    license_decision in ('PUBLIC_DOMAIN', 'APPROVED', 'DISABLED')
  ),
  constraint raw_source_snapshots_org_id_unique unique (organization_id, id),
  constraint raw_source_snapshots_projection_unique unique (
    organization_id,
    id,
    source_key,
    source_record_id,
    source_url,
    observed_at,
    raw_hash,
    license_decision
  ),
  constraint raw_source_snapshots_source_fact_unique unique (
    organization_id,
    source_key,
    source_record_id,
    raw_hash
  ),
  constraint raw_source_snapshots_source_definition_fk foreign key (
    organization_id,
    source_definition_id
  ) references app.source_definitions (organization_id, id) on delete restrict
);

create index raw_source_snapshots_definition_observed_idx
on private.raw_source_snapshots (
  organization_id,
  source_definition_id,
  observed_at desc
);

create or replace function private.reject_raw_snapshot_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'RAW_SOURCE_SNAPSHOT_IMMUTABLE';
end;
$$;

revoke all on function private.reject_raw_snapshot_mutation() from public, anon, authenticated;

create trigger raw_source_snapshots_immutable
before update or delete on private.raw_source_snapshots
for each row execute function private.reject_raw_snapshot_mutation();

alter table private.raw_source_snapshots enable row level security;
alter table private.raw_source_snapshots force row level security;

create table app.signals (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  raw_snapshot_id bigint not null,
  source_key text not null,
  source_record_id text not null,
  source_url text not null,
  observed_at timestamptz not null,
  effective_at timestamptz,
  raw_hash text not null,
  license_decision text not null,
  signal_type text not null,
  business_name text,
  address_line_1 text,
  city text,
  state text,
  postal_code text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  location extensions.geography(point, 4326),
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint signals_source_key_not_blank check (btrim(source_key) <> ''),
  constraint signals_record_id_not_blank check (btrim(source_record_id) <> ''),
  constraint signals_source_url_https check (source_url ~ '^https://'),
  constraint signals_hash_not_blank check (btrim(raw_hash) <> ''),
  constraint signals_license_decision_check check (
    license_decision in ('PUBLIC_DOMAIN', 'APPROVED')
  ),
  constraint signals_type_not_blank check (btrim(signal_type) <> ''),
  constraint signals_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint signals_longitude_range check (longitude is null or longitude between -180 and 180),
  constraint signals_coordinates_pair check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null)
  ),
  constraint signals_org_id_unique unique (organization_id, id),
  constraint signals_source_fact_unique unique (
    organization_id,
    source_key,
    source_record_id,
    raw_hash
  ),
  constraint signals_raw_snapshot_fk foreign key (
    organization_id,
    raw_snapshot_id,
    source_key,
    source_record_id,
    source_url,
    observed_at,
    raw_hash,
    license_decision
  ) references private.raw_source_snapshots (
    organization_id,
    id,
    source_key,
    source_record_id,
    source_url,
    observed_at,
    raw_hash,
    license_decision
  ) on delete restrict
);

create index signals_org_observed_idx
on app.signals (organization_id, observed_at desc, id desc);

create index signals_org_raw_snapshot_idx
on app.signals (organization_id, raw_snapshot_id);

create index signals_location_gist_idx
on app.signals using gist (location);

alter table app.signals enable row level security;
alter table app.signals force row level security;

create policy signals_select
on app.signals
for select
to authenticated
using ((select private.has_active_membership(organization_id)));
