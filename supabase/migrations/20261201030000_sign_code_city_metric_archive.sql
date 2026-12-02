-- source: supabase/schemas/138_sign_code_city_metric_archive.sql
-- OUR DESIGN: one explicit archive row per jurisdiction, with provenance.
-- STATE_FALLBACK rows keep the read-chain fallback but are not city-verified
-- metrics and must never be reported as city-collected values.
create table app.sign_code_city_metric_archive (
  jurisdiction_key text primary key,
  city_name text not null,
  state_code text not null check (state_code ~ '^[A-Z]{2}$'),
  metric_origin text not null check (
    metric_origin in ('CITY_VERIFIED', 'STATE_FALLBACK', 'NONE')
  ),
  max_area text,
  height text,
  permit text,
  area_condition text,
  height_condition text,
  permit_condition text,
  source_scope text,
  source_url text,
  snapshot_id bigint,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now()
);

create index sign_code_city_metric_archive_origin_idx
on app.sign_code_city_metric_archive (metric_origin);

create index sign_code_city_metric_archive_state_idx
on app.sign_code_city_metric_archive (state_code, metric_origin);

alter table app.sign_code_city_metric_archive enable row level security;

revoke all on app.sign_code_city_metric_archive from public, anon, authenticated, service_role;
grant select, insert, update, delete on app.sign_code_city_metric_archive to service_role;
