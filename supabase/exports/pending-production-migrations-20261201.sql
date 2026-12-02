-- Audit bundle for production Supabase project cqgahycxekkmjgowwldo
-- Regenerated 2026-12-01 after history alignment and successful CLI push.
-- All six migrations below are already applied in production; keep this file for review only.

-- === supabase/migrations/20261129210000_municipal_source_registry.sql ===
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

-- === supabase/migrations/20261130030000_sign_code_state_rule_columns.sql ===
-- source: supabase/schemas/135_sign_code_state_rule_columns.sql
-- OUR DESIGN: additive rule-tier columns on the shared sign-code archive.
-- State-level references are not municipal legal rules. These columns record
-- the tier and the official state link's verified reachability. This file is
-- the schema source of truth; the forward migration is generated from it.

alter table app.sign_code_reference_snapshots
  add column if not exists rule_scope text not null default 'MUNICIPAL',
  add column if not exists primary_source_url text,
  add column if not exists primary_source_accessible boolean,
  add column if not exists primary_source_http_status integer,
  add column if not exists primary_source_checked_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sign_code_snapshot_rule_scope_check'
      and conrelid = 'app.sign_code_reference_snapshots'::regclass
  ) then
    alter table app.sign_code_reference_snapshots
      add constraint sign_code_snapshot_rule_scope_check check (
        rule_scope in ('STATE', 'MUNICIPAL')
      );
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'sign_code_snapshot_state_source_check'
      and conrelid = 'app.sign_code_reference_snapshots'::regclass
  ) then
    alter table app.sign_code_reference_snapshots
      add constraint sign_code_snapshot_state_source_check check (
        rule_scope = 'MUNICIPAL' or (
          primary_source_url is not null
          and primary_source_accessible is not null
          and primary_source_checked_at is not null
        )
      );
  end if;
end $$;

create or replace function private.read_sign_code_reference(p_project_id bigint, p_jurisdiction_key text)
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
    'publishedAt', v_snapshot.published_at,
    'ruleScope', v_snapshot.rule_scope,
    'primarySourceUrl', v_snapshot.primary_source_url,
    'primarySourceAccessible', v_snapshot.primary_source_accessible,
    'primarySourceHttpStatus', v_snapshot.primary_source_http_status,
    'primarySourceCheckedAt', v_snapshot.primary_source_checked_at
  );
end;
$$;

-- === supabase/migrations/20261201010000_feedback_tickets.sql ===
-- source: supabase/schemas/136_feedback_tickets.sql
-- OUR DESIGN: persistent product-feedback tickets with private attachments.
-- Storage is intentionally private; the API uploads with a server secret and
-- callers never receive direct anonymous write access to the bucket.

