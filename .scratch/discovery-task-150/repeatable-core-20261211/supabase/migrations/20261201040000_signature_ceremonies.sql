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
  2097152,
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
