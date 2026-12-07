-- source: supabase/schemas/149_discovery_source_contacts.sql
-- Public-source intelligence/reference archive, NOT tenant CRM or outreach state.
-- Never expose through the Data API. Tenant adoption continues through existing
-- organization/actor/idempotency application contracts; no client/project created.
create table private.discovery_regions (
  id bigint generated always as identity primary key,
  region_key text not null unique,
  parent_id bigint references private.discovery_regions (id) on delete restrict,
  region_type text not null check (region_type in ('COUNTRY','STATE','CITY','COUNTY')),
  state_code text check (state_code is null or state_code ~ '^[A-Z]{2}$'),
  name text not null,
  official_url text not null check (official_url ~ '^https://'),
  coverage_status text not null default 'UNASSESSED'
    check (coverage_status in ('UNASSESSED','PARTIAL','VERIFIED_SCOPE','UNAVAILABLE')),
  coverage_notes text,
  checked_at timestamptz,
  actor_key text not null,
  created_at timestamptz not null default now()
);
create index discovery_regions_parent_idx on private.discovery_regions (parent_id);

create table private.discovery_source_catalog (
  id bigint generated always as identity primary key,
  source_key text not null,
  source_version integer not null check (source_version > 0),
  source_kind text not null check (source_kind in ('APPLICATION','SIGN_APPLICATION','ISSUED_PERMIT','IDENTITY','CONTACT','CATALOG','PUBLIC_SEARCH')),
  channel_key text,
  provider_platform text not null,
  name text not null,
  source_url text not null check (source_url ~ '^https://'),
  api_endpoint text check (api_endpoint is null or api_endpoint ~ '^https://'),
  access_method text not null,
  publication_stage text not null,
  update_frequency text,
  verification text not null check (verification in ('UNVERIFIED','URL_ONLY','VERIFIED_CONTENT','SAMPLE_READ')),
  status text not null default 'DISCOVERED' check (status in ('DISCOVERED','VERIFIED','ACTIVE','PAUSED','REJECTED')),
  permission_status text not null default 'REVIEW_REQUIRED' check (permission_status in ('REVIEW_REQUIRED','PUBLIC_READ','APPROVED','NOT_ALLOWED')),
  permission_url text check (permission_url is null or permission_url ~ '^https://'),
  sample_readable boolean not null default false,
  early_lead_ready boolean not null default false,
  limitations text,
  configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(configuration) = 'object'),
  checked_at timestamptz,
  actor_key text not null,
  created_at timestamptz not null default now(),
  unique (source_key, source_version),
  check (not early_lead_ready or (status = 'ACTIVE' and permission_status in ('PUBLIC_READ','APPROVED') and source_kind = 'APPLICATION' and verification = 'SAMPLE_READ')),
  check (status <> 'ACTIVE' or (permission_status in ('PUBLIC_READ','APPROVED') and permission_url is not null))
);
create index discovery_source_channel_idx on private.discovery_source_catalog (channel_key, status);
create trigger discovery_source_versions_immutable
before update or delete on private.discovery_source_catalog
for each row execute function private.reject_raw_snapshot_mutation();

create table private.discovery_region_source_routes (
  id bigint generated always as identity primary key,
  region_id bigint not null references private.discovery_regions (id) on delete restrict,
  source_id bigint not null references private.discovery_source_catalog (id) on delete restrict,
  purpose text not null check (purpose in ('DISCOVER','SIGN_EXCLUSION','IDENTITY','CONTACT','DIRECTORY')),
  priority integer not null check (priority >= 0),
  coverage_scope text not null,
  actor_key text not null,
  created_at timestamptz not null default now(),
  unique (region_id, source_id, purpose)
);
create index discovery_routes_source_idx on private.discovery_region_source_routes (source_id);

create table private.discovery_field_mappings (
  id bigint generated always as identity primary key,
  source_id bigint not null references private.discovery_source_catalog (id) on delete restrict,
  source_field text not null,
  canonical_field text not null,
  data_type text not null,
  semantics text not null,
  actor_key text not null,
  created_at timestamptz not null default now(),
  unique (source_id, source_field)
);

create table private.discovery_records (
  id bigint generated always as identity primary key,
  source_id bigint not null references private.discovery_source_catalog (id) on delete restrict,
  source_record_id text not null,
  source_url text not null check (source_url ~ '^https://'),
  observed_at timestamptz not null,
  raw_hash text not null check (raw_hash ~ '^sha256:[a-f0-9]{64}$'),
  permission_status text not null check (permission_status in ('PUBLIC_READ','APPROVED')),
  permission_url text not null check (permission_url ~ '^https://'),
  applied_on date,
  issued_on date,
  source_status text,
  address text,
  unit text,
  city text,
  state_code text,
  postal_code text,
  source_time_text text,
  raw_payload jsonb not null,
  actor_key text not null,
  created_at timestamptz not null default now(),
  unique (source_id, source_record_id, raw_hash)
);
create index discovery_records_address_idx on private.discovery_records (state_code, city, address, unit);
create index discovery_records_observed_idx on private.discovery_records (source_id, observed_at desc, id desc);
create trigger discovery_records_immutable
before update or delete on private.discovery_records
for each row execute function private.reject_raw_snapshot_mutation();