create table app.feedback_tickets (
  id uuid primary key,
  actor_user_id uuid,
  contact_email text,
  feedback_type text not null check (feedback_type in ('Bug', 'Feature', 'Improvement')),
  priority text not null check (priority in ('Urgent', 'High', 'Medium', 'Low')),
  subject text not null check (char_length(btrim(subject)) between 1 and 100),
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  notify_on_ship boolean not null default false,
  status text not null default 'OPEN' check (status in ('OPEN', 'TRIAGED', 'CLOSED')),
  context_json jsonb not null default '{}'::jsonb check (jsonb_typeof(context_json) = 'object'),
  attachments_json jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments_json) = 'array'),
  idempotency_key text not null unique check (
    btrim(idempotency_key) <> '' and char_length(idempotency_key) <= 200
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.feedback_attachments (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  feedback_id uuid not null references app.feedback_tickets (id) on delete cascade,
  object_path text not null unique check (
    object_path ~ '^[0-9a-f-]{36}/[0-9a-f]{64}\.(png|jpg|jpeg|webp|pdf)$'
  ),
  file_name text not null check (
    char_length(btrim(file_name)) between 1 and 255 and file_name !~ '[[:cntrl:]]'
  ),
  content_type text not null check (
    content_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')
  ),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 4194304),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create index feedback_tickets_created_at_idx
on app.feedback_tickets (created_at desc);

create index feedback_tickets_status_created_at_idx
on app.feedback_tickets (status, created_at desc);

create index feedback_attachments_feedback_id_idx
on app.feedback_attachments (feedback_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-attachments',
  'feedback-attachments',
  false,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table app.feedback_tickets enable row level security;
alter table app.feedback_attachments enable row level security;

revoke all on app.feedback_tickets from public, anon, authenticated, service_role;
revoke all on app.feedback_attachments from public, anon, authenticated, service_role;

create function api.create_feedback_ticket(
  p_id uuid,
  p_actor_user_id uuid,
  p_contact_email text,
  p_feedback_type text,
  p_priority text,
  p_subject text,
  p_description text,
  p_notify_on_ship boolean,
  p_context_json jsonb,
  p_attachments jsonb,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_existing app.feedback_tickets%rowtype;
  v_attachment jsonb;
  v_object_path text;
  v_file_name text;
  v_content_type text;
  v_extension text;
  v_sha256 text;
  v_byte_size bigint;
  v_total_bytes bigint := 0;
  v_contact_email text;
  v_created_at timestamptz;
begin
  if p_id is null
    or p_idempotency_key is null
    or btrim(p_idempotency_key) = ''
    or char_length(p_idempotency_key) > 200 then
    raise exception using errcode = '22023', message = 'FEEDBACK_IDENTITY_INVALID';
  end if;

  if p_feedback_type is null
    or p_feedback_type not in ('Bug', 'Feature', 'Improvement')
    or p_priority is null
    or p_priority not in ('Urgent', 'High', 'Medium', 'Low')
    or p_subject is null
    or char_length(btrim(p_subject)) not between 1 and 100
    or p_description is null
    or char_length(btrim(p_description)) not between 1 and 2000
    or p_notify_on_ship is null
    or p_context_json is null
    or jsonb_typeof(p_context_json) is distinct from 'object'
    or char_length(p_context_json::text) > 8000
    or p_attachments is null
    or jsonb_typeof(p_attachments) is distinct from 'array'
    or jsonb_array_length(p_attachments) > 3 then
    raise exception using errcode = '22023', message = 'FEEDBACK_INPUT_INVALID';
  end if;

  if p_notify_on_ship then
    if p_contact_email is null
      or char_length(p_contact_email) > 254
      or btrim(p_contact_email) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception using errcode = '22023', message = 'FEEDBACK_EMAIL_INVALID';
    end if;
    v_contact_email := lower(btrim(p_contact_email));
  else
    v_contact_email := null;
  end if;

  for v_attachment in select value from jsonb_array_elements(p_attachments)
  loop
    if not (v_attachment ?& array['objectPath', 'fileName', 'contentType', 'byteSize', 'sha256'])
      or (v_attachment->>'byteSize') !~ '^[0-9]{1,7}$' then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_INVALID';
    end if;

    v_object_path := v_attachment->>'objectPath';
    v_file_name := v_attachment->>'fileName';
    v_content_type := v_attachment->>'contentType';
    v_sha256 := v_attachment->>'sha256';
    v_byte_size := (v_attachment->>'byteSize')::bigint;

    v_extension := case v_content_type
      when 'image/png' then 'png'
      when 'image/jpeg' then 'jpg'
      when 'image/webp' then 'webp'
      when 'application/pdf' then 'pdf'
      else null
    end;

    if v_extension is null
      or v_sha256 !~ '^[0-9a-f]{64}$'
      or v_byte_size < 1
      or v_byte_size > 4194304
      or btrim(v_file_name) = ''
      or char_length(v_file_name) > 255
      or v_file_name ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_INVALID';
    end if;

    if v_object_path is distinct from p_id::text || '/' || v_sha256 || '.' || v_extension then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_PATH_INVALID';
    end if;

    v_total_bytes := v_total_bytes + v_byte_size;
  end loop;

  if v_total_bytes > 4194304 then
    raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENTS_TOO_LARGE';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_idempotency_key));
  select ticket.* into v_existing
  from app.feedback_tickets as ticket
  where ticket.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.id is distinct from p_id
      or v_existing.actor_user_id is distinct from p_actor_user_id
      or v_existing.contact_email is distinct from v_contact_email
      or v_existing.feedback_type is distinct from p_feedback_type
      or v_existing.priority is distinct from p_priority
      or v_existing.subject is distinct from p_subject
      or v_existing.description is distinct from p_description
      or v_existing.notify_on_ship is distinct from p_notify_on_ship
      or v_existing.context_json is distinct from p_context_json
      or v_existing.attachments_json is distinct from p_attachments then
      raise exception using errcode = '23505', message = 'FEEDBACK_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object(
      'ticketId', v_existing.id::text,
      'saved', false,
      'createdAt', v_existing.created_at
    );
  end if;

  insert into app.feedback_tickets (
    id, actor_user_id, contact_email, feedback_type, priority, subject,
    description, notify_on_ship, context_json, attachments_json, idempotency_key
  ) values (
    p_id, p_actor_user_id, v_contact_email, p_feedback_type, p_priority, p_subject,
    p_description, p_notify_on_ship, p_context_json, p_attachments, p_idempotency_key
  )
  returning created_at into v_created_at;

  for v_attachment in select value from jsonb_array_elements(p_attachments)
  loop
    insert into app.feedback_attachments (
      feedback_id, object_path, file_name, content_type, byte_size, sha256
    ) values (
      p_id,
      v_attachment->>'objectPath',
      v_attachment->>'fileName',
      v_attachment->>'contentType',
      (v_attachment->>'byteSize')::bigint,
      v_attachment->>'sha256'
    );
  end loop;

  return jsonb_build_object(
    'ticketId', p_id::text,
    'saved', true,
    'createdAt', v_created_at
  );
end;
$$;

create function api.read_feedback_ticket(p_ticket_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ticket app.feedback_tickets%rowtype;
  v_attachments jsonb;
begin
  if p_ticket_id is null then
    raise exception using errcode = '22023', message = 'FEEDBACK_TICKET_ID_INVALID';
  end if;

  select ticket.* into v_ticket
  from app.feedback_tickets as ticket
  where ticket.id = p_ticket_id;
  if not found then return null; end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', attachment.id::text,
        'objectPath', attachment.object_path,
        'fileName', attachment.file_name,
        'contentType', attachment.content_type,
        'byteSize', attachment.byte_size,
        'sha256', attachment.sha256,
        'createdAt', attachment.created_at
      )
      order by attachment.created_at, attachment.id
    ),
    '[]'::jsonb
  )
  into v_attachments
  from app.feedback_attachments as attachment
  where attachment.feedback_id = p_ticket_id;

  return jsonb_build_object(
    'ticketId', v_ticket.id::text,
    'actorUserId', v_ticket.actor_user_id,
    'contactEmail', v_ticket.contact_email,
    'type', v_ticket.feedback_type,
    'priority', v_ticket.priority,
    'subject', v_ticket.subject,
    'description', v_ticket.description,
    'notifyOnShip', v_ticket.notify_on_ship,
    'status', v_ticket.status,
    'context', v_ticket.context_json,
    'attachments', v_attachments,
    'idempotencyKey', v_ticket.idempotency_key,
    'createdAt', v_ticket.created_at,
    'updatedAt', v_ticket.updated_at
  );
