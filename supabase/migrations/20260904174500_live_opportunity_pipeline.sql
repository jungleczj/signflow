-- source: supabase/schemas/25_live_opportunity_pipeline.sql
create table private.organization_bootstrap_commands (
  user_id uuid not null references auth.users (id) on delete restrict,
  idempotency_key text not null,
  command_hash text not null,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  trace_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, idempotency_key),
  constraint organization_bootstrap_command_idempotency_not_blank check (
    btrim(idempotency_key) <> ''
  ),
  constraint organization_bootstrap_command_hash_not_blank check (
    btrim(command_hash) <> ''
  ),
  constraint organization_bootstrap_command_trace_not_blank check (
    btrim(trace_id) <> ''
  )
);

alter table private.organization_bootstrap_commands enable row level security;
alter table private.organization_bootstrap_commands force row level security;

create function private.bootstrap_organization(
  p_actor_user_id uuid,
  p_name text,
  p_slug text,
  p_timezone text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  organization_id bigint,
  organization_name text,
  organization_slug text,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing private.organization_bootstrap_commands%rowtype;
  v_organization app.organizations%rowtype;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if btrim(coalesce(p_name, '')) = ''
     or btrim(coalesce(p_slug, '')) !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
     or btrim(coalesce(p_timezone, '')) = ''
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'ORGANIZATION_BOOTSTRAP_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_actor_user_id::text || ':' || p_idempotency_key, 0)
  );

  select command.*
  into v_existing
  from private.organization_bootstrap_commands as command
  where command.user_id = p_actor_user_id
    and command.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.command_hash <> p_command_hash then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query
    select organization.id, organization.name, organization.slug, true
    from app.organizations as organization
    where organization.id = v_existing.organization_id;
    return;
  end if;

  if exists (
    select 1
    from app.organization_members as membership
    where membership.user_id = p_actor_user_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '55000', message = 'ACTIVE_ORGANIZATION_ALREADY_EXISTS';
  end if;

  insert into app.profiles (id)
  values (p_actor_user_id)
  on conflict (id) do nothing;

  insert into app.organizations (name, slug, timezone)
  values (btrim(p_name), btrim(p_slug), btrim(p_timezone))
  returning * into v_organization;

  insert into app.organization_members (
    organization_id, user_id, role, status
  ) values (
    v_organization.id, p_actor_user_id, 'owner', 'active'
  );

  insert into app.source_definitions (
    organization_id, source_key, provider, endpoint_url, dataset_id,
    license_decision, license_url, status, refresh_interval_minutes
  ) values
    (
      v_organization.id, 'austin.sign_banner_permits', 'City of Austin',
      'https://data.austintexas.gov/resource/8wgz-z8nv.json', '8wgz-z8nv',
      'PUBLIC_DOMAIN', 'https://data.austintexas.gov/d/8wgz-z8nv', 'enabled', 1440
    ),
    (
      v_organization.id, 'austin.construction_permits.commercial', 'City of Austin',
      'https://data.austintexas.gov/resource/3syk-w9eu.json', '3syk-w9eu',
      'PUBLIC_DOMAIN', 'https://data.austintexas.gov/d/3syk-w9eu', 'enabled', 1440
    ),
    (
      v_organization.id, 'austin.certificates_of_occupancy', 'City of Austin',
      'https://data.austintexas.gov/resource/f9mz-m6dy.json', 'f9mz-m6dy',
      'PUBLIC_DOMAIN', 'https://data.austintexas.gov/d/f9mz-m6dy', 'enabled', 1440
    ),
    (
      v_organization.id, 'texas.sales_tax_locations.austin', 'Texas Comptroller',
      'https://data.texas.gov/resource/3kx8-uryv.json', '3kx8-uryv',
      'PUBLIC_DOMAIN', 'https://data.texas.gov/d/3kx8-uryv', 'enabled', 1440
    );

  insert into app.source_health (
    organization_id, source_definition_id, status
  )
  select v_organization.id, definition.id, 'NEVER_RUN'
  from app.source_definitions as definition
  where definition.organization_id = v_organization.id;

  insert into private.organization_bootstrap_commands (
    user_id, idempotency_key, command_hash, organization_id, trace_id
  ) values (
    p_actor_user_id, p_idempotency_key, p_command_hash,
    v_organization.id, p_trace_id
  );

  return query select
    v_organization.id,
    v_organization.name,
    v_organization.slug,
    false;
end;
$$;

create function private.materialize_ingested_opportunities(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_key text,
  p_records jsonb,
  p_trace_id text
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_record jsonb;
  v_signal app.signals%rowtype;
  v_opportunity_id bigint;
  v_intent integer;
  v_timing integer;
  v_fit integer;
  v_penalty integer;
  v_total integer;
  v_bucket text;
  v_days integer;
  v_created integer := 0;
begin
  if jsonb_typeof(p_records) <> 'array'
     or btrim(coalesce(p_source_key, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'MATERIALIZATION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = p_actor_user_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  for v_record in select value from jsonb_array_elements(p_records)
  loop
    select signal.*
    into v_signal
    from app.signals as signal
    where signal.organization_id = p_organization_id
      and signal.source_key = p_source_key
      and signal.source_record_id = v_record ->> 'sourceRecordId'
      and signal.raw_hash = v_record ->> 'rawHash';

    if not found or btrim(coalesce(v_signal.business_name, '')) = '' then
      continue;
    end if;

    perform pg_catalog.pg_advisory_xact_lock(v_signal.id);
    if exists (
      select 1
      from app.opportunity_signals as link
      where link.organization_id = p_organization_id
        and link.signal_id = v_signal.id
    ) then
      continue;
    end if;

    v_intent := case v_signal.signal_type
      when 'SIGN_PERMIT' then 40
      when 'TENANT_IMPROVEMENT' then 25
      when 'FUTURE_OPENING' then 25
      when 'NEW_BUSINESS_REGISTRATION' then 12
      else 0
    end;
    v_days := case
      when v_signal.effective_at is null then null
      else floor(extract(epoch from (v_signal.effective_at - v_signal.observed_at)) / 86400)::integer
    end;
    v_timing := case
      when v_days between 7 and 45 then 20
      when v_days between 46 and 90 then 12
      when v_days < -90 then 2
      else 0
    end;
    v_fit := 5 + case
      when coalesce(v_signal.evidence ->> 'naics', '') ~ '^(44|45|62|71|72|81)'
        then 12
      else 0
    end;
    v_penalty := case
      when lower(coalesce(v_signal.evidence ->> 'status', '')) ~ '(final|installed)'
        then 20
      else 0
    end;
    v_total := greatest(0, least(100, v_intent + v_timing + v_fit + 4 - v_penalty));
    v_bucket := case
      when v_total >= 75 then 'HOT'
      when v_total >= 55 then 'REVIEW'
      when v_total >= 35 then 'NURTURE'
      else 'ARCHIVE'
    end;

    insert into app.opportunities (organization_id, business_name, stage)
    values (p_organization_id, v_signal.business_name, 'NEW')
    returning id into v_opportunity_id;

    insert into app.opportunity_signals (
      organization_id, opportunity_id, signal_id, linked_by_user_id
    ) values (
      p_organization_id, v_opportunity_id, v_signal.id, p_actor_user_id
    );

    insert into app.opportunity_score_versions (
      organization_id, opportunity_id, policy_version,
      intent_score, timing_score, fit_score, reachability_score,
      corroboration_score, penalty_score, total_score, bucket,
      input_signal_ids, input_hash, calculated_at
    ) values (
      p_organization_id, v_opportunity_id, 'phase1-v1',
      v_intent, v_timing, v_fit, 0,
      4, v_penalty, v_total, v_bucket,
      array[v_signal.id], v_signal.raw_hash, v_signal.observed_at
    );

    v_created := v_created + 1;
  end loop;

  return v_created;
end;
$$;

create function private.ingest_and_materialize_source_page(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_definition_id bigint,
  p_source_key text,
  p_records jsonb,
  p_next_cursor text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  logical_signals integer,
  opportunities_created integer,
  quarantined_count integer,
  replayed boolean
)
language plpgsql
set search_path = ''
as $$
declare
  v_ingest record;
  v_opportunities integer;
begin
  select * into v_ingest
  from private.ingest_source_page(
    p_organization_id, p_actor_user_id, p_source_definition_id,
    p_source_key, p_records, p_next_cursor, p_idempotency_key,
    p_command_hash, p_trace_id
  );

  v_opportunities := private.materialize_ingested_opportunities(
    p_organization_id, p_actor_user_id, p_source_key, p_records, p_trace_id
  );

  return query select
    v_ingest.logical_signals::integer,
    v_opportunities,
    v_ingest.quarantined_count::integer,
    v_ingest.replayed::boolean;
end;
$$;

create function private.authenticated_ingest_and_materialize_source_page(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_definition_id bigint,
  p_source_key text,
  p_records jsonb,
  p_next_cursor text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  logical_signals integer,
  opportunities_created integer,
  quarantined_count integer,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if not private.has_organization_role(
    p_organization_id, array['owner', 'admin']
  ) then
    raise exception using errcode = '42501', message = 'SOURCE_ADMIN_ROLE_REQUIRED';
  end if;
  return query select *
  from private.ingest_and_materialize_source_page(
    p_organization_id, p_actor_user_id, p_source_definition_id,
    p_source_key, p_records, p_next_cursor, p_idempotency_key,
    p_command_hash, p_trace_id
  );
end;
$$;

create function api.bootstrap_organization(
  p_actor_user_id uuid,
  p_name text,
  p_slug text,
  p_timezone text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  organization_id bigint,
  organization_name text,
  organization_slug text,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.bootstrap_organization(
    p_actor_user_id, p_name, p_slug, p_timezone,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.ingest_source_page(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_source_definition_id bigint,
  p_source_key text,
  p_records jsonb,
  p_next_cursor text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  logical_signals integer,
  opportunities_created integer,
  quarantined_count integer,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_ingest_and_materialize_source_page(
    p_organization_id, p_actor_user_id, p_source_definition_id,
    p_source_key, p_records, p_next_cursor, p_idempotency_key,
    p_command_hash, p_trace_id
  );
$$;

-- source: supabase/schemas/94_live_pipeline_grants.sql
revoke all on table private.organization_bootstrap_commands
from public, anon, authenticated;

revoke all on function private.bootstrap_organization(
  uuid, text, text, text, text, text, text
) from public, anon, authenticated;
revoke all on function private.materialize_ingested_opportunities(
  bigint, uuid, text, jsonb, text
) from public, anon, authenticated;
revoke all on function private.ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon, authenticated;
revoke all on function private.authenticated_ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon;

grant execute on function private.bootstrap_organization(
  uuid, text, text, text, text, text, text
) to authenticated;
grant execute on function private.ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to service_role;
grant execute on function private.authenticated_ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to authenticated;

revoke all on function api.bootstrap_organization(
  uuid, text, text, text, text, text, text
) from public, anon;
revoke all on function api.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon;

grant execute on function api.bootstrap_organization(
  uuid, text, text, text, text, text, text
) to authenticated;
grant execute on function api.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to authenticated;