create table private.discovery_leads (
  id bigint generated always as identity primary key,
  lead_key text not null unique,
  region_id bigint not null references private.discovery_regions (id) on delete restrict,
  renovation_record_id bigint not null references private.discovery_records (id) on delete restrict,
  business_name text,
  entity_name text,
  identity_record_id bigint references private.discovery_records (id) on delete restrict,
  identity_status text not null default 'UNKNOWN' check (identity_status in ('UNKNOWN','CANDIDATE','VERIFIED','CONFLICT')),
  address text not null,
  unit text,
  planned_use text not null,
  applied_on date not null,
  sign_check_status text not null default 'NOT_CHECKED' check (sign_check_status in ('NOT_CHECKED','NO_MATCH_IN_SCOPE','MATCH_FOUND','AMBIGUOUS','SOURCE_UNAVAILABLE')),
  sign_checked_at timestamptz,
  sign_check_evidence jsonb not null default '{}'::jsonb,
  supplier_selection text not null default 'UNKNOWN' check (supplier_selection in ('UNKNOWN','OPEN_CONFIRMED','SELECTED_CONFIRMED')),
  supplier_record_id bigint references private.discovery_records (id) on delete restrict,
  qualification_version text not null,
  actor_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (identity_status <> 'VERIFIED' or identity_record_id is not null),
  check (sign_check_status = 'NOT_CHECKED' or sign_checked_at is not null),
  check (supplier_selection = 'UNKNOWN' or supplier_record_id is not null)
);
create index discovery_leads_region_date_idx on private.discovery_leads (region_id, applied_on desc, id desc);
create index discovery_leads_renovation_idx on private.discovery_leads (renovation_record_id);
create index discovery_leads_identity_idx on private.discovery_leads (identity_record_id);
create index discovery_leads_supplier_idx on private.discovery_leads (supplier_record_id);

create table private.discovery_contact_candidates (
  id bigint generated always as identity primary key,
  candidate_key text not null unique,
  lead_id bigint not null references private.discovery_leads (id) on delete restrict,
  candidate_kind text not null check (candidate_kind in ('PERSON','BUSINESS_CHANNEL')),
  display_name text,
  business_name text,
  role_label text,
  channel text not null check (channel in ('PHONE','EMAIL','WEBSITE','FACEBOOK','INSTAGRAM','LINKEDIN','WHATSAPP','OTHER')),
  contact_value text not null,
  identity_status text not null default 'UNKNOWN' check (identity_status in ('UNKNOWN','CANDIDATE','VERIFIED','CONFLICT')),
  identity_record_id bigint references private.discovery_records (id) on delete restrict,
  authority_status text not null default 'UNKNOWN' check (authority_status in ('UNKNOWN','CONFIRMED','DENIED')),
  authority_record_id bigint references private.discovery_records (id) on delete restrict,
  buyer_authority text not null default 'UNKNOWN' check (buyer_authority in ('UNKNOWN','CONFIRMED','DENIED')),
  reachability text not null default 'UNKNOWN' check (reachability in ('UNKNOWN','VERIFIED','UNREACHABLE')),
  reachability_record_id bigint references private.discovery_records (id) on delete restrict,
  confidence_level text not null default 'CANDIDATE' check (confidence_level in ('CANDIDATE','CORROBORATED','VERIFIED_IDENTITY_CHANNEL','REJECTED')),
  permission_status text not null check (permission_status in ('PUBLIC_BUSINESS','REVIEW_REQUIRED','NOT_ALLOWED')),
  suppression_status text not null default 'UNASSESSED' check (suppression_status in ('UNASSESSED','CLEAR','SUPPRESSED')),
  actor_key text not null,
  created_at timestamptz not null default now(),
  check (identity_status <> 'VERIFIED' or identity_record_id is not null),
  check (authority_status <> 'CONFIRMED' or authority_record_id is not null),
  check (buyer_authority = authority_status),
  check (reachability <> 'VERIFIED' or reachability_record_id is not null),
  check (confidence_level <> 'VERIFIED_IDENTITY_CHANNEL' or (identity_status = 'VERIFIED' and permission_status = 'PUBLIC_BUSINESS'))
);
create index discovery_candidates_lead_idx on private.discovery_contact_candidates (lead_id);
create index discovery_candidates_identity_idx on private.discovery_contact_candidates (identity_record_id);
create index discovery_candidates_authority_idx on private.discovery_contact_candidates (authority_record_id);
create index discovery_candidates_reachability_idx on private.discovery_contact_candidates (reachability_record_id);