end;
$$;

revoke all on function api.create_feedback_ticket(uuid, uuid, text, text, text, text, text, boolean, jsonb, jsonb, text) from public, anon, authenticated, service_role;
revoke all on function api.read_feedback_ticket(uuid) from public, anon, authenticated, service_role;
grant execute on function api.create_feedback_ticket(uuid, uuid, text, text, text, text, text, boolean, jsonb, jsonb, text) to service_role;
grant execute on function api.read_feedback_ticket(uuid) to service_role;

-- === supabase/migrations/20261201030000_sign_code_city_metric_archive.sql ===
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

-- === supabase/migrations/20261201040000_signature_ceremonies.sql ===
-- source: supabase/schemas/139_signature_ceremonies.sql
-- OUR DESIGN: bilateral signature ceremony for a frozen proposal snapshot.
-- All ceremony tables are private and reachable only through security definer RPCs.
-- The raw share token is never persisted; only its sha256 hash is stored.

create table app.signature_ceremonies (
  id uuid primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  proposal_version integer not null check (proposal_version > 0),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and snapshot <> '{}'::jsonb
  ),
  status text not null default 'CREATED' check (
    status in ('CREATED', 'SELLER_SIGNED', 'COMPLETED', 'REVOKED')
  ),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  idempotency_key text not null unique check (
    btrim(idempotency_key) <> '' and char_length(idempotency_key) <= 200
  ),
  constraint signature_ceremonies_project_fk foreign key (
    organization_id,
    project_id
  ) references app.projects (organization_id, id) on delete restrict,
  constraint signature_ceremonies_creator_membership_fk foreign key (
    organization_id,
    created_by
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.signature_parties (
  ceremony_id uuid not null references app.signature_ceremonies (id) on delete restrict,
  role text not null check (role in ('SELLER', 'CLIENT')),
  signer_name text not null check (
    char_length(btrim(signer_name)) between 1 and 120
  ),
  signature_object_path text not null check (btrim(signature_object_path) <> ''),
  signature_sha256 text not null check (signature_sha256 ~ '^[0-9a-f]{64}$'),
  consent boolean not null default false,
  signed_at timestamptz not null default now(),
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{32}$'),
  user_agent_hash text check (
    user_agent_hash is null or user_agent_hash ~ '^[0-9a-f]{32}$'
  ),
  idempotency_key text unique check (
    idempotency_key is null
    or (btrim(idempotency_key) <> '' and char_length(idempotency_key) <= 200)
  ),
  constraint signature_parties_ceremony_role_unique unique (ceremony_id, role),
  constraint signature_parties_path_unique unique (signature_object_path)
);

create table app.signature_share_tokens (
  id uuid primary key,
  ceremony_id uuid not null references app.signature_ceremonies (id) on delete restrict,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table app.signature_documents (
  ceremony_id uuid not null references app.signature_ceremonies (id) on delete restrict,
  kind text not null check (kind in ('ORIGINAL', 'SIGNED')),
  object_path text not null unique check (btrim(object_path) <> ''),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (ceremony_id, kind)
);

create index signature_ceremonies_project_idx
on app.signature_ceremonies (organization_id, project_id, created_at desc);

create index signature_ceremonies_status_idx
on app.signature_ceremonies (status, created_at desc);

create index signature_parties_ceremony_idx
on app.signature_parties (ceremony_id, role);

create index signature_share_tokens_ceremony_idx
on app.signature_share_tokens (ceremony_id, created_at desc);

create index signature_documents_ceremony_idx
on app.signature_documents (ceremony_id, kind);

create trigger signature_ceremonies_active_creator
before insert or update of organization_id, created_by on app.signature_ceremonies
for each row execute function private.enforce_active_membership_reference('created_by');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'signature-evidence',
  'signature-evidence',
  false,
  26214400,
  array['image/png', 'image/jpeg', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table app.signature_ceremonies enable row level security;
alter table app.signature_parties enable row level security;
alter table app.signature_share_tokens enable row level security;
alter table app.signature_documents enable row level security;

revoke all on app.signature_ceremonies from public, anon, authenticated, service_role;
revoke all on app.signature_parties from public, anon, authenticated, service_role;
revoke all on app.signature_share_tokens from public, anon, authenticated, service_role;
revoke all on app.signature_documents from public, anon, authenticated, service_role;

create function api.create_signature_ceremony(
  p_id uuid,
  p_organization_id bigint,
  p_created_by uuid,
  p_project_id bigint,
  p_proposal_version integer,
  p_content_hash text,
  p_snapshot jsonb,
  p_seller_signer_name text,
  p_seller_object_path text,
  p_seller_sha256 text,
  p_ip_hash text,
  p_user_agent_hash text,
  p_token_id uuid,
  p_token_hash text,
  p_expires_at timestamptz,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_existing app.signature_ceremonies%rowtype;
begin
  if p_id is null
    or p_organization_id is null or p_organization_id < 1
    or p_created_by is null
    or p_project_id is null or p_project_id < 1
    or p_proposal_version is null or p_proposal_version < 1
    or p_token_id is null
    or p_expires_at is null or p_expires_at <= now()
    or p_idempotency_key is null
    or btrim(p_idempotency_key) = ''
    or char_length(p_idempotency_key) > 200 then
    raise exception using errcode = '22023', message = 'SIGNATURE_CEREMONY_IDENTITY_INVALID';
  end if;

  if p_content_hash is null or p_content_hash !~ '^[0-9a-f]{64}$'
    or p_seller_sha256 is null or p_seller_sha256 !~ '^[0-9a-f]{64}$'
    or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'SIGNATURE_CEREMONY_HASH_INVALID';
  end if;

  if p_snapshot is null
    or jsonb_typeof(p_snapshot) is distinct from 'object'
    or p_snapshot = '{}'::jsonb
    or not (p_snapshot ? 'proposalVersion')
    or (p_snapshot ->> 'proposalVersion') !~ '^[0-9]{1,9}$'
    or (p_snapshot ->> 'proposalVersion')::integer <> p_proposal_version
    or btrim(coalesce(p_snapshot ->> 'contentHash', '')) = ''
    or p_snapshot ->> 'contentHash' <> p_content_hash then
    raise exception using errcode = '22023', message = 'SIGNATURE_CEREMONY_SNAPSHOT_INVALID';
  end if;

  if p_seller_signer_name is null
    or char_length(btrim(p_seller_signer_name)) not between 1 and 120
    or p_seller_object_path is null or btrim(p_seller_object_path) = ''
    or p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{32}$'
    or p_user_agent_hash is not null and p_user_agent_hash !~ '^[0-9a-f]{32}$' then
    raise exception using errcode = '22023', message = 'SIGNATURE_CEREMONY_PARTY_INVALID';
  end if;

  if not exists (
    select 1 from api.active_memberships as active
    where active.organization_id = p_organization_id
      and active.user_id = p_created_by
      and active.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  if not exists (
    select 1 from app.projects as project
    where project.organization_id = p_organization_id and project.id = p_project_id
  ) then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'signature-ceremony:CREATE:' || p_idempotency_key,
      0
    )
  );
  select ceremony.* into v_existing
  from app.signature_ceremonies as ceremony
  where ceremony.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.id is distinct from p_id
      or v_existing.organization_id is distinct from p_organization_id
      or v_existing.created_by is distinct from p_created_by
      or v_existing.project_id is distinct from p_project_id
      or v_existing.proposal_version is distinct from p_proposal_version
      or v_existing.content_hash is distinct from p_content_hash
      or v_existing.snapshot is distinct from p_snapshot
      or not exists (
        select 1 from app.signature_parties as party
        where party.ceremony_id = v_existing.id
          and party.role = 'SELLER'
          and party.signer_name = p_seller_signer_name
          and party.signature_object_path = p_seller_object_path
          and party.signature_sha256 = p_seller_sha256
          and party.ip_hash is not distinct from p_ip_hash
          and party.user_agent_hash is not distinct from p_user_agent_hash
      )
      or not exists (
        select 1 from app.signature_share_tokens as token
        where token.ceremony_id = v_existing.id
          and token.id = p_token_id
          and token.token_hash = p_token_hash
          and token.expires_at = p_expires_at
      ) then
      raise exception using errcode = '23505', message = 'SIGNATURE_CEREMONY_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object(
      'ceremonyId', v_existing.id::text,
      'status', v_existing.status,
      'replayed', true
    );
  end if;

  insert into app.signature_ceremonies (
    id, organization_id, project_id, proposal_version, content_hash,
    snapshot, status, created_by, idempotency_key
  ) values (
    p_id, p_organization_id, p_project_id, p_proposal_version, p_content_hash,
    p_snapshot, 'SELLER_SIGNED', p_created_by, p_idempotency_key
  );

  insert into app.signature_parties (
    ceremony_id, role, signer_name, signature_object_path, signature_sha256,
    consent, signed_at, ip_hash, user_agent_hash, idempotency_key
  ) values (
    p_id, 'SELLER', p_seller_signer_name, p_seller_object_path, p_seller_sha256,
    true, now(), p_ip_hash, p_user_agent_hash, 'signature-seller:' || p_id::text
  );

  insert into app.signature_share_tokens (
    id, ceremony_id, token_hash, expires_at
  ) values (
    p_token_id, p_id, p_token_hash, p_expires_at
  );

  return jsonb_build_object(
    'ceremonyId', p_id::text,
    'status', 'SELLER_SIGNED',
    'replayed', false
  );
end;
$$;

create function api.get_signature_ceremony(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ceremony app.signature_ceremonies%rowtype;
  v_expires_at timestamptz;
  v_parties jsonb;
  v_has_signed_pdf boolean;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  select ceremony.*
  into v_ceremony
  from app.signature_ceremonies as ceremony
  join app.signature_share_tokens as token on token.ceremony_id = ceremony.id
  where token.token_hash = p_token_hash
    and token.revoked_at is null
    and token.expires_at > now();
  if not found then return null; end if;

  select token.expires_at
  into v_expires_at
  from app.signature_share_tokens as token
  where token.token_hash = p_token_hash
    and token.ceremony_id = v_ceremony.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'role', party.role,
        'signerName', party.signer_name,
        'signedAt', party.signed_at
      ) order by party.role
    ),
    '[]'::jsonb
  )
  into v_parties
  from app.signature_parties as party
  where party.ceremony_id = v_ceremony.id;

  select exists (
    select 1 from app.signature_documents as document
    where document.ceremony_id = v_ceremony.id and document.kind = 'SIGNED'
  ) into v_has_signed_pdf;

  return jsonb_build_object(
    'ceremonyId', v_ceremony.id::text,
    'status', v_ceremony.status,
    'snapshot', v_ceremony.snapshot,
    'parties', v_parties,
    'expiresAt', v_expires_at,
    'hasSignedPdf', v_has_signed_pdf
  );
