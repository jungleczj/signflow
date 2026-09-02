-- source: supabase/schemas/20_idempotency_outbox.sql
create table private.source_cursors (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_definition_id bigint not null,
  current_cursor text,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint source_cursors_org_source_unique unique (
    organization_id,
    source_definition_id
  ),
  constraint source_cursors_version_positive check (version > 0),
  constraint source_cursors_source_definition_fk foreign key (
    organization_id,
    source_definition_id
  ) references app.source_definitions (organization_id, id) on delete restrict
);

create table private.ingestion_commands (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_definition_id bigint not null,
  actor_user_id uuid not null,
  source_key text not null,
  idempotency_key text not null,
  command_hash text not null,
  next_cursor text,
  record_fingerprints jsonb not null,
  logical_signals integer not null,
  quarantined_count integer not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint ingestion_commands_source_key_not_blank check (btrim(source_key) <> ''),
  constraint ingestion_commands_idempotency_not_blank check (btrim(idempotency_key) <> ''),
  constraint ingestion_commands_hash_not_blank check (btrim(command_hash) <> ''),
  constraint ingestion_commands_trace_not_blank check (btrim(trace_id) <> ''),
  constraint ingestion_commands_fingerprints_array check (
    jsonb_typeof(record_fingerprints) = 'array'
  ),
  constraint ingestion_commands_counts_nonnegative check (
    logical_signals >= 0 and quarantined_count >= 0
  ),
  constraint ingestion_commands_org_key_unique unique (
    organization_id,
    idempotency_key
  ),
  constraint ingestion_commands_source_definition_fk foreign key (
    organization_id,
    source_definition_id
  ) references app.source_definitions (organization_id, id) on delete restrict,
  constraint ingestion_commands_actor_membership_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create trigger ingestion_commands_active_actor
before insert or update of organization_id, actor_user_id on private.ingestion_commands
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create table private.source_quarantine (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_definition_id bigint not null,
  source_record_id text,
  raw_hash text,
  reason text not null,
  raw_payload jsonb not null,
  response_headers jsonb not null default '{}'::jsonb,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint source_quarantine_reason_not_blank check (btrim(reason) <> ''),
  constraint source_quarantine_trace_not_blank check (btrim(trace_id) <> ''),
  constraint source_quarantine_source_definition_fk foreign key (
    organization_id,
    source_definition_id
  ) references app.source_definitions (organization_id, id) on delete restrict
);

create function private.reject_ingestion_evidence_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '55000', message = 'INGESTION_EVIDENCE_IMMUTABLE';
end;
$$;

revoke all on function private.reject_ingestion_evidence_mutation()
from public, anon, authenticated;

create trigger ingestion_commands_immutable
before update or delete on private.ingestion_commands
for each row execute function private.reject_ingestion_evidence_mutation();

create trigger source_quarantine_immutable
before update or delete on private.source_quarantine
for each row execute function private.reject_ingestion_evidence_mutation();

create table private.outbox_messages (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  topic text not null,
  aggregate_type text not null,
  aggregate_id bigint not null,
  payload jsonb not null,
  trace_id text not null,
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint outbox_messages_topic_not_blank check (btrim(topic) <> ''),
  constraint outbox_messages_aggregate_type_not_blank check (btrim(aggregate_type) <> ''),
  constraint outbox_messages_trace_not_blank check (btrim(trace_id) <> ''),
  constraint outbox_messages_attempts_bounded check (attempts between 0 and 3),
  constraint outbox_messages_payload_shape_check check (
    jsonb_typeof(payload) = 'object'
    and payload ?& array['organizationId', 'signalId', 'traceId']
    and payload - array['organizationId', 'signalId', 'traceId'] = '{}'::jsonb
    and jsonb_typeof(payload -> 'organizationId') = 'string'
    and jsonb_typeof(payload -> 'signalId') = 'string'
    and jsonb_typeof(payload -> 'traceId') = 'string'
  ),
  constraint outbox_messages_signal_unique unique (
    organization_id,
    topic,
    aggregate_type,
    aggregate_id
  ),
  constraint outbox_messages_signal_fk foreign key (
    organization_id,
    aggregate_id
  ) references app.signals (organization_id, id) on delete restrict
);

create index outbox_messages_pending_idx
on private.outbox_messages (available_at, id)
where published_at is null and attempts < 3;

alter table private.source_cursors enable row level security;
alter table private.source_cursors force row level security;
alter table private.ingestion_commands enable row level security;
alter table private.ingestion_commands force row level security;
alter table private.source_quarantine enable row level security;
alter table private.source_quarantine force row level security;
alter table private.outbox_messages enable row level security;
alter table private.outbox_messages force row level security;

-- source: supabase/schemas/21_source_health.sql
create table app.source_health (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_definition_id bigint not null,
  status text not null default 'NEVER_RUN',
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_trace_id text,
  consecutive_failures integer not null default 0,
  last_error_code text,
  updated_at timestamptz not null default now(),
  constraint source_health_status_check check (
    status in ('NEVER_RUN', 'HEALTHY', 'DEGRADED', 'QUARANTINED')
  ),
  constraint source_health_failures_nonnegative check (consecutive_failures >= 0),
  constraint source_health_org_source_unique unique (
    organization_id,
    source_definition_id
  ),
  constraint source_health_source_definition_fk foreign key (
    organization_id,
    source_definition_id
  ) references app.source_definitions (organization_id, id) on delete restrict
);

create index source_health_org_status_idx
on app.source_health (organization_id, status, updated_at desc);

alter table app.source_health enable row level security;
alter table app.source_health force row level security;

create policy source_health_select
on app.source_health
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create function private.ingest_source_page(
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
  quarantined_count integer,
  replayed boolean
)
language plpgsql
set search_path = ''
as $$
declare
  v_existing private.ingestion_commands%rowtype;
  v_record jsonb;
  v_signal jsonb;
  v_raw_snapshot_id bigint;
  v_signal_id bigint;
  v_signal_inserted integer;
  v_logical_signals integer := 0;
  v_quarantined integer := 0;
  v_fingerprints jsonb;
  v_source_license text;
  v_observed_at timestamptz;
  v_effective_at timestamptz;
  v_latitude numeric;
  v_longitude numeric;
begin
  if btrim(coalesce(p_source_key, '')) = ''
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'INGEST_COMMAND_INVALID';
  end if;
  if jsonb_typeof(p_records) <> 'array' or jsonb_array_length(p_records) > 1000 then
    raise exception using errcode = '22023', message = 'INGEST_RECORDS_INVALID';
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

  select definition.license_decision
  into v_source_license
  from app.source_definitions as definition
  where definition.organization_id = p_organization_id
    and definition.id = p_source_definition_id
    and definition.source_key = p_source_key
    and definition.status = 'enabled'
    and definition.license_decision in ('PUBLIC_DOMAIN', 'APPROVED')
  for update;
  if not found then
    raise exception using errcode = '55000', message = 'SOURCE_NOT_ENABLED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_organization_id::text || ':' || p_idempotency_key, 0)
  );

  select coalesce(
    jsonb_agg(
      jsonb_build_array(item.value ->> 'sourceRecordId', item.value ->> 'rawHash')
      order by item.ordinality
    ),
    '[]'::jsonb
  )
  into v_fingerprints
  from jsonb_array_elements(p_records) with ordinality as item(value, ordinality);

  select command.*
  into v_existing
  from private.ingestion_commands as command
  where command.organization_id = p_organization_id
    and command.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.command_hash <> p_command_hash
       or v_existing.source_definition_id <> p_source_definition_id
       or v_existing.actor_user_id <> p_actor_user_id
       or v_existing.source_key <> p_source_key
       or v_existing.next_cursor is distinct from p_next_cursor
       or v_existing.record_fingerprints <> v_fingerprints then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_existing.logical_signals, v_existing.quarantined_count, true;
    return;
  end if;

  insert into private.source_cursors (
    organization_id, source_definition_id, current_cursor
  ) values (
    p_organization_id, p_source_definition_id, null
  ) on conflict (organization_id, source_definition_id) do nothing;

  perform 1
  from private.source_cursors as cursor_row
  where cursor_row.organization_id = p_organization_id
    and cursor_row.source_definition_id = p_source_definition_id
  for update;

  for v_record in select value from jsonb_array_elements(p_records)
  loop
    v_signal := v_record -> 'signal';
    if jsonb_typeof(v_record) <> 'object'
       or jsonb_typeof(v_record -> 'rawPayload') <> 'object'
       or jsonb_typeof(v_signal) <> 'object'
       or btrim(coalesce(v_record ->> 'sourceRecordId', '')) = ''
       or btrim(coalesce(v_record ->> 'sourceUrl', '')) !~ '^https://'
       or btrim(coalesce(v_record ->> 'observedAt', '')) = ''
       or btrim(coalesce(v_record ->> 'rawHash', '')) = ''
       or coalesce(v_record ->> 'licenseDecision', '') <> v_source_license
       or btrim(coalesce(v_signal ->> 'signalType', '')) = '' then
      insert into private.source_quarantine (
        organization_id, source_definition_id, source_record_id, raw_hash,
        reason, raw_payload, response_headers, trace_id
      ) values (
        p_organization_id, p_source_definition_id,
        v_record ->> 'sourceRecordId', v_record ->> 'rawHash',
        coalesce(nullif(v_record ->> 'quarantineReason', ''), 'SCHEMA_DRIFT'),
        coalesce(v_record -> 'rawPayload', '{}'::jsonb),
        coalesce(v_record -> 'responseHeaders', '{}'::jsonb), p_trace_id
      );
      v_quarantined := v_quarantined + 1;
      continue;
    end if;

    begin
      v_observed_at := (v_record ->> 'observedAt')::timestamptz;
      v_effective_at := nullif(v_signal ->> 'effectiveAt', '')::timestamptz;
      v_latitude := nullif(v_signal ->> 'latitude', '')::numeric;
      v_longitude := nullif(v_signal ->> 'longitude', '')::numeric;
      if (v_latitude is null) <> (v_longitude is null)
         or v_latitude not between -90 and 90
         or v_longitude not between -180 and 180 then
        raise exception using errcode = '22023', message = 'NORMALIZED_VALUE_INVALID';
      end if;
    exception
      when invalid_datetime_format
        or datetime_field_overflow
        or invalid_text_representation
        or numeric_value_out_of_range
        or invalid_parameter_value then
        insert into private.source_quarantine (
          organization_id, source_definition_id, source_record_id, raw_hash,
          reason, raw_payload, response_headers, trace_id
        ) values (
          p_organization_id, p_source_definition_id,
          v_record ->> 'sourceRecordId', v_record ->> 'rawHash',
          'NORMALIZED_VALUE_INVALID', coalesce(v_record -> 'rawPayload', '{}'::jsonb),
          coalesce(v_record -> 'responseHeaders', '{}'::jsonb), p_trace_id
        );
        v_quarantined := v_quarantined + 1;
        continue;
    end;

    insert into private.raw_source_snapshots (
      organization_id, source_definition_id, source_key, source_record_id,
      source_url, observed_at, raw_hash, license_decision, license_url,
      response_headers, raw_payload
    ) values (
      p_organization_id, p_source_definition_id, p_source_key,
      v_record ->> 'sourceRecordId', v_record ->> 'sourceUrl',
      v_observed_at, v_record ->> 'rawHash',
      v_record ->> 'licenseDecision', v_record ->> 'licenseUrl',
      coalesce(v_record -> 'responseHeaders', '{}'::jsonb),
      v_record -> 'rawPayload'
    ) on conflict (
      organization_id, source_key, source_record_id, raw_hash
    ) do nothing;

    select snapshot.id
    into v_raw_snapshot_id
    from private.raw_source_snapshots as snapshot
    where snapshot.organization_id = p_organization_id
      and snapshot.source_key = p_source_key
      and snapshot.source_record_id = v_record ->> 'sourceRecordId'
      and snapshot.raw_hash = v_record ->> 'rawHash';

    v_signal_id := null;
    insert into app.signals (
      organization_id, raw_snapshot_id, source_key, source_record_id,
      source_url, observed_at, effective_at, raw_hash, license_decision,
      signal_type, business_name, address_line_1, city, state, postal_code,
      latitude, longitude, location, evidence
    ) values (
      p_organization_id, v_raw_snapshot_id, p_source_key,
      v_record ->> 'sourceRecordId', v_record ->> 'sourceUrl',
      v_observed_at, v_effective_at,
      v_record ->> 'rawHash', v_record ->> 'licenseDecision',
      v_signal ->> 'signalType', v_signal ->> 'businessName',
      v_signal ->> 'addressLine1', v_signal ->> 'city', v_signal ->> 'state',
      v_signal ->> 'postalCode', v_latitude, v_longitude,
      case
        when v_latitude is not null and v_longitude is not null
          then extensions.st_setsrid(
            extensions.st_makepoint(v_longitude, v_latitude), 4326
          )::extensions.geography
        else null
      end,
      coalesce(v_signal -> 'evidence', '{}'::jsonb)
    ) on conflict (
      organization_id, source_key, source_record_id, raw_hash
    ) do nothing
    returning id into v_signal_id;
    get diagnostics v_signal_inserted = row_count;

    if v_signal_inserted = 1 then
      v_logical_signals := v_logical_signals + 1;
      insert into private.outbox_messages (
        organization_id, topic, aggregate_type, aggregate_id, payload, trace_id
      ) values (
        p_organization_id, 'SignalObserved', 'signal', v_signal_id,
        jsonb_build_object(
          'organizationId', p_organization_id::text,
          'signalId', v_signal_id::text,
          'traceId', p_trace_id
        ),
        p_trace_id
      ) on conflict (
        organization_id, topic, aggregate_type, aggregate_id
      ) do nothing;
    end if;
  end loop;

  update private.source_cursors as cursor_row
  set current_cursor = p_next_cursor,
      version = cursor_row.version + 1,
      updated_at = now()
  where cursor_row.organization_id = p_organization_id
    and cursor_row.source_definition_id = p_source_definition_id;

  insert into private.ingestion_commands (
    organization_id, source_definition_id, actor_user_id, source_key,
    idempotency_key, command_hash, next_cursor, record_fingerprints,
    logical_signals, quarantined_count, trace_id
  ) values (
    p_organization_id, p_source_definition_id, p_actor_user_id, p_source_key,
    p_idempotency_key, p_command_hash, p_next_cursor, v_fingerprints,
    v_logical_signals, v_quarantined, p_trace_id
  );

  insert into app.source_health (
    organization_id, source_definition_id, status, last_attempt_at,
    last_success_at, last_trace_id, consecutive_failures, last_error_code
  ) values (
    p_organization_id, p_source_definition_id, 'HEALTHY', now(), now(),
    p_trace_id, 0, null
  ) on conflict (organization_id, source_definition_id) do update
  set status = 'HEALTHY',
      last_attempt_at = excluded.last_attempt_at,
      last_success_at = excluded.last_success_at,
      last_trace_id = excluded.last_trace_id,
      consecutive_failures = 0,
      last_error_code = null,
      updated_at = now();

  return query select v_logical_signals, v_quarantined, false;
end;
$$;

revoke all on function private.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon, authenticated;

grant execute on function private.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to service_role;

-- source: supabase/schemas/91_ingestion_grants.sql
revoke all on private.source_cursors,
  private.ingestion_commands,
  private.source_quarantine,
  private.outbox_messages
from public, anon, authenticated;

revoke all on app.source_health from public, anon, authenticated;

grant select, insert, update
on private.source_cursors,
  private.outbox_messages
to service_role;

grant select, insert
on private.ingestion_commands,
  private.source_quarantine
to service_role;

grant select, insert, update
on app.source_health
to service_role;

grant select
on app.source_health
to authenticated;
