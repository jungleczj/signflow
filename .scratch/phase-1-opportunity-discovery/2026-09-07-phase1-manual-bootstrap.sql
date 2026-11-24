-- SignFlow Phase 1 手动 Bootstrap Migration
-- 生成日期：2026-09-07
-- 项目：cqgahycxekkmjgowwldo
--
-- 事实源：supabase/migrations/ 下按文件名排序的 8 个 SQL migration。
-- 此文件仅是供 Supabase SQL Editor 一次性执行的机械合并副本，不是新的第 9 个 migration。
-- 请整份一次执行；任一语句失败时事务会回滚。
-- 若目标库已存在这些对象，重复执行会因对象已存在而失败并回滚，这是预期的保护行为。
-- SQL Editor 执行成功不会自动写入 Supabase CLI migration history；执行后请通知我进行只读一致性验证。
-- 禁止拆段执行、禁止忽略错误、禁止修改为 DROP/TRUNCATE/RESET。

begin;
select pg_advisory_xact_lock(hashtext('signflow-phase1-manual-bootstrap'));

-- ============================================================================
-- SOURCE: supabase/migrations/20260901082446_phase1_platform.sql
-- ============================================================================

create schema if not exists app;
create schema if not exists private;

create extension if not exists postgis with schema extensions;
create extension if not exists pgtap with schema extensions;

revoke all on schema app from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

grant usage on schema app to authenticated;
grant usage on schema private to authenticated;
grant usage on schema private to service_role;

create table app.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (
    display_name is null or btrim(display_name) <> ''
  ),
  constraint profiles_status_check check (status in ('active', 'disabled'))
);

