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
