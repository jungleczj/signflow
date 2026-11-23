-- source: supabase/schemas/108_sign_code_reference_archive.sql
-- OUR DESIGN: curated, shared public-law references. This is not project or tenant data.
-- Only a reviewed condensed result is published. New versions are inserted, never edited.
create table app.sign_code_reference_snapshots (
  id bigint generated always as identity primary key,
  jurisdiction_key text not null,
  payload jsonb not null,
  payload_sha256 text not null,
  source_sha256 text,
  reviewed_at timestamptz not null,
  next_review_at timestamptz not null,
  published_at timestamptz not null default now(),
  actor_user_id uuid not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint sign_code_snapshot_jurisdiction_check check (
    jurisdiction_key ~ '^US:[A-Z]{2}:STATE$'
    or jurisdiction_key ~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:GENERAL$'
    or jurisdiction_key in (
      'US:CA:FONTANA:COMMERCIAL_WALL', 'US:CA:FONTANA:GENERAL'
    )
  ),
  constraint sign_code_snapshot_payload_check check (
    jsonb_typeof(payload) = 'object'
    and jsonb_typeof(payload->'summary') = 'object'
    and jsonb_typeof(payload->'sources') = 'array'
    and payload ? 'status'
    and payload ? 'scope'
  ),
  constraint sign_code_snapshot_payload_sha_check check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  constraint sign_code_snapshot_source_sha_check check (
    source_sha256 is null or source_sha256 ~ '^[0-9a-f]{64}$'
  ),
  constraint sign_code_snapshot_review_window_check check (next_review_at > reviewed_at),
  constraint sign_code_snapshot_idempotency_check check (btrim(idempotency_key) <> '')
);

create unique index sign_code_reference_snapshot_key_id_idx
on app.sign_code_reference_snapshots (id, jurisdiction_key);

create index sign_code_reference_snapshots_published_idx
on app.sign_code_reference_snapshots (jurisdiction_key, published_at desc, id desc);

-- Monitoring history records source drift; it never changes the published legal summary.
create table app.sign_code_source_checks (
  id bigint generated always as identity primary key,
  jurisdiction_key text not null,
  snapshot_id bigint not null,
  checked_at timestamptz not null default now(),
  source_sha256 text,
  outcome text not null,
  actor_key text not null,
  run_key text not null unique,
  details jsonb not null default '{}'::jsonb,
  constraint sign_code_check_outcome_check check (
    outcome in ('BASELINE_MISSING', 'UNCHANGED', 'CHANGED', 'UNAVAILABLE')
  ),
  constraint sign_code_check_source_sha_check check (
    source_sha256 is null or source_sha256 ~ '^[0-9a-f]{64}$'
  ),
  constraint sign_code_check_details_check check (jsonb_typeof(details) = 'object'),
  constraint sign_code_check_actor_key_check check (btrim(actor_key) <> ''),
  constraint sign_code_check_run_key_check check (btrim(run_key) <> ''),
  constraint sign_code_check_snapshot_key_fk foreign key (snapshot_id, jurisdiction_key)
    references app.sign_code_reference_snapshots (id, jurisdiction_key) on delete restrict
);

create index sign_code_source_checks_latest_idx
on app.sign_code_source_checks (jurisdiction_key, checked_at desc, id desc);

-- A city not yet in the reviewed archive may have an official source discovery.
-- Candidate content stays private and never becomes a client-facing legal rule.
create table app.sign_code_discovery_checks (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  jurisdiction_key text not null,
  outcome text not null,
  source_urls jsonb not null default '[]'::jsonb,
  source_sha256 text,
  candidate_payload jsonb,
  checked_at timestamptz not null,
  next_check_at timestamptz not null,
  actor_key text not null,
  idempotency_key text not null unique,
  constraint sign_code_discovery_jurisdiction_check check (
    jurisdiction_key ~ '^US:[A-Z]{2}:CITY:[A-Z][A-Z_]{1,79}:GENERAL$'
    or jurisdiction_key in (
      'US:CA:FONTANA:COMMERCIAL_WALL', 'US:CA:FONTANA:GENERAL'
    )
  ),
  constraint sign_code_discovery_outcome_check check (
    outcome in ('PENDING_REVIEW', 'NO_SOURCE_FOUND', 'SOURCE_UNAVAILABLE')
  ),
  constraint sign_code_discovery_sources_check check (jsonb_typeof(source_urls) = 'array'),
  constraint sign_code_discovery_candidate_check check (
    candidate_payload is null or jsonb_typeof(candidate_payload) = 'object'
  ),
  constraint sign_code_discovery_source_sha_check check (
    source_sha256 is null or source_sha256 ~ '^[0-9a-f]{64}$'
  ),
  constraint sign_code_discovery_retry_check check (next_check_at > checked_at),
  constraint sign_code_discovery_actor_check check (btrim(actor_key) <> ''),
  constraint sign_code_discovery_idempotency_check check (btrim(idempotency_key) <> '')
);

create index sign_code_discovery_checks_latest_idx
on app.sign_code_discovery_checks (jurisdiction_key, checked_at desc, id desc);

alter table app.sign_code_reference_snapshots enable row level security;
alter table app.sign_code_source_checks enable row level security;
alter table app.sign_code_discovery_checks enable row level security;

-- Neither table is a client Data API surface. Only the narrow project-authorized RPC reads.
revoke all on app.sign_code_reference_snapshots, app.sign_code_source_checks,
  app.sign_code_discovery_checks
from public, anon, authenticated, service_role;
revoke all on app.sign_code_reference_snapshots_id_seq, app.sign_code_source_checks_id_seq,
  app.sign_code_discovery_checks_id_seq