create table app.organizations (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null,
  timezone text not null default 'UTC',
  currency text not null default 'USD',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organizations_name_not_blank check (btrim(name) <> ''),
  constraint organizations_slug_format check (
    slug = lower(slug)
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  constraint organizations_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint organizations_status_check check (status in ('active', 'disabled')),
  constraint organizations_version_positive check (version > 0),
  constraint organizations_slug_unique unique (slug)
);

create table app.organization_members (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organization_members_role_check check (
    role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor', 'viewer')
  ),
  constraint organization_members_status_check check (status in ('active', 'disabled')),
  constraint organization_members_version_positive check (version > 0),
  constraint organization_members_org_user_unique unique (organization_id, user_id)
);

create index organization_members_user_status_org_idx
on app.organization_members (user_id, status, organization_id);

create index organization_members_organization_id_idx
on app.organization_members (organization_id);

alter table app.profiles enable row level security;
alter table app.profiles force row level security;
alter table app.organizations enable row level security;
alter table app.organizations force row level security;
alter table app.organization_members enable row level security;
alter table app.organization_members force row level security;

create or replace function private.has_active_membership(requested_organization_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = requested_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
  );
$$;

create or replace function private.has_organization_role(
  requested_organization_id bigint,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = requested_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and membership.role = any (allowed_roles)
  );
$$;

revoke all on function private.has_active_membership(bigint) from public, anon;
revoke all on function private.has_organization_role(bigint, text[]) from public, anon;
grant execute on function private.has_active_membership(bigint) to authenticated;
grant execute on function private.has_organization_role(bigint, text[]) to authenticated;

create policy profiles_select
on app.profiles
for select
to authenticated
using (id = (select auth.uid()));

create policy profiles_update
on app.profiles
for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy organizations_select
on app.organizations
for select
to authenticated
using (private.has_active_membership(id));

create policy organizations_update
on app.organizations
for update
to authenticated
using (private.has_organization_role(id, array['owner', 'admin']))
with check (private.has_organization_role(id, array['owner', 'admin']));

create policy organization_members_select
on app.organization_members
for select
to authenticated
using (private.has_active_membership(organization_id));

create policy organization_members_insert
on app.organization_members
for insert
to authenticated
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy organization_members_update
on app.organization_members
for update
to authenticated
using (
  private.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy organization_members_delete
on app.organization_members
for delete
to authenticated
using (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all sequences in schema app from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

grant select, insert, update, delete
on app.profiles, app.organizations, app.organization_members
to service_role;

grant select, update
on app.profiles, app.organizations
to authenticated;

grant select, insert, update, delete
on app.organization_members
to authenticated;

grant usage, select
on all sequences in schema app
to service_role;

alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on tables from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;

-- ============================================================================
-- SOURCE: supabase/migrations/20260902093000_opportunity_foundation.sql
-- ============================================================================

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

-- ============================================================================
-- SOURCE: supabase/migrations/20260902110000_ingestion_foundation.sql
-- ============================================================================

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

-- ============================================================================
-- SOURCE: supabase/migrations/20260903090000_review_scoring.sql
-- ============================================================================

-- source: supabase/schemas/22_review_scoring.sql
create table private.opportunity_score_policies (
  version text primary key,
  policy jsonb not null,
  created_at timestamptz not null default now(),
  constraint opportunity_score_policy_version_not_blank check (btrim(version) <> ''),
  constraint opportunity_score_policy_object check (jsonb_typeof(policy) = 'object')
);

insert into private.opportunity_score_policies (version, policy)
values (
  'phase1-v1',
  '{
    "intent":{"SIGN_PERMIT":40,"TENANT_IMPROVEMENT":25,"FUTURE_OPENING":25,"NEW_BUSINESS_REGISTRATION":12},
    "timing":{"days_7_45":20,"days_46_90":12,"older_than_90_days":2},
    "fit":{"industry":12,"multi_location":8,"service_radius":5,"maximum":20},
    "reachability":{"website_and_phone":6,"public_business_email":4,"maximum":10},
    "corroboration":{"single_source":4,"multiple_sources":10},
    "penalties":{"applicant_is_sign_company":30,"final_or_installed":20,"permanently_closed":50,"duplicate":100},
    "buckets":{"hot":75,"review":55,"nurture":35}
  }'::jsonb
);

create table app.entity_match_candidates (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  left_signal_id bigint not null,
  right_signal_id bigint not null,
  confidence_bps integer not null,
  reasons jsonb not null,
  decision text not null default 'PENDING',
  decided_by_user_id uuid,
  decision_reason text,
  decided_at timestamptz,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  constraint entity_match_candidates_confidence_check check (confidence_bps between 0 and 10000),
  constraint entity_match_candidates_reasons_array check (jsonb_typeof(reasons) = 'array'),
  constraint entity_match_candidates_decision_check check (
    decision in ('PENDING', 'SAME_ENTITY', 'DIFFERENT_ENTITY')
  ),
  constraint entity_match_candidates_canonical_pair check (left_signal_id < right_signal_id),
  constraint entity_match_candidates_decision_fields_check check (
    (decision = 'PENDING' and decided_by_user_id is null and decision_reason is null and decided_at is null)
    or (
      decision <> 'PENDING'
      and decided_by_user_id is not null
      and btrim(coalesce(decision_reason, '')) <> ''
      and decided_at is not null
    )
  ),
  constraint entity_match_candidates_pair_unique unique (
    organization_id, left_signal_id, right_signal_id
  ),
  constraint entity_match_candidates_left_signal_fk foreign key (
    organization_id, left_signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint entity_match_candidates_right_signal_fk foreign key (
    organization_id, right_signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint entity_match_candidates_decider_fk foreign key (
    organization_id, decided_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.opportunity_score_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  policy_version text not null references private.opportunity_score_policies (version) on delete restrict,
  intent_score integer not null,
  timing_score integer not null,
  fit_score integer not null,
  reachability_score integer not null,
  corroboration_score integer not null,
  penalty_score integer not null,
  total_score integer not null,
  bucket text not null,
  input_signal_ids bigint[] not null,
  input_hash text not null,
  calculated_at timestamptz not null default now(),
  constraint opportunity_score_components_check check (
    intent_score between 0 and 40
    and timing_score between 0 and 20
    and fit_score between 0 and 20
    and reachability_score between 0 and 10
    and corroboration_score between 0 and 10
    and penalty_score >= 0
  ),
  constraint opportunity_score_total_check check (
    total_score = greatest(
      0,
      least(100, intent_score + timing_score + fit_score + reachability_score + corroboration_score - penalty_score)
    )
  ),
  constraint opportunity_score_bucket_check check (
    (total_score >= 75 and bucket = 'HOT')
    or (total_score between 55 and 74 and bucket = 'REVIEW')
    or (total_score between 35 and 54 and bucket = 'NURTURE')
    or (total_score between 0 and 34 and bucket = 'ARCHIVE')
  ),
  constraint opportunity_score_inputs_nonempty check (cardinality(input_signal_ids) > 0),
  constraint opportunity_score_input_hash_not_blank check (btrim(input_hash) <> ''),
  constraint opportunity_score_version_unique unique (
    organization_id, opportunity_id, policy_version, input_hash
  ),
  constraint opportunity_score_opportunity_fk foreign key (
    organization_id, opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create table app.entity_suppressions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  entity_kind text not null,
  entity_key text not null,
  actor_user_id uuid not null,
  reason text not null,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  resulting_version bigint,
  suppressed_at timestamptz not null default now(),
  constraint entity_suppressions_kind_check check (
    entity_kind in ('OPPORTUNITY', 'BUSINESS_ENTITY', 'CONTACT', 'DOMAIN', 'PHONE', 'EMAIL')
  ),
  constraint entity_suppressions_key_not_blank check (btrim(entity_key) <> ''),
  constraint entity_suppressions_reason_not_blank check (btrim(reason) <> ''),
  constraint entity_suppressions_idempotency_not_blank check (btrim(idempotency_key) <> ''),
  constraint entity_suppressions_hash_not_blank check (btrim(command_hash) <> ''),
  constraint entity_suppressions_trace_not_blank check (btrim(trace_id) <> ''),
  constraint entity_suppressions_entity_unique unique (organization_id, entity_kind, entity_key),
  constraint entity_suppressions_idempotency_unique unique (organization_id, idempotency_key),
  constraint entity_suppressions_actor_fk foreign key (
    organization_id, actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.opportunity_operation_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  actor_user_id uuid not null,
  operation text not null,
  expected_version bigint not null,
  resulting_version bigint not null,
  assignee_user_id uuid,
  next_action text,
  next_action_due_at timestamptz,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  occurred_at timestamptz not null default now(),
  constraint opportunity_operation_check check (operation in ('ASSIGN', 'SET_NEXT_ACTION')),
  constraint opportunity_operation_version_check check (
    expected_version > 0 and resulting_version = expected_version + 1
  ),
  constraint opportunity_operation_payload_check check (
    (operation = 'ASSIGN' and assignee_user_id is not null and next_action is null and next_action_due_at is null)
    or (
      operation = 'SET_NEXT_ACTION'
      and assignee_user_id is null
      and btrim(coalesce(next_action, '')) <> ''
      and next_action_due_at is not null
    )
  ),
  constraint opportunity_operation_idempotency_unique unique (organization_id, idempotency_key),
  constraint opportunity_operation_opportunity_fk foreign key (
    organization_id, opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_operation_actor_fk foreign key (
    organization_id, actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunity_operation_assignee_fk foreign key (
    organization_id, assignee_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

alter table app.opportunity_review_events add constraint opportunity_review_reason_required check (
  action not in ('REJECT', 'MERGE', 'SUPPRESS') or btrim(coalesce(reason, '')) <> ''
);

create function private.reject_score_version_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'SCORE_VERSION_IMMUTABLE';
end;
$$;

create function private.reject_suppression_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'SUPPRESSION_IMMUTABLE';
end;
$$;

create trigger opportunity_score_versions_immutable
before update or delete on app.opportunity_score_versions
for each row execute function private.reject_score_version_mutation();

create trigger entity_suppressions_immutable
before update or delete on app.entity_suppressions
for each row execute function private.reject_suppression_mutation();

create trigger entity_match_candidates_active_decider
before insert or update of organization_id, decided_by_user_id on app.entity_match_candidates
for each row execute function private.enforce_active_membership_reference('decided_by_user_id');

create trigger entity_suppressions_active_actor
before insert on app.entity_suppressions
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create trigger opportunity_operation_events_active_actor
before insert on app.opportunity_operation_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create function private.reject_opportunity_merge_cycle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.merged_into_opportunity_id is null then return new; end if;
  if exists (
    with recursive chain as (
      select target.id, target.merged_into_opportunity_id
      from app.opportunities as target
      where target.organization_id = new.organization_id
        and target.id = new.merged_into_opportunity_id
      union
      select target.id, target.merged_into_opportunity_id
      from app.opportunities as target
      join chain on target.id = chain.merged_into_opportunity_id
      where target.organization_id = new.organization_id
    )
    select 1 from chain where id = new.id
  ) then
    raise exception using errcode = '23514', message = 'MERGE_CYCLE_REJECTED';
  end if;
  return new;
end;
$$;

create trigger opportunities_merge_cycle
before update of merged_into_opportunity_id on app.opportunities
for each row execute function private.reject_opportunity_merge_cycle();

create function private.apply_opportunity_operation(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_operation text,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql set search_path = '' as $$
declare
  v_current_version bigint;
  v_stored app.opportunity_operation_events%rowtype;
begin
  if p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'OPERATION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organization_members
    where organization_id=p_organization_id and user_id=p_actor_user_id and status='active'
  ) then raise exception using errcode='42501', message='ACTIVE_MEMBERSHIP_REQUIRED'; end if;

  select * into v_stored from app.opportunity_operation_events
  where organization_id=p_organization_id and idempotency_key=p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.opportunity_id <> p_opportunity_id
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.operation <> p_operation
       or v_stored.expected_version <> p_expected_version
       or v_stored.assignee_user_id is distinct from p_assignee_user_id
       or v_stored.next_action is distinct from p_next_action
       or v_stored.next_action_due_at is distinct from p_next_action_due_at then
      raise exception using errcode='23505', message='IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select version into v_current_version from app.opportunities
  where organization_id=p_organization_id and id=p_opportunity_id for update;
  if not found then raise exception using errcode='P0002', message='OPPORTUNITY_NOT_FOUND'; end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode='40001', message='VERSION_CONFLICT';
  end if;
  if exists (
    select 1 from app.entity_suppressions
    where organization_id=p_organization_id
      and entity_kind='OPPORTUNITY' and entity_key=p_opportunity_id::text
  ) then raise exception using errcode='55000', message='SUPPRESSION_ACTIVE'; end if;

  if p_operation = 'ASSIGN' then
    if p_assignee_user_id is null or p_next_action is not null or p_next_action_due_at is not null
       or not exists (
         select 1 from app.organization_members
         where organization_id=p_organization_id and user_id=p_assignee_user_id and status='active'
       ) then raise exception using errcode='22023', message='ASSIGNMENT_INVALID'; end if;
    update app.opportunities set assignee_user_id=p_assignee_user_id,
      version=version+1, updated_at=now()
    where organization_id=p_organization_id and id=p_opportunity_id;
  elsif p_operation = 'SET_NEXT_ACTION' then
    if p_assignee_user_id is not null or btrim(coalesce(p_next_action,''))=''
       or p_next_action_due_at is null then
      raise exception using errcode='22023', message='NEXT_ACTION_INVALID';
    end if;
    update app.opportunities set next_action=p_next_action,
      next_action_due_at=p_next_action_due_at, version=version+1, updated_at=now()
    where organization_id=p_organization_id and id=p_opportunity_id;
  else raise exception using errcode='22023', message='OPERATION_INVALID';
  end if;

  insert into app.opportunity_operation_events (
    organization_id, opportunity_id, actor_user_id, operation,
    expected_version, resulting_version, assignee_user_id, next_action,
    next_action_due_at, idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, p_operation,
    p_expected_version, p_expected_version+1, p_assignee_user_id, p_next_action,
    p_next_action_due_at, p_idempotency_key, p_command_hash, p_trace_id
  );
  return query select p_expected_version+1, false;
end;
$$;

create function private.suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql set search_path = '' as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_stored app.entity_suppressions%rowtype;
begin
  if p_expected_version < 1 or btrim(coalesce(p_reason,''))=''
     or btrim(coalesce(p_idempotency_key,''))=''
     or btrim(coalesce(p_command_hash,''))=''
     or btrim(coalesce(p_trace_id,''))='' then
    raise exception using errcode='22023', message='SUPPRESSION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organization_members
    where organization_id=p_organization_id and user_id=p_actor_user_id and status='active'
  ) then raise exception using errcode='42501', message='ACTIVE_MEMBERSHIP_REQUIRED'; end if;

  select * into v_stored from app.entity_suppressions
  where organization_id=p_organization_id and idempotency_key=p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.entity_kind <> 'OPPORTUNITY'
       or v_stored.entity_key <> p_opportunity_id::text
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.reason <> p_reason then
      raise exception using errcode='23505', message='IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select stage, version into v_current_stage, v_current_version
  from app.opportunities
  where organization_id=p_organization_id and id=p_opportunity_id for update;
  if not found then raise exception using errcode='P0002', message='OPPORTUNITY_NOT_FOUND'; end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode='40001', message='VERSION_CONFLICT';
  end if;
  if v_current_stage not in ('NEW','REVIEW','CONFIRMED') then
    raise exception using errcode='23514', message='ILLEGAL_TRANSITION';
  end if;

  insert into app.entity_suppressions (
    organization_id, entity_kind, entity_key, actor_user_id, reason,
    idempotency_key, command_hash, trace_id, resulting_version
  ) values (
    p_organization_id, 'OPPORTUNITY', p_opportunity_id::text,
    p_actor_user_id, p_reason, p_idempotency_key, p_command_hash,
    p_trace_id, p_expected_version+1
  );
  update app.opportunities set stage='SUPPRESSED', version=version+1, updated_at=now()
  where organization_id=p_organization_id and id=p_opportunity_id;
  insert into app.opportunity_review_events (
    organization_id, opportunity_id, actor_user_id, action, from_stage,
    to_stage, expected_version, resulting_version, reason,
    idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, 'SUPPRESS',
    v_current_stage, 'SUPPRESSED', p_expected_version, p_expected_version+1,
    p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
  return query select p_expected_version+1, false;
end;
$$;

alter table app.entity_match_candidates enable row level security;
alter table app.entity_match_candidates force row level security;
alter table app.opportunity_score_versions enable row level security;
alter table app.opportunity_score_versions force row level security;
alter table app.entity_suppressions enable row level security;
alter table app.entity_suppressions force row level security;
alter table app.opportunity_operation_events enable row level security;
alter table app.opportunity_operation_events force row level security;

create policy entity_match_candidates_select on app.entity_match_candidates
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy opportunity_score_versions_select on app.opportunity_score_versions
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy entity_suppressions_select on app.entity_suppressions
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy opportunity_operation_events_select on app.opportunity_operation_events
for select to authenticated using ((select private.has_active_membership(organization_id)));

revoke all on function private.reject_score_version_mutation() from public, anon, authenticated;
revoke all on function private.reject_suppression_mutation() from public, anon, authenticated;
revoke all on function private.reject_opportunity_merge_cycle() from public, anon, authenticated;
revoke all on function private.apply_opportunity_operation(
  bigint,bigint,uuid,text,bigint,uuid,text,timestamptz,text,text,text
) from public, anon, authenticated;
revoke all on function private.suppress_opportunity(
  bigint,bigint,uuid,bigint,text,text,text,text
) from public, anon, authenticated;
grant execute on function private.apply_opportunity_operation(
  bigint,bigint,uuid,text,bigint,uuid,text,timestamptz,text,text,text
) to service_role;
grant execute on function private.suppress_opportunity(
  bigint,bigint,uuid,bigint,text,text,text,text
) to service_role;

-- source: supabase/schemas/92_review_scoring_grants.sql
revoke all on table app.entity_match_candidates from anon, authenticated;
revoke all on table app.opportunity_score_versions from anon, authenticated;
revoke all on table app.entity_suppressions from anon, authenticated;
revoke all on table app.opportunity_operation_events from anon, authenticated;

grant select on table app.entity_match_candidates to authenticated;
grant select on table app.opportunity_score_versions to authenticated;
grant select on table app.entity_suppressions to authenticated;
grant select on table app.opportunity_operation_events to authenticated;

-- ============================================================================
-- SOURCE: supabase/migrations/20260904090000_data_api.sql
-- ============================================================================

-- source: supabase/schemas/23_data_api.sql
create schema if not exists api;

create view api.active_memberships
with (security_invoker = true)
as
select
  membership.organization_id,
  organization.name as organization_name,
  organization.slug as organization_slug,
  membership.user_id,
  membership.role,
  membership.status
from app.organization_members as membership
join app.organizations as organization
  on organization.id = membership.organization_id
where membership.status = 'active'
  and organization.status = 'active';

create view api.opportunities
with (security_invoker = true)
as
select
  opportunity.id,
  opportunity.organization_id,
  opportunity.business_name,
  opportunity.stage,
  opportunity.assignee_user_id,
  opportunity.next_action,
  opportunity.next_action_due_at,
  opportunity.merged_into_opportunity_id,
  opportunity.version,
  opportunity.created_at,
  opportunity.updated_at,
  score.total_score,
  score.bucket as score_bucket,
  score.policy_version as score_policy_version,
  score.calculated_at as score_calculated_at,
  score.breakdown as score_breakdown,
  evidence.primary_signal_type,
  evidence.address_line_1,
  evidence.city,
  evidence.state,
  evidence.postal_code,
  evidence.latitude,
  evidence.longitude,
  evidence.evidence_count,
  evidence.source_count
from app.opportunities as opportunity
left join lateral (
  select
    version.total_score,
    version.bucket,
    version.policy_version,
    version.calculated_at,
    jsonb_build_object(
      'intent', version.intent_score,
      'timing', version.timing_score,
      'fit', version.fit_score,
      'reachability', version.reachability_score,
      'corroboration', version.corroboration_score,
      'penalty', version.penalty_score
    ) as breakdown
  from app.opportunity_score_versions as version
  where version.organization_id = opportunity.organization_id
    and version.opportunity_id = opportunity.id
  order by version.calculated_at desc, version.id desc
  limit 1
) as score on true
left join lateral (
  select
    (array_agg(signal.signal_type order by signal.observed_at desc, signal.id desc))[1]
      as primary_signal_type,
    (array_agg(signal.address_line_1 order by signal.observed_at desc, signal.id desc))[1]
      as address_line_1,
    (array_agg(signal.city order by signal.observed_at desc, signal.id desc))[1]
      as city,
    (array_agg(signal.state order by signal.observed_at desc, signal.id desc))[1]
      as state,
    (array_agg(signal.postal_code order by signal.observed_at desc, signal.id desc))[1]
      as postal_code,
    (array_agg(signal.latitude order by signal.observed_at desc, signal.id desc))[1]
      as latitude,
    (array_agg(signal.longitude order by signal.observed_at desc, signal.id desc))[1]
      as longitude,
    count(*)::integer as evidence_count,
    count(distinct signal.source_key)::integer as source_count
  from app.opportunity_signals as link
  join app.signals as signal
    on signal.organization_id = link.organization_id
   and signal.id = link.signal_id
  where link.organization_id = opportunity.organization_id
    and link.opportunity_id = opportunity.id
) as evidence on true;

create view api.opportunity_evidence
with (security_invoker = true)
as
select
  link.organization_id,
  link.opportunity_id,
  signal.id as signal_id,
  signal.signal_type,
  signal.business_name,
  signal.source_key,
  definition.provider as source_provider,
  signal.source_record_id,
  signal.source_url,
  signal.observed_at,
  signal.effective_at,
  signal.raw_hash,
  signal.license_decision,
  definition.license_url,
  signal.address_line_1,
  signal.city,
  signal.state,
  signal.postal_code,
  signal.latitude,
  signal.longitude,
  signal.evidence,
  link.linked_at
from app.opportunity_signals as link
join app.signals as signal
  on signal.organization_id = link.organization_id
 and signal.id = link.signal_id
join app.source_definitions as definition
  on definition.organization_id = signal.organization_id
 and definition.source_key = signal.source_key;

create view api.opportunity_scores
with (security_invoker = true)
as
select
  version.id,
  version.organization_id,
  version.opportunity_id,
  version.policy_version,
  version.intent_score,
  version.timing_score,
  version.fit_score,
  version.reachability_score,
  version.corroboration_score,
  version.penalty_score,
  version.total_score,
  version.bucket,
  version.input_signal_ids,
  version.input_hash,
  version.calculated_at
from app.opportunity_score_versions as version;

create view api.entity_match_candidates
with (security_invoker = true)
as
select
  candidate.id,
  candidate.organization_id,
  candidate.left_signal_id,
  candidate.right_signal_id,
  candidate.confidence_bps,
  candidate.reasons,
  candidate.decision,
  candidate.decided_by_user_id,
  candidate.decision_reason,
  candidate.decided_at,
  candidate.version,
  candidate.created_at
from app.entity_match_candidates as candidate;

create view api.source_health
with (security_invoker = true)
as
select
  health.id,
  health.organization_id,
  health.source_definition_id,
  definition.source_key,
  definition.provider,
  definition.status as source_status,
  definition.license_decision,
  health.status,
  health.last_attempt_at,
  health.last_success_at,
  health.last_trace_id,
  health.consecutive_failures,
  health.last_error_code,
  health.updated_at
from app.source_health as health
join app.source_definitions as definition
  on definition.organization_id = health.organization_id
 and definition.id = health.source_definition_id;

create function private.authenticated_apply_opportunity_review(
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
returns table (resulting_stage text, resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.apply_opportunity_review(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_action,
    p_expected_version, p_merge_target_opportunity_id, p_reason,
    p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function private.authenticated_apply_opportunity_operation(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_operation text,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.apply_opportunity_operation(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_operation,
    p_expected_version, p_assignee_user_id, p_next_action,
    p_next_action_due_at, p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function private.authenticated_suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.suppress_opportunity(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_expected_version,
    p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function api.review_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_action text,
  p_expected_version bigint,
  p_merge_target_opportunity_id bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_stage text, resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_review(
    p_organization_id, p_opportunity_id, (select auth.uid()), p_action,
    p_expected_version, p_merge_target_opportunity_id, p_reason,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.assign_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_operation(
    p_organization_id, p_opportunity_id, (select auth.uid()), 'ASSIGN',
    p_expected_version, p_assignee_user_id, null, null,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.set_opportunity_next_action(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_operation(
    p_organization_id, p_opportunity_id, (select auth.uid()), 'SET_NEXT_ACTION',
    p_expected_version, null, p_next_action, p_next_action_due_at,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_suppress_opportunity(
    p_organization_id, p_opportunity_id, (select auth.uid()),
    p_expected_version, p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

-- source: supabase/schemas/93_data_api_grants.sql
revoke all on schema api from public, anon;
grant usage on schema api to authenticated, service_role;

revoke all on table
  api.active_memberships,
  api.opportunities,
  api.opportunity_evidence,
  api.opportunity_scores,
  api.entity_match_candidates,
  api.source_health
from public, anon;

grant select on table
  api.active_memberships,
  api.opportunities,
  api.opportunity_evidence,
  api.opportunity_scores,
  api.entity_match_candidates,
  api.source_health
to authenticated, service_role;

revoke all on function private.authenticated_apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) from public, anon;
revoke all on function private.authenticated_apply_opportunity_operation(
  bigint, bigint, uuid, text, bigint, uuid, text, timestamptz, text, text, text
) from public, anon;
revoke all on function private.authenticated_suppress_opportunity(
  bigint, bigint, uuid, bigint, text, text, text, text
) from public, anon;

grant usage on schema private to authenticated;
grant execute on function private.authenticated_apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) to authenticated;
grant execute on function private.authenticated_apply_opportunity_operation(
  bigint, bigint, uuid, text, bigint, uuid, text, timestamptz, text, text, text
) to authenticated;
grant execute on function private.authenticated_suppress_opportunity(
  bigint, bigint, uuid, bigint, text, text, text, text
) to authenticated;

revoke all on function api.review_opportunity(
  bigint, bigint, text, bigint, bigint, text, text, text, text
) from public, anon;
revoke all on function api.assign_opportunity(
  bigint, bigint, bigint, uuid, text, text, text
) from public, anon;
revoke all on function api.set_opportunity_next_action(
  bigint, bigint, bigint, text, timestamptz, text, text, text
) from public, anon;
revoke all on function api.suppress_opportunity(
  bigint, bigint, bigint, text, text, text, text
) from public, anon;

grant execute on function api.review_opportunity(
  bigint, bigint, text, bigint, bigint, text, text, text, text
) to authenticated, service_role;
grant execute on function api.assign_opportunity(
  bigint, bigint, bigint, uuid, text, text, text
) to authenticated, service_role;
grant execute on function api.set_opportunity_next_action(
  bigint, bigint, bigint, text, timestamptz, text, text, text
) to authenticated, service_role;
grant execute on function api.suppress_opportunity(
  bigint, bigint, bigint, text, text, text, text
) to authenticated, service_role;

-- ============================================================================
-- SOURCE: supabase/migrations/20260904162000_opportunity_terminal_operations.sql
-- ============================================================================

-- source: supabase/schemas/24_opportunity_terminal_operations.sql
create or replace function private.apply_opportunity_operation(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_operation text,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql set search_path = '' as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_stored app.opportunity_operation_events%rowtype;
begin
  if p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'OPERATION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organization_members
    where organization_id = p_organization_id
      and user_id = p_actor_user_id
      and status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select * into v_stored
  from app.opportunity_operation_events
  where organization_id = p_organization_id
    and idempotency_key = p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.opportunity_id <> p_opportunity_id
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.operation <> p_operation
       or v_stored.expected_version <> p_expected_version
       or v_stored.assignee_user_id is distinct from p_assignee_user_id
       or v_stored.next_action is distinct from p_next_action
       or v_stored.next_action_due_at is distinct from p_next_action_due_at then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select stage, version into v_current_stage, v_current_version
  from app.opportunities
  where organization_id = p_organization_id
    and id = p_opportunity_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'OPPORTUNITY_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_current_stage not in ('NEW', 'REVIEW', 'CONFIRMED') then
    raise exception using errcode = '23514', message = 'OPPORTUNITY_TERMINAL';
  end if;
  if exists (
    select 1 from app.entity_suppressions
    where organization_id = p_organization_id
      and entity_kind = 'OPPORTUNITY'
      and entity_key = p_opportunity_id::text
  ) then
    raise exception using errcode = '55000', message = 'SUPPRESSION_ACTIVE';
  end if;

  if p_operation = 'ASSIGN' then
    if p_assignee_user_id is null
       or p_next_action is not null
       or p_next_action_due_at is not null
       or not exists (
         select 1 from app.organization_members
         where organization_id = p_organization_id
           and user_id = p_assignee_user_id
           and status = 'active'
       ) then
      raise exception using errcode = '22023', message = 'ASSIGNMENT_INVALID';
    end if;
    update app.opportunities
    set assignee_user_id = p_assignee_user_id,
        version = version + 1,
        updated_at = now()
    where organization_id = p_organization_id
      and id = p_opportunity_id;
  elsif p_operation = 'SET_NEXT_ACTION' then
    if p_assignee_user_id is not null
       or btrim(coalesce(p_next_action, '')) = ''
       or p_next_action_due_at is null then
      raise exception using errcode = '22023', message = 'NEXT_ACTION_INVALID';
    end if;
    update app.opportunities
    set next_action = p_next_action,
        next_action_due_at = p_next_action_due_at,
        version = version + 1,
        updated_at = now()
    where organization_id = p_organization_id
      and id = p_opportunity_id;
  else
    raise exception using errcode = '22023', message = 'OPERATION_INVALID';
  end if;

  insert into app.opportunity_operation_events (
    organization_id,
    opportunity_id,
    actor_user_id,
    operation,
    expected_version,
    resulting_version,
    assignee_user_id,
    next_action,
    next_action_due_at,
    idempotency_key,
    command_hash,
    trace_id
  ) values (
    p_organization_id,
    p_opportunity_id,
    p_actor_user_id,
    p_operation,
    p_expected_version,
    p_expected_version + 1,
    p_assignee_user_id,
    p_next_action,
    p_next_action_due_at,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
  return query select p_expected_version + 1, false;
end;
$$;

-- ============================================================================
-- SOURCE: supabase/migrations/20260904174500_live_opportunity_pipeline.sql
-- ============================================================================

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

-- ============================================================================
-- SOURCE: supabase/migrations/20260904193000_source_sync_state.sql
-- ============================================================================

-- source: supabase/schemas/26_source_sync_state.sql
create function private.authenticated_source_sync_state(
  p_organization_id bigint,
  p_actor_user_id uuid
)
returns table (
  source_definition_id bigint,
  source_key text,
  current_cursor text,
  source_status text,
  health_status text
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

  return query
  select
    definition.id,
    definition.source_key,
    cursor_row.current_cursor,
    definition.status,
    health.status
  from app.source_definitions as definition
  join app.source_health as health
    on health.organization_id = definition.organization_id
   and health.source_definition_id = definition.id
  left join private.source_cursors as cursor_row
    on cursor_row.organization_id = definition.organization_id
   and cursor_row.source_definition_id = definition.id
  where definition.organization_id = p_organization_id
    and definition.status = 'enabled'
    and definition.license_decision in ('PUBLIC_DOMAIN', 'APPROVED')
  order by definition.id;
end;
$$;

create function api.source_sync_state(
  p_organization_id bigint,
  p_actor_user_id uuid
)
returns table (
  source_definition_id bigint,
  source_key text,
  current_cursor text,
  source_status text,
  health_status text
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_source_sync_state(
    p_organization_id, p_actor_user_id
  );
$$;

-- source: supabase/schemas/95_source_sync_state_grants.sql
revoke all on function private.authenticated_source_sync_state(bigint, uuid)
from public, anon;
revoke all on function api.source_sync_state(bigint, uuid)
from public, anon;

grant execute on function private.authenticated_source_sync_state(bigint, uuid)
to authenticated;
grant execute on function api.source_sync_state(bigint, uuid)
to authenticated;

-- 完成后返回已创建的关键对象数量，便于人工确认。
select
  count(*) filter (where table_schema = 'app') as app_tables,
  count(*) filter (where table_schema = 'api') as api_tables,
  count(*) filter (where table_schema = 'private') as private_tables
from information_schema.tables
where table_schema in ('app', 'api', 'private');

commit;
