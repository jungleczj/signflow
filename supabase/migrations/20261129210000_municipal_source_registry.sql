-- source: supabase/schemas/124_municipal_source_registry.sql
-- OUR DESIGN: full municipal jurisdiction inventory and reviewed source links.
-- This is shared public-law reference metadata, not tenant or permit data.
-- A row never becomes a published legal rule: three fields are archived only
-- when the cited source is both official and reachable, and stay conditional.
create table app.sign_code_municipal_jurisdictions (
  id bigint generated always as identity primary key,
  jurisdiction_key text not null,
  census_geoid text not null unique,
  city_name text not null,
  state_code text not null,
  lsad text not null,
  source_review_status text not null default 'PENDING_SOURCE',
  reviewed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sign_code_municipal_key_check check (
    jurisdiction_key ~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:GENERAL$'
    or jurisdiction_key in (
      'US:CA:FONTANA:GENERAL', 'US:CA:FONTANA:COMMERCIAL_WALL'
    )
  ),
  constraint sign_code_municipal_review_check check (
    source_review_status in (
      'PENDING_SOURCE', 'VERIFIED', 'UNREACHABLE', 'NON_OFFICIAL'
    )
  )
);

create unique index sign_code_municipal_key_geoid_idx
  on app.sign_code_municipal_jurisdictions (jurisdiction_key, census_geoid);
create index sign_code_municipal_state_idx
  on app.sign_code_municipal_jurisdictions (state_code, city_name);

create table app.sign_code_municipal_sources (
  id bigint generated always as identity primary key,
  jurisdiction_id bigint not null references app.sign_code_municipal_jurisdictions (id) on delete restrict,
  title text not null,
  url text not null,
  role text not null,
  host_class text not null,
  expected_host text not null,
  expected_markers jsonb not null default '[]'::jsonb,
  is_official boolean not null default false,
  officiality_basis text,
  is_accessible boolean not null default false,
  last_http_status integer,
  last_checked_at timestamptz,
  verification_verdict text not null default 'PENDING',
  source_sha256 text,
  reviewed_at timestamptz,
  check_for_discovery boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sign_code_municipal_source_unique unique (jurisdiction_id, url),
  constraint sign_code_municipal_role_check check (
    role in ('CODE', 'PERMIT', 'FEE', 'CHECKLIST')
  ),
  constraint sign_code_municipal_host_class_check check (
    host_class in ('GOV', 'AUTHORIZED_CODE_HOST', 'UNKNOWN')
  ),
  constraint sign_code_municipal_verdict_check check (
    verification_verdict in (
      'PENDING', 'VERIFIED', 'UNREACHABLE', 'HOST_MISMATCH', 'CONTENT_MISMATCH'
    )
  ),
  constraint sign_code_municipal_officiality_check check (
    (is_official and officiality_basis is not null)
    or (not is_official and officiality_basis is null)
  ),
  constraint sign_code_municipal_access_check check (
    not is_accessible
    or (
      last_checked_at is not null
      and last_http_status between 200 and 299
    )
  ),
  constraint sign_code_municipal_source_sha_check check (
    source_sha256 is null or source_sha256 ~ '^[0-9a-f]{64}$'
  ),
  constraint sign_code_municipal_markers_check check (
    jsonb_typeof(expected_markers) = 'array'
  )
);

create index sign_code_municipal_sources_jurisdiction_idx
  on app.sign_code_municipal_sources (jurisdiction_id);
create index sign_code_municipal_sources_verdict_idx
  on app.sign_code_municipal_sources (verification_verdict, last_checked_at desc);

alter table app.sign_code_municipal_jurisdictions enable row level security;
alter table app.sign_code_municipal_sources enable row level security;

revoke all on app.sign_code_municipal_jurisdictions,
  app.sign_code_municipal_sources from public, anon, authenticated, service_role;
revoke all on app.sign_code_municipal_jurisdictions_id_seq,
  app.sign_code_municipal_sources_id_seq from public, anon, authenticated, service_role;
grant select, insert, update on app.sign_code_municipal_jurisdictions,
  app.sign_code_municipal_sources to service_role;
grant usage, select on app.sign_code_municipal_jurisdictions_id_seq,
  app.sign_code_municipal_sources_id_seq to service_role;

create function private.read_municipal_source_registry(
  p_project_id bigint, p_jurisdiction_key text
)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_jurisdiction app.sign_code_municipal_jurisdictions%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  perform 1 from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  select jurisdiction.* into v_jurisdiction
  from app.sign_code_municipal_jurisdictions as jurisdiction
  where jurisdiction.jurisdiction_key = p_jurisdiction_key
  order by jurisdiction.id
  limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'jurisdictionKey', v_jurisdiction.jurisdiction_key,
    'cityName', v_jurisdiction.city_name,
    'stateCode', v_jurisdiction.state_code,
    'sourceReviewStatus', v_jurisdiction.source_review_status,
    'reviewedAt', v_jurisdiction.reviewed_at,
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', source.title,
        'url', source.url,
        'role', source.role,
        'hostClass', source.host_class,
        'isOfficial', source.is_official,
        'isAccessible', source.is_accessible,
        'verificationVerdict', source.verification_verdict,
        'lastCheckedAt', source.last_checked_at
      ) order by source.id)
      from app.sign_code_municipal_sources as source
      where source.jurisdiction_id = v_jurisdiction.id
    ), '[]'::jsonb)
  );
end;
$$;

create function api.read_municipal_source_registry(
  p_project_id bigint, p_jurisdiction_key text
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.read_municipal_source_registry(p_project_id, p_jurisdiction_key);
$$;

revoke all on function private.read_municipal_source_registry(bigint, text)
  from public, anon, service_role;
revoke all on function api.read_municipal_source_registry(bigint, text)
  from public, anon, service_role;
grant execute on function private.read_municipal_source_registry(bigint, text)
  to authenticated;
grant execute on function api.read_municipal_source_registry(bigint, text)
  to authenticated;