end;
$$;

create function api.get_signature_ceremony_private(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ceremony app.signature_ceremonies%rowtype;
  v_expires_at timestamptz;
  v_parties jsonb;
  v_has_signed_pdf boolean;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  select ceremony.*
  into v_ceremony
  from app.signature_ceremonies as ceremony
  join app.signature_share_tokens as token on token.ceremony_id = ceremony.id
  where token.token_hash = p_token_hash
    and token.revoked_at is null
    and token.expires_at > now();
  if not found then return null; end if;

  select token.expires_at
  into v_expires_at
  from app.signature_share_tokens as token
  where token.token_hash = p_token_hash
    and token.ceremony_id = v_ceremony.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'role', party.role,
        'signerName', party.signer_name,
        'signedAt', party.signed_at,
        'objectPath', party.signature_object_path
      ) order by party.role
    ),
    '[]'::jsonb
  )
  into v_parties
  from app.signature_parties as party
  where party.ceremony_id = v_ceremony.id;

  select exists (
    select 1 from app.signature_documents as document
    where document.ceremony_id = v_ceremony.id and document.kind = 'SIGNED'
  ) into v_has_signed_pdf;

  return jsonb_build_object(
    'ceremonyId', v_ceremony.id::text,
    'organizationId', v_ceremony.organization_id::text,
    'projectId', v_ceremony.project_id,
    'status', v_ceremony.status,
    'contentHash', v_ceremony.content_hash,
    'snapshot', v_ceremony.snapshot,
    'createdBy', v_ceremony.created_by::text,
    'parties', v_parties,
    'expiresAt', v_expires_at,
    'hasSignedPdf', v_has_signed_pdf
  );
