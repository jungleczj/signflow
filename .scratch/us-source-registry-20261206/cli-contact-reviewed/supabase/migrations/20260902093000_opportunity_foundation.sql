-- source: supabase/schemas/10_source_registry.sql
create table app.source_definitions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  source_key text not null,
  provider text not null,
  endpoint_url text not null,
  dataset_id text,
  license_decision text not null,
  license_url text,
  status text not null default 'disabled',
  refresh_interval_minutes integer not null default 1440,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint source_definitions_source_key_not_blank check (btrim(source_key) <> ''),
  constraint source_definitions_provider_not_blank check (btrim(provider) <> ''),
  constraint source_definitions_endpoint_https check (endpoint_url ~ '^https://'),
  constraint source_definitions_license_decision_check check (
    license_decision in ('PUBLIC_DOMAIN', 'APPROVED', 'DISABLED')
  ),
  constraint source_definitions_status_check check (
    status in ('enabled', 'disabled', 'quarantined')
  ),
  constraint source_definitions_refresh_positive check (refresh_interval_minutes > 0),
  constraint source_definitions_version_positive check (version > 0),
  constraint source_definitions_org_id_unique unique (organization_id, id),
  constraint source_definitions_org_key_unique unique (organization_id, source_key)
);

create index source_definitions_org_status_idx
on app.source_definitions (organization_id, status, source_key);

alter table app.source_definitions enable row level security;
alter table app.source_definitions force row level security;

create policy source_definitions_select
on app.source_definitions
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create policy source_definitions_insert
on app.source_definitions
for insert
to authenticated
with check (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);

create policy source_definitions_update
on app.source_definitions
for update
to authenticated
using (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
)
with check (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);

create policy source_definitions_delete
on app.source_definitions
for delete
to authenticated
using (
  (select private.has_organization_role(organization_id, array['owner', 'admin']))
);

-- source: supabase/schemas/11_signal_evidence.sql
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

