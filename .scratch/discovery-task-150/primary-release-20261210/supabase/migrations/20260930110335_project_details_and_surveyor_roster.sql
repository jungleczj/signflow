-- source: supabase/schemas/43_organization_surveyor_roster.sql
create table signage.organization_surveyors (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  email text not null,
  normalized_email text generated always as (lower(btrim(email))) stored,
  status text not null default 'active',
  created_by_user_id uuid not null,
  disabled_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  disabled_at timestamptz,
  version bigint not null default 1,
  constraint organization_surveyors_email_shape check (
    char_length(email) <= 320
    and lower(btrim(email)) ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),
  constraint organization_surveyors_status_check check (
    status in ('active', 'disabled')
  ),
  constraint organization_surveyors_disabled_state_check check (
    (status = 'active' and disabled_at is null and disabled_by_user_id is null)
    or
    (status = 'disabled' and disabled_at is not null and disabled_by_user_id is not null)
  ),
  constraint organization_surveyors_version_positive check (version > 0),
  constraint organization_surveyors_org_id_unique unique (organization_id, id),
  constraint organization_surveyors_email_unique unique (organization_id, normalized_email),
  constraint organization_surveyors_creator_fk foreign key (
    organization_id,
    created_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint organization_surveyors_disabler_fk foreign key (
    organization_id,
    disabled_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create index organization_surveyors_status_email_idx
on signage.organization_surveyors (organization_id, status, normalized_email, id);

create table private.organization_surveyor_audit_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  surveyor_id bigint not null,
  actor_user_id uuid not null,
  action text not null,
  before_state jsonb not null default '{}'::jsonb,
  after_state jsonb not null,
  trace_id text not null,
  occurred_at timestamptz not null default now(),
  constraint organization_surveyor_audit_action_check check (
    action in ('SURVEYOR_ADDED', 'SURVEYOR_STATUS_CHANGED')
  ),
  constraint organization_surveyor_audit_before_object check (
    jsonb_typeof(before_state) = 'object'
  ),
  constraint organization_surveyor_audit_after_object check (
    jsonb_typeof(after_state) = 'object'
  ),
  constraint organization_surveyor_audit_trace_not_blank check (btrim(trace_id) <> ''),
  constraint organization_surveyor_audit_surveyor_fk foreign key (
    organization_id,
    surveyor_id
  ) references signage.organization_surveyors (organization_id, id) on delete restrict,
  constraint organization_surveyor_audit_actor_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create index organization_surveyor_audit_order_idx
on private.organization_surveyor_audit_events (
  organization_id,
  surveyor_id,
  occurred_at,
  id
);

create table private.organization_surveyor_idempotency (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  command_scope text not null,
  idempotency_key text not null,
  command_hash text not null,
  actor_user_id uuid not null,
  result_surveyor_id bigint not null,
  result_payload jsonb not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint organization_surveyor_idempotency_scope_check check (
    command_scope in ('ADD_ORGANIZATION_SURVEYOR', 'SET_ORGANIZATION_SURVEYOR_STATUS')
  ),
  constraint organization_surveyor_idempotency_key_not_blank check (
    btrim(idempotency_key) <> '' and char_length(idempotency_key) <= 200
  ),
  constraint organization_surveyor_idempotency_hash_not_blank check (
    btrim(command_hash) <> ''
  ),
  constraint organization_surveyor_idempotency_payload_object check (
    jsonb_typeof(result_payload) = 'object'
  ),
  constraint organization_surveyor_idempotency_trace_not_blank check (
    btrim(trace_id) <> '' and char_length(trace_id) <= 200
  ),
  constraint organization_surveyor_idempotency_command_unique unique (
    organization_id,
    command_scope,
    idempotency_key
  ),
  constraint organization_surveyor_idempotency_surveyor_fk foreign key (
    organization_id,
    result_surveyor_id
  ) references signage.organization_surveyors (organization_id, id) on delete restrict,
  constraint organization_surveyor_idempotency_actor_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

alter table signage.organization_surveyors enable row level security;
alter table signage.organization_surveyors force row level security;
alter table private.organization_surveyor_audit_events enable row level security;
alter table private.organization_surveyor_audit_events force row level security;
alter table private.organization_surveyor_idempotency enable row level security;
alter table private.organization_surveyor_idempotency force row level security;

create policy organization_surveyors_select
on signage.organization_surveyors
for select
to authenticated
using (private.has_active_membership(organization_id));

create policy organization_surveyors_insert
on signage.organization_surveyors
for insert
to authenticated
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy organization_surveyors_update
on signage.organization_surveyors
for update
to authenticated
using (
  private.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create function private.reject_organization_surveyor_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = '55000',
    message = 'ORGANIZATION_SURVEYOR_AUDIT_APPEND_ONLY';
end;
$$;

create trigger organization_surveyor_audit_append_only
before update or delete on private.organization_surveyor_audit_events
for each row execute function private.reject_organization_surveyor_audit_mutation();

create function api.organization_surveyors(p_actor_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_result jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = p_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;

  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', surveyor.id::text,
        'email', surveyor.normalized_email,
        'status', surveyor.status,
        'version', surveyor.version,
        'createdAt', surveyor.created_at,
        'updatedAt', surveyor.updated_at
      ) order by surveyor.normalized_email, surveyor.id
    ),
    '[]'::jsonb
  ) into v_result
  from signage.organization_surveyors as surveyor
  where surveyor.organization_id = v_organization_id;

  return v_result;
end;
$$;

create function private.authenticated_add_organization_surveyor(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_email text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  surveyor_id bigint,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_normalized_email text := lower(btrim(coalesce(p_email, '')));
  v_surveyor_id bigint;
  v_stored private.organization_surveyor_idempotency%rowtype;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if not private.has_organization_role(
    p_organization_id,
    array['owner', 'admin']
  ) then
    raise exception using errcode = '42501', message = 'SURVEYOR_ADMIN_ROLE_REQUIRED';
  end if;
  if p_organization_id < 1
     or v_normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or char_length(v_normalized_email) > 320
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = ''
     or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEYOR_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_organization_id::text || ':ADD_ORGANIZATION_SURVEYOR:' || p_idempotency_key,
      0
    )
  );

  select * into v_stored
  from private.organization_surveyor_idempotency as stored
  where stored.organization_id = p_organization_id
    and stored.command_scope = 'ADD_ORGANIZATION_SURVEYOR'
    and stored.idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.actor_user_id <> p_actor_user_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select
      v_stored.result_surveyor_id,
      (v_stored.result_payload ->> 'version')::bigint,
      true;
    return;
  end if;

  if exists (
    select 1
    from signage.organization_surveyors as existing
    where existing.organization_id = p_organization_id
      and existing.normalized_email = v_normalized_email
  ) then
    raise exception using errcode = '23505', message = 'SURVEYOR_EMAIL_EXISTS';
  end if;

  insert into signage.organization_surveyors (
    organization_id,
    email,
    created_by_user_id
  ) values (
    p_organization_id,
    v_normalized_email,
    p_actor_user_id
  ) returning id into v_surveyor_id;

  insert into private.organization_surveyor_audit_events (
    organization_id,
    surveyor_id,
    actor_user_id,
    action,
    before_state,
    after_state,
    trace_id
  ) values (
    p_organization_id,
    v_surveyor_id,
    p_actor_user_id,
    'SURVEYOR_ADDED',
    '{}'::jsonb,
    jsonb_build_object(
      'email', v_normalized_email,
      'status', 'active',
      'version', 1
    ),
    p_trace_id
  );

  insert into private.organization_surveyor_idempotency (
    organization_id,
    command_scope,
    idempotency_key,
    command_hash,
    actor_user_id,
    result_surveyor_id,
    result_payload,
    trace_id
  ) values (
    p_organization_id,
    'ADD_ORGANIZATION_SURVEYOR',
    p_idempotency_key,
    p_command_hash,
    p_actor_user_id,
    v_surveyor_id,
    jsonb_build_object('version', 1),
    p_trace_id
  );

  return query select v_surveyor_id, 1::bigint, false;
end;
$$;

create function api.add_organization_surveyor(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_email text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  surveyor_id bigint,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_add_organization_surveyor(
    p_organization_id,
    p_actor_user_id,
    p_email,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

create function private.authenticated_set_organization_surveyor_status(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_surveyor_id bigint,
  p_expected_version bigint,
  p_status text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  surveyor_id bigint,
  status text,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current signage.organization_surveyors%rowtype;
  v_resulting_version bigint;
  v_stored private.organization_surveyor_idempotency%rowtype;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if not private.has_organization_role(
    p_organization_id,
    array['owner', 'admin']
  ) then
    raise exception using errcode = '42501', message = 'SURVEYOR_ADMIN_ROLE_REQUIRED';
  end if;
  if p_organization_id < 1
     or p_surveyor_id < 1
     or p_expected_version < 1
     or p_status not in ('active', 'disabled')
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = ''
     or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEYOR_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_organization_id::text || ':SET_ORGANIZATION_SURVEYOR_STATUS:' || p_idempotency_key,
      0
    )
  );

  select * into v_stored
  from private.organization_surveyor_idempotency as stored
  where stored.organization_id = p_organization_id
    and stored.command_scope = 'SET_ORGANIZATION_SURVEYOR_STATUS'
    and stored.idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.result_surveyor_id <> p_surveyor_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select
      v_stored.result_surveyor_id,
      v_stored.result_payload ->> 'status',
      (v_stored.result_payload ->> 'version')::bigint,
      true;
    return;
  end if;

  select * into v_current
  from signage.organization_surveyors as surveyor
  where surveyor.organization_id = p_organization_id
    and surveyor.id = p_surveyor_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'SURVEYOR_NOT_FOUND';
  end if;
  if v_current.version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  v_resulting_version := v_current.version + 1;
  update signage.organization_surveyors as surveyor
  set status = p_status,
      disabled_at = case when p_status = 'disabled' then now() else null end,
      disabled_by_user_id = case when p_status = 'disabled' then p_actor_user_id else null end,
      updated_at = now(),
      version = v_resulting_version
  where surveyor.organization_id = p_organization_id
    and surveyor.id = p_surveyor_id;

  insert into private.organization_surveyor_audit_events (
    organization_id,
    surveyor_id,
    actor_user_id,
    action,
    before_state,
    after_state,
    trace_id
  ) values (
    p_organization_id,
    p_surveyor_id,
    p_actor_user_id,
    'SURVEYOR_STATUS_CHANGED',
    jsonb_build_object(
      'status', v_current.status,
      'version', v_current.version
    ),
    jsonb_build_object(
      'status', p_status,
      'version', v_resulting_version
    ),
    p_trace_id
  );

  insert into private.organization_surveyor_idempotency (
    organization_id,
    command_scope,
    idempotency_key,
    command_hash,
    actor_user_id,
    result_surveyor_id,
    result_payload,
    trace_id
  ) values (
    p_organization_id,
    'SET_ORGANIZATION_SURVEYOR_STATUS',
    p_idempotency_key,
    p_command_hash,
    p_actor_user_id,
    p_surveyor_id,
    jsonb_build_object(
      'status', p_status,
      'version', v_resulting_version
    ),
    p_trace_id
  );

  return query select p_surveyor_id, p_status, v_resulting_version, false;
end;
$$;

create function api.set_organization_surveyor_status(
  p_organization_id bigint,
  p_actor_user_id uuid,
  p_surveyor_id bigint,
  p_expected_version bigint,
  p_status text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  surveyor_id bigint,
  status text,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_set_organization_surveyor_status(
    p_organization_id,
    p_actor_user_id,
    p_surveyor_id,
    p_expected_version,
    p_status,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

revoke all on signage.organization_surveyors
from public, anon, authenticated;
revoke all on private.organization_surveyor_audit_events,
  private.organization_surveyor_idempotency
from public, anon, authenticated;

grant select on signage.organization_surveyors to authenticated;
grant select, insert, update on signage.organization_surveyors to service_role;
grant select, insert on private.organization_surveyor_audit_events,
  private.organization_surveyor_idempotency
to service_role;
grant usage, select on all sequences in schema signage to service_role;
grant usage, select on all sequences in schema private to service_role;

revoke all on function private.reject_organization_surveyor_audit_mutation()
from public, anon, authenticated;
revoke all on function api.organization_surveyors(uuid)
from public, anon, service_role;
revoke all on function private.authenticated_add_organization_surveyor(
  bigint, uuid, text, text, text, text
) from public, anon, service_role;
revoke all on function api.add_organization_surveyor(
  bigint, uuid, text, text, text, text
) from public, anon, service_role;
revoke all on function private.authenticated_set_organization_surveyor_status(
  bigint, uuid, bigint, bigint, text, text, text, text
) from public, anon, service_role;
revoke all on function api.set_organization_surveyor_status(
  bigint, uuid, bigint, bigint, text, text, text, text
) from public, anon, service_role;

grant execute on function api.organization_surveyors(uuid) to authenticated;
grant execute on function private.authenticated_add_organization_surveyor(
  bigint, uuid, text, text, text, text
) to authenticated;
grant execute on function api.add_organization_surveyor(
  bigint, uuid, text, text, text, text
) to authenticated;
grant execute on function private.authenticated_set_organization_surveyor_status(
  bigint, uuid, bigint, bigint, text, text, text, text
) to authenticated;
grant execute on function api.set_organization_surveyor_status(
  bigint, uuid, bigint, bigint, text, text, text, text
) to authenticated;

-- source: supabase/schemas/44_project_details_commands.sql
drop index if exists signage.project_surveyors_active_unique;

drop trigger if exists project_surveyors_active_surveyor
on signage.project_surveyors;

alter table signage.project_surveyors
  alter column surveyor_user_id drop not null,
  add column organization_surveyor_id bigint,
  add constraint project_surveyors_assignment_xor check (
    num_nonnulls(surveyor_user_id, organization_surveyor_id) = 1
  ),
  add constraint project_surveyors_roster_fk foreign key (
    organization_id,
    organization_surveyor_id
  ) references signage.organization_surveyors (organization_id, id) on delete restrict;

create unique index project_surveyors_member_active_unique
on signage.project_surveyors (organization_id, project_id, surveyor_user_id)
where surveyor_user_id is not null and removed_at is null;

create unique index project_surveyors_roster_active_unique
on signage.project_surveyors (organization_id, project_id, organization_surveyor_id)
where organization_surveyor_id is not null and removed_at is null;

create trigger project_surveyors_active_surveyor
before insert or update of organization_id, surveyor_user_id
on signage.project_surveyors
for each row
when (new.surveyor_user_id is not null)
execute function private.enforce_active_membership_reference('surveyor_user_id');

create function private.authenticated_update_project_details(
  p_project_id bigint,
  p_expected_version bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid := auth.uid();
  v_organization_id bigint;
  v_client_id bigint;
  v_location_id bigint;
  v_current_version bigint;
  v_resulting_version bigint;
  v_contact jsonb;
  v_contact_id bigint;
  v_roster_id bigint;
  v_contact_ids bigint[] := array[]::bigint[];
  v_roster_ids bigint[] := array[]::bigint[];
  v_before_state jsonb;
  v_stored private.idempotency_keys%rowtype;
begin
  select active.organization_id into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;

  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  if p_project_id < 1
     or p_expected_version < 1
     or p_payload is null
     or jsonb_typeof(p_payload) <> 'object'
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or char_length(p_idempotency_key) > 200
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = ''
     or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'PROJECT_DETAILS_INVALID';
  end if;
  if p_payload - array[
       'clientName', 'site', 'contacts', 'surveyorRosterIds', 'notes'
     ] <> '{}'::jsonb
     or jsonb_typeof(p_payload -> 'clientName') <> 'string'
     or btrim(coalesce(p_payload ->> 'clientName', '')) = ''
     or char_length(btrim(p_payload ->> 'clientName')) > 240
     or jsonb_typeof(p_payload -> 'site') <> 'object'
     or jsonb_typeof(p_payload -> 'contacts') <> 'array'
     or jsonb_typeof(p_payload -> 'surveyorRosterIds') <> 'array'
     or jsonb_typeof(p_payload -> 'notes') <> 'string' then
    raise exception using errcode = '22023', message = 'PROJECT_DETAILS_INVALID';
  end if;
  if (p_payload -> 'site') - array[
       'addressLine1', 'city', 'region', 'postalCode', 'countryCode',
       'latitude', 'longitude'
     ] <> '{}'::jsonb
     or btrim(coalesce(p_payload -> 'site' ->> 'addressLine1', '')) = ''
     or btrim(coalesce(p_payload -> 'site' ->> 'city', '')) = ''
     or coalesce(p_payload -> 'site' ->> 'region', '') !~ '^[A-Z]{2}$'
     or coalesce(p_payload -> 'site' ->> 'postalCode', '') !~ '^\d{5}(-\d{4})?$'
     or p_payload -> 'site' ->> 'countryCode' <> 'US'
     or ((p_payload -> 'site' ->> 'latitude') is null) is distinct from
        ((p_payload -> 'site' ->> 'longitude') is null) then
    raise exception using errcode = '22023', message = 'PROJECT_SITE_INVALID';
  end if;
  if (p_payload -> 'site' ->> 'latitude') is not null and (
       (p_payload -> 'site' ->> 'latitude')::numeric not between -90 and 90
       or (p_payload -> 'site' ->> 'longitude')::numeric not between -180 and 180
     ) then
    raise exception using errcode = '22023', message = 'PROJECT_SITE_INVALID';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
    where jsonb_typeof(contact) <> 'object'
       or contact - array['id', 'name', 'email', 'phone', 'role'] <> '{}'::jsonb
       or btrim(coalesce(contact ->> 'name', '')) = ''
       or char_length(btrim(contact ->> 'name')) > 200
       or contact ->> 'role' not in ('PRIMARY', 'ADDITIONAL')
       or (
         contact ->> 'id' is not null
         and coalesce(contact ->> 'id', '') !~ '^[1-9]\d*$'
       )
       or (
         nullif(btrim(coalesce(contact ->> 'email', '')), '') is not null
         and lower(btrim(contact ->> 'email')) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       )
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_CONTACT_INVALID';
  end if;
  if (
    select count(*)
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
    where contact ->> 'role' = 'PRIMARY'
  ) > 1 then
    raise exception using errcode = '22023', message = 'PROJECT_PRIMARY_CONTACT_INVALID';
  end if;

  select coalesce(array_agg((contact ->> 'id')::bigint), array[]::bigint[])
  into v_contact_ids
  from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
  where contact ->> 'id' is not null;
  if cardinality(v_contact_ids) <> (
    select count(distinct contact_id)
    from unnest(v_contact_ids) as existing(contact_id)
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_CONTACT_DUPLICATE';
  end if;

  if exists (
    select 1
    from jsonb_array_elements_text(p_payload -> 'surveyorRosterIds') as item(roster_id)
    where roster_id !~ '^[1-9]\d*$'
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_INVALID';
  end if;
  select coalesce(array_agg(roster_id::bigint), array[]::bigint[])
  into v_roster_ids
  from jsonb_array_elements_text(p_payload -> 'surveyorRosterIds') as item(roster_id);
  if cardinality(v_roster_ids) <> (
    select count(distinct roster_id)
    from unnest(v_roster_ids) as requested(roster_id)
  ) then
    raise exception using errcode = '22023', message = 'PROJECT_SURVEYOR_DUPLICATE';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':UPDATE_PROJECT_DETAILS:' || p_idempotency_key,
      0
    )
  );
  select * into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'UPDATE_PROJECT_DETAILS'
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
      true;
    return;
  end if;

  select project.client_id, project.version
  into v_client_id, v_current_version
  from app.projects as project
  where project.organization_id = v_organization_id
    and project.id = p_project_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'PROJECT_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'PROJECT_VERSION_CONFLICT';
  end if;

  select site.client_location_id into v_location_id
  from app.project_sites as site
  where site.organization_id = v_organization_id
    and site.project_id = p_project_id;
  if v_location_id is null then
    raise exception using errcode = 'P0002', message = 'PROJECT_SITE_NOT_FOUND';
  end if;

  if exists (
    select 1
    from unnest(v_contact_ids) as requested(contact_id)
    where not exists (
      select 1
      from app.project_contacts as link
      join app.contacts as contact
        on contact.organization_id = link.organization_id
       and contact.id = link.contact_id
      where link.organization_id = v_organization_id
        and link.project_id = p_project_id
        and link.contact_id = requested.contact_id
        and link.removed_at is null
        and contact.client_id = v_client_id
    )
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_CONTACT_ACCESS_DENIED';
  end if;

  if exists (
    select 1
    from unnest(v_roster_ids) as requested(roster_id)
    where not exists (
      select 1
      from signage.organization_surveyors as roster
      where roster.organization_id = v_organization_id
        and roster.id = requested.roster_id
        and roster.status = 'active'
    )
  ) then
    raise exception using errcode = '42501', message = 'PROJECT_SURVEYOR_ACCESS_DENIED';
  end if;

  select jsonb_build_object(
    'version', v_current_version,
    'clientName', client.name,
    'notes', project.notes
  ) into v_before_state
  from app.projects as project
  join app.clients as client
    on client.organization_id = project.organization_id
   and client.id = project.client_id
  where project.organization_id = v_organization_id
    and project.id = p_project_id;

  update app.clients as client
  set name = btrim(p_payload ->> 'clientName'),
      updated_at = now(),
      version = client.version + 1
  where client.organization_id = v_organization_id
    and client.id = v_client_id;

  update app.client_locations as location
  set address_line_1 = btrim(p_payload -> 'site' ->> 'addressLine1'),
      city = btrim(p_payload -> 'site' ->> 'city'),
      region = p_payload -> 'site' ->> 'region',
      postal_code = p_payload -> 'site' ->> 'postalCode',
      country_code = 'US',
      latitude = (p_payload -> 'site' ->> 'latitude')::numeric,
      longitude = (p_payload -> 'site' ->> 'longitude')::numeric,
      updated_at = now(),
      version = location.version + 1
  where location.organization_id = v_organization_id
    and location.id = v_location_id;

  update app.project_contacts as link
  set removed_at = now()
  where link.organization_id = v_organization_id
    and link.project_id = p_project_id
    and link.removed_at is null
    and not (link.contact_id = any(v_contact_ids));

  update app.project_contacts as link
  set role = 'ADDITIONAL'
  where link.organization_id = v_organization_id
    and link.project_id = p_project_id
    and link.removed_at is null
    and link.contact_id = any(v_contact_ids);

  for v_contact in
    select contact
    from jsonb_array_elements(p_payload -> 'contacts') as item(contact)
  loop
    v_contact_id := nullif(v_contact ->> 'id', '')::bigint;
    if v_contact_id is null then
      insert into app.contacts (
        organization_id, client_id, name, email, phone
      ) values (
        v_organization_id,
        v_client_id,
        btrim(v_contact ->> 'name'),
        nullif(lower(btrim(coalesce(v_contact ->> 'email', ''))), ''),
        nullif(btrim(coalesce(v_contact ->> 'phone', '')), '')
      ) returning id into v_contact_id;
      insert into app.project_contacts (
        organization_id, project_id, contact_id, role
      ) values (
        v_organization_id,
        p_project_id,
        v_contact_id,
        v_contact ->> 'role'
      );
    else
      update app.contacts as contact
      set name = btrim(v_contact ->> 'name'),
          email = nullif(lower(btrim(coalesce(v_contact ->> 'email', ''))), ''),
          phone = nullif(btrim(coalesce(v_contact ->> 'phone', '')), ''),
          updated_at = now(),
          version = contact.version + 1
      where contact.organization_id = v_organization_id
        and contact.id = v_contact_id;
      update app.project_contacts as link
      set role = v_contact ->> 'role'
      where link.organization_id = v_organization_id
        and link.project_id = p_project_id
        and link.contact_id = v_contact_id
        and link.removed_at is null;
    end if;
  end loop;

  update signage.project_surveyors as assignment
  set removed_by_user_id = v_actor_user_id,
      removed_at = now()
  where assignment.organization_id = v_organization_id
    and assignment.project_id = p_project_id
    and assignment.organization_surveyor_id is not null
    and assignment.removed_at is null
    and not (assignment.organization_surveyor_id = any(v_roster_ids));

  foreach v_roster_id in array v_roster_ids
  loop
    if not exists (
      select 1
      from signage.project_surveyors as assignment
      where assignment.organization_id = v_organization_id
        and assignment.project_id = p_project_id
        and assignment.organization_surveyor_id = v_roster_id
        and assignment.removed_at is null
    ) then
      insert into signage.project_surveyors (
        organization_id,
        project_id,
        surveyor_user_id,
        organization_surveyor_id,
        assigned_by_user_id
      ) values (
        v_organization_id,
        p_project_id,
        null,
        v_roster_id,
        v_actor_user_id
      );
    end if;
  end loop;

  v_resulting_version := v_current_version + 1;
  update app.projects as project
  set notes = p_payload ->> 'notes',
      updated_at = now(),
      version = v_resulting_version
  where project.organization_id = v_organization_id
    and project.id = p_project_id;

  insert into private.project_audit_events (
    organization_id,
    project_id,
    actor_user_id,
    action,
    before_state,
    after_state,
    trace_id
  ) values (
    v_organization_id,
    p_project_id,
    v_actor_user_id,
    'PROJECT_DETAILS_UPDATED',
    v_before_state,
    jsonb_build_object(
      'version', v_resulting_version,
      'clientName', btrim(p_payload ->> 'clientName'),
      'notes', p_payload ->> 'notes',
      'contactCount', jsonb_array_length(p_payload -> 'contacts'),
      'surveyorCount', jsonb_array_length(p_payload -> 'surveyorRosterIds')
    ),
    p_trace_id
  );

  insert into private.project_outbox_messages (
    organization_id,
    project_id,
    topic,
    payload,
    trace_id
  ) values (
    v_organization_id,
    p_project_id,
    'project.details.updated',
    jsonb_build_object(
      'projectId', p_project_id::text,
      'version', v_resulting_version
    ),
    p_trace_id
  );

  insert into private.idempotency_keys (
    organization_id,
    command_scope,
    idempotency_key,
    command_hash,
    actor_user_id,
    result_project_id,
    result_payload,
    trace_id
  ) values (
    v_organization_id,
    'UPDATE_PROJECT_DETAILS',
    p_idempotency_key,
    p_command_hash,
    v_actor_user_id,
    p_project_id,
    jsonb_build_object('version', v_resulting_version),
    p_trace_id
  );

  return query select p_project_id, v_resulting_version, false;
end;
$$;

create function api.update_project_details(
  p_project_id bigint,
  p_expected_version bigint,
  p_payload jsonb,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  project_id bigint,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.authenticated_update_project_details(
    p_project_id,
    p_expected_version,
    p_payload,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
$$;

-- source: supabase/schemas/45_project_details_workspace_projection.sql
alter function api.project_workspace(uuid, bigint)
rename to project_workspace_without_roster;

revoke all on function api.project_workspace_without_roster(uuid, bigint)
from public, anon, authenticated, service_role;

create or replace function api.project_workspace(
  p_actor_user_id uuid,
  p_project_id bigint
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_workspace jsonb;
  v_organization_id bigint;
  v_surveyors jsonb;
begin
  v_workspace := api.project_workspace_without_roster(
    p_actor_user_id,
    p_project_id
  );
  v_organization_id := (v_workspace #>> '{project,organization_id}')::bigint;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', surveyor.id::text,
        'organization_id', surveyor.organization_id::text,
        'kind', case
          when surveyor.organization_surveyor_id is not null then 'ROSTER'
          else 'MEMBER'
        end,
        'roster_id', surveyor.organization_surveyor_id::text,
        'user_id', surveyor.surveyor_user_id::text,
        'email', roster.normalized_email,
        'status', roster.status,
        'assigned_by_user_id', surveyor.assigned_by_user_id::text,
        'assigned_at', surveyor.assigned_at
      ) order by surveyor.id
    ),
    '[]'::jsonb
  ) into v_surveyors
  from signage.project_surveyors as surveyor
  left join signage.organization_surveyors as roster
    on roster.organization_id = surveyor.organization_id
   and roster.id = surveyor.organization_surveyor_id
  where surveyor.organization_id = v_organization_id
    and surveyor.project_id = p_project_id
    and surveyor.removed_at is null;

  return jsonb_set(v_workspace, '{surveyors}', v_surveyors, true);
end;
$$;

-- source: supabase/schemas/46_project_details_grants.sql
revoke all on function private.authenticated_update_project_details(
  bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
revoke all on function api.update_project_details(
  bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
revoke all on function api.project_workspace(uuid, bigint)
from public, anon, service_role;

grant execute on function private.authenticated_update_project_details(
  bigint, bigint, jsonb, text, text, text
) to authenticated;
grant execute on function api.update_project_details(
  bigint, bigint, jsonb, text, text, text
) to authenticated;
grant execute on function api.project_workspace(uuid, bigint)
to authenticated;

-- source: supabase/schemas/47_project_create_roster_upgrade.sql
create or replace function private.authenticated_create_project(p_command jsonb)
returns table (project_id bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_user_id uuid;
  v_organization_id bigint;
  v_idempotency_key text;
  v_command_hash text;
  v_trace_id text;
  v_origin text;
  v_origin_opportunity_id bigint;
  v_existing_project_id bigint;
  v_external_import_ref text;
  v_client_id bigint;
  v_location_id bigint;
  v_project_id bigint;
  v_contact_id bigint;
  v_map_id bigint;
  v_sign_id bigint;
  v_surveyor_user_id uuid;
  v_surveyor_roster_id bigint;
  v_contact jsonb;
  v_map jsonb;
  v_sign jsonb;
  v_pin jsonb;
  v_stored private.idempotency_keys%rowtype;
begin
  if p_command is null or jsonb_typeof(p_command) <> 'object' then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  v_actor_user_id := nullif(p_command ->> 'actorUserId', '')::uuid;
  if auth.uid() is distinct from v_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = v_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  v_idempotency_key := btrim(coalesce(p_command ->> 'idempotencyKey', ''));
  v_command_hash := btrim(coalesce(p_command ->> 'commandHash', ''));
  v_trace_id := btrim(coalesce(p_command ->> 'traceId', ''));
  if v_idempotency_key = '' or length(v_idempotency_key) > 200
     or v_command_hash = '' or length(v_command_hash) > 200
     or v_trace_id = '' or length(v_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_organization_id::text || ':CREATE_PROJECT:' || v_idempotency_key,
      0
    )
  );

  select *
  into v_stored
  from private.idempotency_keys as stored
  where stored.organization_id = v_organization_id
    and stored.command_scope = 'CREATE_PROJECT'
    and stored.idempotency_key = v_idempotency_key
  for update;
  if found then
    if v_stored.command_hash <> v_command_hash
       or v_stored.actor_user_id <> v_actor_user_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.result_project_id, true;
    return;
  end if;

  v_origin := p_command ->> 'origin';
  if v_origin not in ('MANUAL', 'OPPORTUNITY_CONVERSION', 'CRM_IMPORT')
     or p_command ->> 'verticalKey' <> 'SIGNAGE'
     or jsonb_typeof(p_command -> 'client') <> 'object'
     or jsonb_typeof(p_command -> 'project') <> 'object'
     or jsonb_typeof(p_command -> 'site') <> 'object'
     or jsonb_typeof(p_command -> 'contacts') <> 'array'
     or jsonb_typeof(p_command -> 'maps') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload') <> 'object'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'surveyorUserIds') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'surveyorRosterIds') <> 'array'
     or jsonb_typeof(p_command -> 'verticalPayload' -> 'signs') <> 'array' then
    raise exception using errcode = '22023', message = 'PROJECT_COMMAND_INVALID';
  end if;

  v_external_import_ref := nullif(btrim(coalesce(p_command ->> 'externalImportRef', '')), '');
  if v_origin = 'CRM_IMPORT' and v_external_import_ref is null then
    raise exception using errcode = '22023', message = 'EXTERNAL_IMPORT_REF_REQUIRED';
  elsif v_origin <> 'CRM_IMPORT' then
    v_external_import_ref := null;
  end if;

  if v_origin = 'OPPORTUNITY_CONVERSION' then
    v_origin_opportunity_id := nullif(p_command ->> 'originOpportunityId', '')::bigint;
    select opportunity.id
    into v_origin_opportunity_id
    from app.opportunities as opportunity
    where opportunity.organization_id = v_organization_id
      and opportunity.id = v_origin_opportunity_id
      and opportunity.stage = 'CONFIRMED'
    for update;
    if v_origin_opportunity_id is null then
      raise exception using errcode = '23514', message = 'OPPORTUNITY_NOT_CONFIRMED';
    end if;

    select origin_link.project_id
    into v_existing_project_id
    from app.project_opportunity_links as origin_link
    where origin_link.organization_id = v_organization_id
      and origin_link.opportunity_id = v_origin_opportunity_id
      and origin_link.link_role = 'ORIGIN'
      and origin_link.unlinked_at is null;

    if v_existing_project_id is not null then
      insert into private.idempotency_keys (
        organization_id,
        command_scope,
        idempotency_key,
        command_hash,
        actor_user_id,
        result_project_id,
        result_payload,
        trace_id
      ) values (
        v_organization_id,
        'CREATE_PROJECT',
        v_idempotency_key,
        v_command_hash,
        v_actor_user_id,
        v_existing_project_id,
        jsonb_build_object('projectId', v_existing_project_id::text),
        v_trace_id
      );

      return query select v_existing_project_id, true;
      return;
    end if;
  else
    v_origin_opportunity_id := null;
  end if;

  insert into app.clients (organization_id, name)
  values (v_organization_id, btrim(p_command -> 'client' ->> 'name'))
  returning id into v_client_id;

  insert into app.client_locations (
    organization_id,
    client_id,
    address_line_1,
    city,
    region,
    postal_code,
    country_code,
    latitude,
    longitude
  ) values (
    v_organization_id,
    v_client_id,
    btrim(p_command -> 'site' ->> 'addressLine1'),
    btrim(p_command -> 'site' ->> 'city'),
    btrim(p_command -> 'site' ->> 'region'),
    btrim(p_command -> 'site' ->> 'postalCode'),
    coalesce(nullif(p_command -> 'site' ->> 'countryCode', ''), 'US'),
    nullif(p_command -> 'site' ->> 'latitude', '')::numeric,
    nullif(p_command -> 'site' ->> 'longitude', '')::numeric
  ) returning id into v_location_id;

  insert into app.projects (
    organization_id,
    client_id,
    name,
    notes,
    origin,
    external_import_ref,
    created_by_user_id
  ) values (
    v_organization_id,
    v_client_id,
    btrim(p_command -> 'project' ->> 'name'),
    btrim(p_command -> 'project' ->> 'notes'),
    v_origin,
    v_external_import_ref,
    v_actor_user_id
  ) returning id into v_project_id;

  insert into app.project_sites (
    organization_id,
    project_id,
    client_location_id
  ) values (
    v_organization_id,
    v_project_id,
    v_location_id
  );

  for v_surveyor_user_id in
    select surveyor.value::uuid
    from jsonb_array_elements_text(
      p_command -> 'verticalPayload' -> 'surveyorUserIds'
    ) as surveyor(value)
  loop
    insert into signage.project_surveyors (
      organization_id,
      project_id,
      surveyor_user_id,
      assigned_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      v_surveyor_user_id,
      v_actor_user_id
    );
  end loop;

  for v_surveyor_roster_id in
    select surveyor.value::bigint
    from jsonb_array_elements_text(
      p_command -> 'verticalPayload' -> 'surveyorRosterIds'
    ) as surveyor(value)
  loop
    if not exists (
      select 1
      from signage.organization_surveyors as roster
      where roster.organization_id = v_organization_id
        and roster.id = v_surveyor_roster_id
        and roster.status = 'active'
    ) then
      raise exception using errcode = '42501', message = 'PROJECT_SURVEYOR_ACCESS_DENIED';
    end if;
    insert into signage.project_surveyors (
      organization_id,
      project_id,
      surveyor_user_id,
      organization_surveyor_id,
      assigned_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      null,
      v_surveyor_roster_id,
      v_actor_user_id
    );
  end loop;

  for v_contact in
    select value from jsonb_array_elements(p_command -> 'contacts')
  loop
    insert into app.contacts (
      organization_id,
      client_id,
      name,
      email,
      phone
    ) values (
      v_organization_id,
      v_client_id,
      btrim(v_contact ->> 'name'),
      nullif(btrim(coalesce(v_contact ->> 'email', '')), ''),
      nullif(btrim(coalesce(v_contact ->> 'phone', '')), '')
    ) returning id into v_contact_id;

    insert into app.project_contacts (
      organization_id,
      project_id,
      contact_id,
      role
    ) values (
      v_organization_id,
      v_project_id,
      v_contact_id,
      v_contact ->> 'role'
    );
  end loop;

  for v_map in
    select value from jsonb_array_elements(p_command -> 'maps')
  loop
    insert into app.project_maps (
      organization_id,
      project_id,
      client_map_id,
      map_type,
      label,
      asset_hash
    ) values (
      v_organization_id,
      v_project_id,
      btrim(v_map ->> 'clientMapId'),
      v_map ->> 'type',
      btrim(v_map ->> 'label'),
      nullif(btrim(coalesce(v_map ->> 'assetHash', '')), '')
    );
  end loop;

  for v_sign in
    select value from jsonb_array_elements(p_command -> 'verticalPayload' -> 'signs')
  loop
    insert into signage.signs (
      organization_id,
      project_id,
      client_sign_id,
      name,
      color,
      pin_shape,
      border,
      pin_label
    ) values (
      v_organization_id,
      v_project_id,
      btrim(v_sign ->> 'clientSignId'),
      btrim(v_sign ->> 'name'),
      upper(v_sign ->> 'color'),
      v_sign ->> 'pinShape',
      (v_sign ->> 'border')::boolean,
      btrim(v_sign ->> 'pinLabel')
    ) returning id into v_sign_id;

    for v_pin in
      select value from jsonb_array_elements(v_sign -> 'placements')
    loop
      select map.id
      into v_map_id
      from app.project_maps as map
      where map.organization_id = v_organization_id
        and map.project_id = v_project_id
        and map.client_map_id = btrim(v_pin ->> 'clientMapId');
      if v_map_id is null then
        raise exception using errcode = '23503', message = 'PROJECT_MAP_NOT_FOUND';
      end if;

      insert into signage.sign_map_pins (
        organization_id,
        project_id,
        sign_id,
        map_id,
        x,
        y
      ) values (
        v_organization_id,
        v_project_id,
        v_sign_id,
        v_map_id,
        (v_pin ->> 'x')::numeric,
        (v_pin ->> 'y')::numeric
      );
    end loop;
  end loop;

  if v_origin_opportunity_id is not null then
    insert into app.project_opportunity_links (
      organization_id,
      project_id,
      opportunity_id,
      link_role,
      linked_by_user_id
    ) values (
      v_organization_id,
      v_project_id,
      v_origin_opportunity_id,
      'ORIGIN',
      v_actor_user_id
    );
  end if;

  insert into app.project_stage_events (
    organization_id,
    project_id,
    milestone,
    actor_user_id,
    trace_id,
    metadata
  ) values (
    v_organization_id,
    v_project_id,
    'details_complete',
    v_actor_user_id,
    v_trace_id,
    jsonb_build_object('origin', v_origin)
  );

  insert into private.project_audit_events (
    organization_id,
    project_id,
    actor_user_id,
    action,
    before_state,
    after_state,
    trace_id
  ) values (
    v_organization_id,
    v_project_id,
    v_actor_user_id,
    'PROJECT_CREATED',
    null,
    jsonb_build_object(
      'projectId', v_project_id::text,
      'origin', v_origin,
      'originOpportunityId', v_origin_opportunity_id::text
    ),
    v_trace_id
  );

  insert into private.project_outbox_messages (
    organization_id,
    project_id,
    topic,
    payload,
    trace_id
  ) values (
    v_organization_id,
    v_project_id,
    'project.created',
    jsonb_build_object(
      'organizationId', v_organization_id::text,
      'projectId', v_project_id::text,
      'traceId', v_trace_id
    ),
    v_trace_id
  );

  insert into private.idempotency_keys (
    organization_id,
    command_scope,
    idempotency_key,
    command_hash,
    actor_user_id,
    result_project_id,
    result_payload,
    trace_id
  ) values (
    v_organization_id,
    'CREATE_PROJECT',
    v_idempotency_key,
    v_command_hash,
    v_actor_user_id,
    v_project_id,
    jsonb_build_object('projectId', v_project_id::text, 'version', 1),
    v_trace_id
  );

  return query select v_project_id, false;
end;
$$;