end;
$$;

create function api.submit_client_signature(
  p_token_hash text,
  p_signer_name text,
  p_object_path text,
  p_sha256 text,
  p_ip_hash text,
  p_user_agent_hash text,
  p_consent boolean,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ceremony app.signature_ceremonies%rowtype;
  v_party app.signature_parties%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
    or p_signer_name is null
    or char_length(btrim(p_signer_name)) not between 1 and 120
    or p_object_path is null or btrim(p_object_path) = ''
    or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
    or p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{32}$'
    or p_user_agent_hash is not null and p_user_agent_hash !~ '^[0-9a-f]{32}$'
    or p_consent is distinct from true
    or p_idempotency_key is null
    or btrim(p_idempotency_key) = ''
    or char_length(p_idempotency_key) > 200 then
    raise exception using errcode = '22023', message = 'SIGNATURE_SUBMIT_INPUT_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('signature-ceremony:SUBMIT:' || p_idempotency_key, 0)
  );

  select ceremony.* into v_ceremony
  from app.signature_ceremonies as ceremony
  join app.signature_share_tokens as token on token.ceremony_id = ceremony.id
  where token.token_hash = p_token_hash
    and token.revoked_at is null
    and token.expires_at > now();
  if not found then
    raise exception using errcode = '22023', message = 'SIGNATURE_TOKEN_INVALID';
  end if;

  select party.* into v_party
  from app.signature_parties as party
  where party.idempotency_key = p_idempotency_key and party.role = 'CLIENT';
  if found then
    if v_party.ceremony_id <> v_ceremony.id
      or v_party.signer_name <> p_signer_name
      or v_party.signature_object_path <> p_object_path
      or v_party.signature_sha256 <> p_sha256 then
      raise exception using errcode = '23505', message = 'SIGNATURE_SUBMIT_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object(
      'ceremonyId', v_ceremony.id::text,
      'status', 'COMPLETED',
      'replayed', true
    );
  end if;

  if v_ceremony.status <> 'SELLER_SIGNED' then
    raise exception using errcode = '23514', message = 'SIGNATURE_CEREMONY_NOT_OPEN';
  end if;

  if exists (
    select 1 from app.signature_parties as party
    where party.ceremony_id = v_ceremony.id and party.role = 'CLIENT'
  ) then
    raise exception using errcode = '23505', message = 'SIGNATURE_CLIENT_ALREADY_SIGNED';
  end if;

  insert into app.signature_parties (
    ceremony_id, role, signer_name, signature_object_path, signature_sha256,
    consent, signed_at, ip_hash, user_agent_hash, idempotency_key
  ) values (
    v_ceremony.id, 'CLIENT', p_signer_name, p_object_path, p_sha256,
    true, now(), p_ip_hash, p_user_agent_hash, p_idempotency_key
  );

  update app.signature_ceremonies
  set status = 'COMPLETED', completed_at = now(), updated_at = now()
  where id = v_ceremony.id and status = 'SELLER_SIGNED';
  if not found then
    raise exception using errcode = '40001', message = 'SIGNATURE_CEREMONY_VERSION_CONFLICT';
  end if;

  return jsonb_build_object(
    'ceremonyId', v_ceremony.id::text,
    'status', 'COMPLETED',
    'replayed', false
  );