-- source: supabase/schemas/12_opportunity.sql
create table app.opportunities (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  business_name text not null,
  stage text not null default 'NEW',
  assignee_user_id uuid,
  next_action text,
  next_action_due_at timestamptz,
  merged_into_opportunity_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint opportunities_business_name_not_blank check (btrim(business_name) <> ''),
  constraint opportunities_stage_check check (
    stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunities_version_positive check (version > 0),
  constraint opportunities_org_id_unique unique (organization_id, id),
  constraint opportunities_merged_target_check check (
    (stage = 'MERGED' and merged_into_opportunity_id is not null)
    or (stage <> 'MERGED' and merged_into_opportunity_id is null)
  ),
  constraint opportunities_no_self_merge check (merged_into_opportunity_id is distinct from id),
  constraint opportunities_assignee_membership_fk foreign key (
    organization_id,
    assignee_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunities_merged_into_fk foreign key (
    organization_id,
    merged_into_opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create index opportunities_org_stage_updated_idx
on app.opportunities (organization_id, stage, updated_at desc, id desc);

create index opportunities_assignee_user_id_idx
on app.opportunities (assignee_user_id)
where assignee_user_id is not null;

create index opportunities_org_merged_into_idx
on app.opportunities (organization_id, merged_into_opportunity_id)
where merged_into_opportunity_id is not null;

create table app.opportunity_signals (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  signal_id bigint not null,
  linked_by_user_id uuid not null,
  linked_at timestamptz not null default now(),
  constraint opportunity_signals_unique unique (organization_id, opportunity_id, signal_id),
  constraint opportunity_signals_opportunity_fk foreign key (
    organization_id,
    opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_signals_signal_fk foreign key (
    organization_id,
    signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint opportunity_signals_linked_by_membership_fk foreign key (
    organization_id,
    linked_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create function private.enforce_active_membership_reference()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  v_user_id := nullif(to_jsonb(new) ->> tg_argv[0], '')::uuid;
  if v_user_id is null then
    return new;
  end if;
  if not exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = new.organization_id
      and membership.user_id = v_user_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_active_membership_reference()
from public, anon, authenticated;

create trigger opportunities_active_assignee
before insert or update of organization_id, assignee_user_id on app.opportunities
for each row execute function private.enforce_active_membership_reference('assignee_user_id');

create trigger opportunity_signals_active_linker
before insert or update of organization_id, linked_by_user_id on app.opportunity_signals
for each row execute function private.enforce_active_membership_reference('linked_by_user_id');

create index opportunity_signals_org_opportunity_idx
on app.opportunity_signals (organization_id, opportunity_id);

create index opportunity_signals_org_signal_idx
on app.opportunity_signals (organization_id, signal_id);

alter table app.opportunities enable row level security;
alter table app.opportunities force row level security;
alter table app.opportunity_signals enable row level security;
alter table app.opportunity_signals force row level security;

create policy opportunities_select
on app.opportunities
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create policy opportunity_signals_select
on app.opportunity_signals
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

-- source: supabase/schemas/13_review.sql
create table app.opportunity_review_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  actor_user_id uuid not null,
  action text not null,
  from_stage text not null,
  to_stage text not null,
  expected_version bigint not null,
  resulting_version bigint not null,
  merge_target_opportunity_id bigint,
  reason text,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  occurred_at timestamptz not null default now(),
  constraint opportunity_review_events_action_check check (
    action in ('START_REVIEW', 'CONFIRM', 'REJECT', 'MERGE', 'SUPPRESS')
  ),
  constraint opportunity_review_events_from_stage_check check (
    from_stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunity_review_events_to_stage_check check (
    to_stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunity_review_events_version_check check (
    expected_version > 0 and resulting_version = expected_version + 1
  ),
  constraint opportunity_review_events_idempotency_not_blank check (
    btrim(idempotency_key) <> ''
  ),
  constraint opportunity_review_events_command_hash_not_blank check (
    btrim(command_hash) <> ''
  ),
  constraint opportunity_review_events_trace_not_blank check (btrim(trace_id) <> ''),
  constraint opportunity_review_events_merge_target_check check (
    (action = 'MERGE' and merge_target_opportunity_id is not null)
    or (action <> 'MERGE' and merge_target_opportunity_id is null)
  ),
  constraint opportunity_review_events_idempotency_unique unique (
    organization_id,
    idempotency_key
  ),
  constraint opportunity_review_events_opportunity_fk foreign key (
    organization_id,
    opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_review_events_actor_membership_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunity_review_events_merge_target_fk foreign key (
    organization_id,
    merge_target_opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create index opportunity_review_events_opportunity_time_idx
on app.opportunity_review_events (organization_id, opportunity_id, occurred_at desc, id desc);

create index opportunity_review_events_actor_user_id_idx
on app.opportunity_review_events (actor_user_id);

create index opportunity_review_events_org_merge_target_idx
on app.opportunity_review_events (organization_id, merge_target_opportunity_id)
where merge_target_opportunity_id is not null;

alter table app.opportunity_review_events enable row level security;
alter table app.opportunity_review_events force row level security;

create policy opportunity_review_events_select
on app.opportunity_review_events
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create trigger opportunity_review_events_active_actor
before insert or update of organization_id, actor_user_id on app.opportunity_review_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create function private.apply_opportunity_review(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_action text,
  p_expected_version bigint,
  p_merge_target_opportunity_id bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  resulting_stage text,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
set search_path = ''
as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_next_stage text;
  v_stored_hash text;
  v_stored_stage text;
  v_stored_version bigint;
  v_stored_opportunity_id bigint;
  v_stored_actor_user_id uuid;
  v_stored_action text;
  v_stored_expected_version bigint;
  v_stored_merge_target_opportunity_id bigint;
begin
  if p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'EXPECTED_VERSION_INVALID';
  end if;
  if btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'REVIEW_COMMAND_INVALID';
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

  select opportunity.stage, opportunity.version
  into v_current_stage, v_current_version
  from app.opportunities as opportunity
  where opportunity.organization_id = p_organization_id
    and opportunity.id = p_opportunity_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'OPPORTUNITY_NOT_FOUND';
  end if;

  select
    event.command_hash,
    event.to_stage,
    event.resulting_version,
    event.opportunity_id,
    event.actor_user_id,
    event.action,
    event.expected_version,
    event.merge_target_opportunity_id
  into
    v_stored_hash,
    v_stored_stage,
    v_stored_version,
    v_stored_opportunity_id,
    v_stored_actor_user_id,
    v_stored_action,
    v_stored_expected_version,
    v_stored_merge_target_opportunity_id
  from app.opportunity_review_events as event
  where event.organization_id = p_organization_id
    and event.idempotency_key = p_idempotency_key;

  if found then
    if v_stored_hash <> p_command_hash
       or v_stored_opportunity_id <> p_opportunity_id
       or v_stored_actor_user_id <> p_actor_user_id
       or v_stored_action <> p_action
       or v_stored_expected_version <> p_expected_version
       or v_stored_merge_target_opportunity_id is distinct from p_merge_target_opportunity_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored_stage, v_stored_version, true;
    return;
  end if;

  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  v_next_stage := case p_action
    when 'START_REVIEW' then 'REVIEW'
    when 'CONFIRM' then 'CONFIRMED'
    when 'REJECT' then 'REJECTED'
    when 'MERGE' then 'MERGED'
    when 'SUPPRESS' then 'SUPPRESSED'
    else null
  end;

  if v_next_stage is null then
    raise exception using errcode = '22023', message = 'REVIEW_ACTION_INVALID';
  end if;

  if not (
    (v_current_stage = 'NEW' and v_next_stage in ('REVIEW', 'REJECTED', 'SUPPRESSED'))
    or (v_current_stage = 'REVIEW' and v_next_stage in ('CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED'))
    or (v_current_stage = 'CONFIRMED' and v_next_stage = 'SUPPRESSED')
  ) then
    raise exception using errcode = '23514', message = 'ILLEGAL_TRANSITION';
  end if;

  if p_action = 'MERGE' then
    if p_merge_target_opportunity_id is null
       or p_merge_target_opportunity_id = p_opportunity_id
       or not exists (
         select 1
         from app.opportunities as target
         where target.organization_id = p_organization_id
           and target.id = p_merge_target_opportunity_id
       ) then
      raise exception using errcode = '23503', message = 'MERGE_TARGET_INVALID';
    end if;
  elsif p_merge_target_opportunity_id is not null then
    raise exception using errcode = '22023', message = 'MERGE_TARGET_NOT_ALLOWED';
  end if;

  update app.opportunities as opportunity
  set stage = v_next_stage,
      merged_into_opportunity_id = p_merge_target_opportunity_id,
      version = opportunity.version + 1,
      updated_at = now()
  where opportunity.organization_id = p_organization_id
    and opportunity.id = p_opportunity_id
    and opportunity.version = p_expected_version;

  if not found then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  insert into app.opportunity_review_events (
    organization_id, opportunity_id, actor_user_id, action, from_stage,
    to_stage, expected_version, resulting_version,
    merge_target_opportunity_id, reason, idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, p_action,
    v_current_stage, v_next_stage, p_expected_version, p_expected_version + 1,
    p_merge_target_opportunity_id, p_reason, p_idempotency_key,
    p_command_hash, p_trace_id
  );

  return query select v_next_stage, p_expected_version + 1, false;
end;
$$;

revoke all on function private.apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) from public, anon, authenticated;

grant execute on function private.apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) to service_role;

-- source: supabase/schemas/90_grants.sql
revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all sequences in schema app from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

grant select, insert, update, delete
on app.profiles, app.organizations, app.organization_members
to service_role;

grant select, insert, update, delete
on app.source_definitions,
  app.signals,
  app.opportunities,
  app.opportunity_signals,
  app.opportunity_review_events
to service_role;

grant select, insert
on private.raw_source_snapshots
to service_role;

grant select, update
on app.profiles, app.organizations
to authenticated;

grant select, insert, update, delete
on app.organization_members
to authenticated;

grant select
on app.source_definitions,
  app.signals,
  app.opportunities,
  app.opportunity_signals,
  app.opportunity_review_events
to authenticated;

grant usage, select
on all sequences in schema app
to service_role;

alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on tables from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;