create table private.discovery_contact_evidence (
  id bigint generated always as identity primary key,
  candidate_id bigint not null references private.discovery_contact_candidates (id) on delete restrict,
  record_id bigint not null references private.discovery_records (id) on delete restrict,
  claim_type text not null check (claim_type in ('IDENTITY','STORE_MATCH','ROLE','CONTACT_VALUE','BUYER_AUTHORITY','REACHABILITY','CONFLICT')),
  first_party boolean not null,
  independence_key text not null,
  rationale text not null,
  actor_key text not null,
  created_at timestamptz not null default now(),
  unique (candidate_id, record_id, claim_type)
);
create index discovery_contact_evidence_record_idx on private.discovery_contact_evidence (record_id);

create table private.discovery_contact_searches (
  id bigint generated always as identity primary key,
  search_key text not null unique,
  lead_id bigint not null references private.discovery_leads (id) on delete restrict,
  source_id bigint not null references private.discovery_source_catalog (id) on delete restrict,
  outcome text not null check (outcome in ('NOT_RUN','FOUND','NOT_FOUND','UNAVAILABLE','NOT_ALLOWED','AMBIGUOUS')),
  checked_at timestamptz,
  evidence_record_id bigint references private.discovery_records (id) on delete restrict,
  result_count integer check (result_count is null or result_count >= 0),
  notes text,
  actor_key text not null,
  created_at timestamptz not null default now(),
  check ((outcome = 'NOT_RUN' and checked_at is null and result_count is null) or (outcome <> 'NOT_RUN' and checked_at is not null)),
  check (outcome <> 'FOUND' or (evidence_record_id is not null and result_count > 0))
);
create index discovery_searches_lead_source_idx on private.discovery_contact_searches (lead_id, source_id, checked_at desc);
create index discovery_searches_source_idx on private.discovery_contact_searches (source_id);
create index discovery_searches_evidence_idx on private.discovery_contact_searches (evidence_record_id);

-- Default-deny even if a future API exposes private by mistake. No tenant is
-- fabricated for shared government/reference records. Service writes only.
alter table private.discovery_regions enable row level security;
alter table private.discovery_regions force row level security;
alter table private.discovery_source_catalog enable row level security;
alter table private.discovery_source_catalog force row level security;
alter table private.discovery_region_source_routes enable row level security;
alter table private.discovery_region_source_routes force row level security;
alter table private.discovery_field_mappings enable row level security;
alter table private.discovery_field_mappings force row level security;
alter table private.discovery_records enable row level security;
alter table private.discovery_records force row level security;
alter table private.discovery_leads enable row level security;
alter table private.discovery_leads force row level security;
alter table private.discovery_contact_candidates enable row level security;
alter table private.discovery_contact_candidates force row level security;
alter table private.discovery_contact_evidence enable row level security;
alter table private.discovery_contact_evidence force row level security;
alter table private.discovery_contact_searches enable row level security;
alter table private.discovery_contact_searches force row level security;

revoke all on table private.discovery_regions, private.discovery_source_catalog,
  private.discovery_region_source_routes, private.discovery_field_mappings,
  private.discovery_records, private.discovery_leads, private.discovery_contact_candidates,
  private.discovery_contact_evidence, private.discovery_contact_searches
  from public, anon, authenticated;
grant select, insert on table private.discovery_source_catalog, private.discovery_records,
  private.discovery_contact_evidence, private.discovery_contact_searches to service_role;
grant select, insert, update on table private.discovery_regions, private.discovery_region_source_routes,
  private.discovery_field_mappings, private.discovery_leads, private.discovery_contact_candidates to service_role;
grant usage, select on sequence private.discovery_regions_id_seq, private.discovery_source_catalog_id_seq,
  private.discovery_region_source_routes_id_seq, private.discovery_field_mappings_id_seq,
  private.discovery_records_id_seq, private.discovery_leads_id_seq, private.discovery_contact_candidates_id_seq,
  private.discovery_contact_evidence_id_seq, private.discovery_contact_searches_id_seq to service_role;

create view private.discovery_region_channel_results with (security_invoker = true) as
with latest as (
  select distinct on (lead_id, source_id) lead_id, source_id, outcome
  from private.discovery_contact_searches
  order by lead_id, source_id, checked_at desc nulls last, id desc
)
select l.region_id, s.channel_key,
  count(*) filter (where q.outcome <> 'NOT_RUN') as checked_leads,
  count(*) filter (where q.outcome = 'FOUND') as found_leads,
  count(*) filter (where q.outcome in ('UNAVAILABLE','NOT_ALLOWED')) as unavailable_leads
from latest q
join private.discovery_leads l on l.id = q.lead_id
join private.discovery_source_catalog s on s.id = q.source_id
where s.channel_key is not null
group by l.region_id, s.channel_key;
revoke all on private.discovery_region_channel_results from public, anon, authenticated;
grant select on private.discovery_region_channel_results to service_role;
