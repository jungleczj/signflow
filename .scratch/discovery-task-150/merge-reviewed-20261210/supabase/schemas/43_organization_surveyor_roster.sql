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