from public, anon, authenticated, service_role;
grant select, insert on app.sign_code_reference_snapshots, app.sign_code_source_checks,
  app.sign_code_discovery_checks to service_role;
grant usage, select on app.sign_code_reference_snapshots_id_seq, app.sign_code_source_checks_id_seq,
  app.sign_code_discovery_checks_id_seq
to service_role;

create function private.read_sign_code_reference(p_project_id bigint, p_jurisdiction_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_snapshot app.sign_code_reference_snapshots%rowtype;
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

  select snapshot.* into v_snapshot
  from app.sign_code_reference_snapshots as snapshot
  where snapshot.jurisdiction_key = p_jurisdiction_key
    and snapshot.published_at <= now()
  order by snapshot.published_at desc, snapshot.id desc
  limit 1;
  if not found then return null; end if;

  return jsonb_build_object(
    'snapshotId', v_snapshot.id::text,
    'payload', v_snapshot.payload,
    'payloadSha256', v_snapshot.payload_sha256,
    'sourceSha256', v_snapshot.source_sha256,
    'reviewedAt', v_snapshot.reviewed_at,
    'nextReviewAt', v_snapshot.next_review_at,
    'publishedAt', v_snapshot.published_at
  );
end;
$$;

create function api.read_sign_code_reference(p_project_id bigint, p_jurisdiction_key text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.read_sign_code_reference(p_project_id, p_jurisdiction_key);
$$;

revoke all on function private.read_sign_code_reference(bigint, text) from public, anon, service_role;
revoke all on function api.read_sign_code_reference(bigint, text) from public, anon, service_role;
grant execute on function private.read_sign_code_reference(bigint, text) to authenticated;
grant execute on function api.read_sign_code_reference(bigint, text) to authenticated;

create function private.read_sign_code_discovery_state(p_project_id bigint, p_jurisdiction_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_check app.sign_code_discovery_checks%rowtype;
  v_organization_id bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id into v_organization_id
  from app.projects as project
  where project.id = p_project_id
    and private.has_active_membership(project.organization_id);
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;

  select checked.* into v_check
  from app.sign_code_discovery_checks as checked
  where checked.jurisdiction_key = p_jurisdiction_key
    and checked.organization_id = v_organization_id
    and checked.project_id = p_project_id
  order by checked.checked_at desc, checked.id desc
  limit 1;
  if not found then return null; end if;
  return jsonb_build_object(
    'outcome', v_check.outcome,
    'checkedAt', v_check.checked_at,
    'nextCheckAt', v_check.next_check_at
  );
end;
$$;

create function api.read_sign_code_discovery_state(p_project_id bigint, p_jurisdiction_key text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.read_sign_code_discovery_state(p_project_id, p_jurisdiction_key);
$$;

revoke all on function private.read_sign_code_discovery_state(bigint, text)
from public, anon, service_role;
revoke all on function api.read_sign_code_discovery_state(bigint, text)
from public, anon, service_role;
grant execute on function private.read_sign_code_discovery_state(bigint, text) to authenticated;
grant execute on function api.read_sign_code_discovery_state(bigint, text) to authenticated;

-- The server performs the actual official-source fetch, then records its checked outcome.
-- Service-role scope is deliberate; browsers never receive the writer credential.
create function api.record_sign_code_discovery_check(
  p_organization_id bigint, p_project_id bigint, p_jurisdiction_key text,
  p_outcome text, p_source_urls jsonb, p_source_sha256 text,
  p_candidate_payload jsonb, p_checked_at timestamptz,
  p_next_check_at timestamptz, p_actor_key text, p_idempotency_key text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_existing app.sign_code_discovery_checks%rowtype;
  v_id bigint;
begin
  perform 1 from app.projects as project
  where project.id = p_project_id and project.organization_id = p_organization_id;
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ORGANIZATION_MISMATCH';
  end if;

  insert into app.sign_code_discovery_checks (
    organization_id, project_id, jurisdiction_key, outcome, source_urls,
    source_sha256, candidate_payload, checked_at, next_check_at,
    actor_key, idempotency_key
  ) values (
    p_organization_id, p_project_id, p_jurisdiction_key, p_outcome, p_source_urls,
    p_source_sha256, p_candidate_payload, p_checked_at, p_next_check_at,
    p_actor_key, p_idempotency_key
  ) on conflict (idempotency_key) do nothing returning id into v_id;

  if v_id is null then
    select checked.* into v_existing from app.sign_code_discovery_checks as checked
    where checked.idempotency_key = p_idempotency_key;
    if v_existing.organization_id is distinct from p_organization_id
      or v_existing.project_id is distinct from p_project_id
      or v_existing.jurisdiction_key is distinct from p_jurisdiction_key
      or v_existing.outcome is distinct from p_outcome
      or v_existing.source_urls is distinct from p_source_urls
      or v_existing.source_sha256 is distinct from p_source_sha256
      or v_existing.candidate_payload is distinct from p_candidate_payload
      or v_existing.checked_at is distinct from p_checked_at
      or v_existing.next_check_at is distinct from p_next_check_at
      or v_existing.actor_key is distinct from p_actor_key then
      raise exception using errcode = '23505', message = 'SIGN_CODE_DISCOVERY_IDEMPOTENCY_CONFLICT';
    end if;
    v_id := v_existing.id;
  end if;
  return jsonb_build_object('checkId', v_id::text);
end;
$$;

revoke all on function api.record_sign_code_discovery_check(
  bigint, bigint, text, text, jsonb, text, jsonb, timestamptz,
  timestamptz, text, text
) from public, anon, authenticated;
grant execute on function api.record_sign_code_discovery_check(
  bigint, bigint, text, text, jsonb, text, jsonb, timestamptz,
  timestamptz, text, text
) to service_role;