end;
$$;

create function api.store_signature_document(
  p_ceremony_id uuid,
  p_kind text,
  p_object_path text,
  p_sha256 text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_document app.signature_documents%rowtype;
  v_replayed boolean := false;
begin
  if p_ceremony_id is null
    or p_kind is null or p_kind not in ('ORIGINAL', 'SIGNED')
    or p_object_path is null or btrim(p_object_path) = ''
    or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'SIGNATURE_DOCUMENT_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'signature-document:' || p_ceremony_id::text || ':' || p_kind,
      0
    )
  );

  insert into app.signature_documents (ceremony_id, kind, object_path, sha256)
  values (p_ceremony_id, p_kind, p_object_path, p_sha256)
  on conflict (ceremony_id, kind) do nothing;
  v_replayed := not found;

  select document.* into v_document
  from app.signature_documents as document
  where document.ceremony_id = p_ceremony_id and document.kind = p_kind;
  if v_document.object_path <> p_object_path or v_document.sha256 <> p_sha256 then
    raise exception using errcode = '23505', message = 'SIGNATURE_DOCUMENT_CONFLICT';
  end if;

  return jsonb_build_object(
    'ceremonyId', p_ceremony_id::text,
    'kind', p_kind,
    'replayed', v_replayed
  );
end;
$$;

create function api.revoke_signature_token(
  p_ceremony_id uuid,
  p_token_id uuid,
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_revoked_at timestamptz;
  v_replayed boolean := false;
begin
  if p_ceremony_id is null or p_token_id is null
    or p_organization_id is null or p_organization_id < 1
    or p_actor_user_id is null
    or p_idempotency_key is null
    or btrim(p_idempotency_key) = ''
    or char_length(p_idempotency_key) > 200 then
    raise exception using errcode = '22023', message = 'SIGNATURE_REVOKE_INVALID';
  end if;

  if not exists (
    select 1 from api.active_memberships as active
    where active.organization_id = p_organization_id
      and active.user_id = p_actor_user_id
      and active.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('signature-ceremony:REVOKE:' || p_idempotency_key, 0)
  );

  if not exists (
    select 1 from app.signature_ceremonies as ceremony
    where ceremony.id = p_ceremony_id and ceremony.organization_id = p_organization_id
  ) then
    raise exception using errcode = 'P0002', message = 'SIGNATURE_CEREMONY_NOT_FOUND';
  end if;

  select token.revoked_at into v_revoked_at
  from app.signature_share_tokens as token
  where token.id = p_token_id and token.ceremony_id = p_ceremony_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'SIGNATURE_TOKEN_NOT_FOUND';
  end if;

  if v_revoked_at is null then
    update app.signature_share_tokens
    set revoked_at = now()
    where id = p_token_id and ceremony_id = p_ceremony_id and revoked_at is null;
    v_replayed := not found;
  else
    v_replayed := true;
  end if;

  return jsonb_build_object(
    'ceremonyId', p_ceremony_id::text,
    'tokenId', p_token_id::text,
    'replayed', v_replayed
  );
end;
$$;

create function api.execute_signature_ceremony(
  p_ceremony_id uuid,
  p_expected_version integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ceremony app.signature_ceremonies%rowtype;
  v_project_version bigint;
  v_previous_claim text := pg_catalog.current_setting('request.jwt.claim.sub', true);
  v_previous_claims text := pg_catalog.current_setting('request.jwt.claims', true);
  v_milestone text;
  v_resulting_version bigint;
  v_replayed boolean;
  v_event_id bigint;
begin
  if p_ceremony_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'SIGNATURE_EXECUTE_INPUT_INVALID';
  end if;

  select ceremony.* into v_ceremony
  from app.signature_ceremonies as ceremony
  where ceremony.id = p_ceremony_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'SIGNATURE_CEREMONY_NOT_FOUND';
  end if;
  if v_ceremony.proposal_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'SIGNATURE_VERSION_CONFLICT';
  end if;
  if v_ceremony.status <> 'COMPLETED'
    or v_ceremony.completed_at is null
    or v_ceremony.content_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '23514', message = 'SIGNATURE_CEREMONY_NOT_EXECUTABLE';
  end if;
  if not exists (
    select 1 from app.signature_parties as party
    where party.ceremony_id = v_ceremony.id
      and party.role in ('SELLER', 'CLIENT')
      and party.signature_sha256 ~ '^[0-9a-f]{64}$'
    group by party.role having count(*) = 2
  ) then
    raise exception using errcode = '23514', message = 'SIGNATURE_BOTH_PARTIES_REQUIRED';
  end if;

  select project.version into v_project_version
  from app.projects as project
  where project.organization_id = v_ceremony.organization_id
    and project.id = v_ceremony.project_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;

  perform pg_catalog.set_config('request.jwt.claim.sub', v_ceremony.created_by::text, true);
  perform pg_catalog.set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_ceremony.created_by::text)::text,
    true
  );
  begin
    select workflow.milestone, workflow.resulting_version, workflow.replayed, workflow.event_id
    into v_milestone, v_resulting_version, v_replayed, v_event_id
    from private.authenticated_advance_project_workflow(
      v_ceremony.project_id,
      v_project_version,
      'EXECUTE_AGREEMENT',
      jsonb_build_object(
        'ceremonyId', v_ceremony.id::text,
        'contentHash', v_ceremony.content_hash
      ),
      'signature-execute:' || v_ceremony.id::text,
      pg_catalog.md5(v_ceremony.id::text || ':' || v_ceremony.content_hash),
      'signature-ceremony:' || v_ceremony.id::text
    ) as workflow;
  exception when others then
    perform pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_previous_claim, ''), true);
    perform pg_catalog.set_config('request.jwt.claims', coalesce(v_previous_claims, ''), true);
    raise;
  end;
  perform pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_previous_claim, ''), true);
  perform pg_catalog.set_config('request.jwt.claims', coalesce(v_previous_claims, ''), true);

  if v_milestone <> 'agreement_executed' then
    raise exception using errcode = '23514', message = 'SIGNATURE_WORKFLOW_MILESTONE_INVALID';
  end if;

  return jsonb_build_object(
    'ceremonyId', v_ceremony.id::text,
    'projectId', v_ceremony.project_id,
    'resultingVersion', v_resulting_version,
    'milestone', v_milestone,
    'replayed', v_replayed,
    'eventId', v_event_id::text
  );
end;
$$;

revoke all on function api.create_signature_ceremony(uuid, bigint, uuid, bigint, integer, text, jsonb, text, text, text, text, text, uuid, text, timestamptz, text) from public, anon, authenticated, service_role;
revoke all on function api.get_signature_ceremony(text) from public, anon, authenticated, service_role;
revoke all on function api.get_signature_ceremony_private(text) from public, anon, authenticated, service_role;
revoke all on function api.submit_client_signature(text, text, text, text, text, text, boolean, text) from public, anon, authenticated, service_role;
revoke all on function api.store_signature_document(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function api.revoke_signature_token(uuid, uuid, bigint, uuid, text) from public, anon, authenticated, service_role;
revoke all on function api.execute_signature_ceremony(uuid, integer) from public, anon, authenticated, service_role;

grant execute on function api.create_signature_ceremony(uuid, bigint, uuid, bigint, integer, text, jsonb, text, text, text, text, text, uuid, text, timestamptz, text) to service_role;
grant execute on function api.get_signature_ceremony(text) to anon, service_role;
grant execute on function api.get_signature_ceremony_private(text) to service_role;
grant execute on function api.submit_client_signature(text, text, text, text, text, text, boolean, text) to anon, service_role;
grant execute on function api.store_signature_document(uuid, text, text, text) to service_role;
grant execute on function api.revoke_signature_token(uuid, uuid, bigint, uuid, text) to service_role;
grant execute on function api.execute_signature_ceremony(uuid, integer) to service_role;

-- === supabase/migrations/20261201050000_execute_agreement_workflow.sql ===
-- source: supabase/schemas/34_project_workflow_commands.sql
-- Forward patch: add EXECUTE_AGREEMENT to the deployed workflow command function.
create or replace function private.authenticated_advance_project_workflow(
  p_project_id bigint,
  p_expected_version bigint,
  p_action text,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  milestone text,
  replayed boolean,
  event_id bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_current_version bigint;
  v_current_milestone text;
  v_target_milestone text;
  v_resulting_version bigint;
  v_event_id bigint;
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
     or p_action not in ('SAVE_SURVEY', 'SELECT_CONCEPT', 'PUBLISH_PROPOSAL', 'EXECUTE_AGREEMENT', 'RELEASE_HANDOFF')
     or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'PROJECT_WORKFLOW_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':ADVANCE_PROJECT_WORKFLOW:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'ADVANCE_PROJECT_WORKFLOW'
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
      (v_stored.result_payload ->> 'version')::bigint,
      v_stored.result_payload ->> 'milestone',
      true,
      (v_stored.result_payload ->> 'eventId')::bigint;
    return;
  end if;

  select project.version, project.current_milestone
  into v_current_version, v_current_milestone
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

  if p_action = 'SAVE_SURVEY' then
    if v_current_milestone not in ('details_complete', 'codes_ready', 'survey_complete')
       or btrim(coalesce(p_payload ->> 'measurementReference', '')) = ''
       or btrim(coalesce(p_payload ->> 'conditions', '')) = '' then
      raise exception using errcode = '23514', message = 'SURVEY_ARTIFACT_INVALID';
    end if;
    v_target_milestone := 'survey_complete';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'SELECT_CONCEPT' then
    if v_current_milestone not in ('survey_complete', 'concept_selected')
       or btrim(coalesce(p_payload ->> 'conceptName', '')) = ''
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'survey_complete'
       ) then
      raise exception using errcode = '23514', message = 'CONCEPT_ARTIFACT_INVALID';
    end if;
    v_target_milestone := 'concept_selected';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'PUBLISH_PROPOSAL' then
    if v_current_milestone <> 'concept_selected'
       or coalesce((p_payload ->> 'priceCents')::bigint, 0) <= 0
       or coalesce((p_payload ->> 'published')::boolean, false) is not true
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'concept_selected'
       ) then
      raise exception using errcode = '23514', message = 'PROPOSAL_ARTIFACT_INVALID';
    end if;
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, 'pricing_frozen',
      v_actor_user_id, p_trace_id, p_payload
    );
    v_target_milestone := 'proposal_published';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  elsif p_action = 'EXECUTE_AGREEMENT' then
    if v_current_milestone not in ('proposal_published', 'pricing_frozen')
       or btrim(coalesce(p_payload ->> 'ceremonyId', '')) = ''
       or btrim(coalesce(p_payload ->> 'contentHash', '')) = ''
       or (p_payload ->> 'ceremonyId') !~ '^[0-9a-f-]{36}$'
       or (p_payload ->> 'contentHash') !~ '^[0-9a-f]{64}$'
       or not exists (
         select 1
         from app.signature_ceremonies as ceremony
         where ceremony.id = (p_payload ->> 'ceremonyId')::uuid
           and ceremony.organization_id = v_organization_id
           and ceremony.project_id = p_project_id
           and ceremony.status = 'COMPLETED'
           and ceremony.content_hash = p_payload ->> 'contentHash'
           and exists (
             select 1 from app.signature_parties as party
             where party.ceremony_id = ceremony.id
               and party.role = 'SELLER'
               and party.signature_sha256 ~ '^[0-9a-f]{64}$'
           )
           and exists (
             select 1 from app.signature_parties as party
             where party.ceremony_id = ceremony.id
               and party.role = 'CLIENT'
               and party.signature_sha256 ~ '^[0-9a-f]{64}$'
           )
       ) then
      raise exception using errcode = '23514', message = 'EXECUTE_AGREEMENT_INVALID';
    end if;
    v_target_milestone := 'agreement_executed';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  else
    if v_current_milestone <> 'agreement_executed'
       or not exists (
         select 1 from app.project_stage_events as event
         where event.organization_id = v_organization_id
           and event.project_id = p_project_id
           and event.milestone = 'agreement_executed'
       ) then
      raise exception using errcode = '23514', message = 'EXECUTED_AGREEMENT_REQUIRED';
    end if;
    v_target_milestone := 'handoff_released';
    insert into app.project_stage_events (
      organization_id, project_id, milestone, actor_user_id, trace_id, metadata
    ) values (
      v_organization_id, p_project_id, v_target_milestone,
      v_actor_user_id, p_trace_id, p_payload
    ) returning id into v_event_id;
  end if;

  v_resulting_version := v_current_version + 1;
  update app.projects
  set current_milestone = v_target_milestone,
      version = v_resulting_version,
      updated_at = now()
  where organization_id = v_organization_id and id = p_project_id;

  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action,
    before_state, after_state, trace_id
  ) values (
    v_organization_id, p_project_id, v_actor_user_id, p_action,
    jsonb_build_object('milestone', v_current_milestone, 'version', v_current_version),
    jsonb_build_object('milestone', v_target_milestone, 'version', v_resulting_version),
    p_trace_id
  );

  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash,
    actor_user_id, result_project_id, result_payload, trace_id
  ) values (
    v_organization_id, 'ADVANCE_PROJECT_WORKFLOW', p_idempotency_key,
    p_command_hash, v_actor_user_id, p_project_id,
    jsonb_build_object(
      'version', v_resulting_version,
      'milestone', v_target_milestone,
      'eventId', v_event_id::text
    ),
    p_trace_id
  );

  return query select
    p_project_id, v_resulting_version, v_target_milestone, false, v_event_id;
end;
$$;

-- A public Realtime channel is a wake-up hint only. The client still reads the
-- PDF through the authorized document endpoint after receiving this event.
create function api.broadcast_signature_document_update(
  p_ceremony_id uuid,
  p_kind text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ceremony_id is null or p_kind not in ('ORIGINAL', 'SIGNED') then
    raise exception using errcode = '22023', message = 'SIGNATURE_DOCUMENT_BROADCAST_INVALID';
  end if;

  perform realtime.send(
    payload => pg_catalog.jsonb_build_object(
      'ceremonyId', p_ceremony_id::text,
      'kind', p_kind
    ),
    event => 'document-updated',
    topic => 'signature-document:' || p_ceremony_id::text,
    private => false
  );
end;
$$;

revoke all on function api.broadcast_signature_document_update(uuid, text) from public, anon, authenticated;
grant execute on function api.broadcast_signature_document_update(uuid, text) to service_role;
