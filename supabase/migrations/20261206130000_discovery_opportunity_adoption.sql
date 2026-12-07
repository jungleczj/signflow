-- source: supabase/schemas/158_discovery_opportunity_adoption.sql
-- OUR DESIGN: adopt one read-only discovery archive lead into the tenant's
-- writable opportunity table. This is a manual, idempotent actor command; it
-- never creates a Project, sends outreach, or publishes contact data.

create table app.discovery_opportunity_adoptions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  lead_key text not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  created_at timestamptz not null default now(),
  constraint discovery_adoptions_lead_not_blank check (btrim(lead_key) <> ''),
  constraint discovery_adoptions_idempotency_not_blank check (btrim(idempotency_key) <> ''),
  constraint discovery_adoptions_hash_not_blank check (btrim(command_hash) <> ''),
  constraint discovery_adoptions_trace_not_blank check (btrim(trace_id) <> ''),
  constraint discovery_adoptions_idempotency_unique unique (organization_id, idempotency_key),
  constraint discovery_adoptions_lead_unique unique (organization_id, lead_key),
  constraint discovery_adoptions_opportunity_fk foreign key (organization_id, opportunity_id)
    references app.opportunities (organization_id, id) on delete restrict,
  constraint discovery_adoptions_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

alter table app.discovery_opportunity_adoptions enable row level security;

create policy discovery_adoptions_select
on app.discovery_opportunity_adoptions
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

revoke all on table app.discovery_opportunity_adoptions
  from public, anon, authenticated, service_role;
grant select on table app.discovery_opportunity_adoptions to authenticated;

create function private.adopt_discovery_lead(
  p_organization_id bigint,
  p_lead_key text,
  p_actor_user_id uuid,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  opportunity_id bigint,
  business_name text,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lead private.discovery_leads%rowtype;
  v_opportunity_id bigint;
  v_business_name text;
  v_version bigint;
  v_stored_hash text;
  v_stored_actor uuid;
  v_stored_opportunity_id bigint;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if btrim(coalesce(p_lead_key, '')) = ''
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'ADOPTION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organizations o
    where o.id = p_organization_id and o.status = 'active'
  ) or not exists (
    select 1 from app.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = p_actor_user_id
      and m.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select l.* into v_lead
  from private.discovery_leads l
  where l.lead_key = p_lead_key;
  if not found then
    raise exception using errcode = 'P0002', message = 'DISCOVERY_LEAD_NOT_FOUND';
  end if;

  if exists (
    select 1 from app.entity_suppressions s
    where s.organization_id = p_organization_id
      and (
        (s.entity_kind = 'OPPORTUNITY' and lower(s.entity_key) = lower(p_lead_key))
        or (s.entity_kind = 'BUSINESS_ENTITY' and lower(s.entity_key) in (
          lower(coalesce(v_lead.business_name, '')), lower(coalesce(v_lead.entity_name, ''))
        ))
      )
  ) then
    raise exception using errcode = '42501', message = 'ORGANIZATION_SUPPRESSION_ACTIVE';
  end if;

  select a.command_hash, a.actor_user_id, a.opportunity_id
  into v_stored_hash, v_stored_actor, v_stored_opportunity_id
  from app.discovery_opportunity_adoptions a
  where a.organization_id = p_organization_id
    and a.idempotency_key = p_idempotency_key;
  if found then
    if v_stored_hash <> p_command_hash
       or v_stored_actor <> p_actor_user_id
       or v_stored_opportunity_id is null then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    select o.business_name, o.version
    into v_business_name, v_version
    from app.opportunities o
    where o.organization_id = p_organization_id and o.id = v_stored_opportunity_id;
    return query select v_stored_opportunity_id, v_business_name, v_version, true;
    return;
  end if;

  select a.opportunity_id, a.actor_user_id
  into v_stored_opportunity_id, v_stored_actor
  from app.discovery_opportunity_adoptions a
  where a.organization_id = p_organization_id and a.lead_key = p_lead_key;
  if found then
    if v_stored_actor <> p_actor_user_id then
      raise exception using errcode = '42501', message = 'ADOPTION_ACTOR_MISMATCH';
    end if;
    select o.business_name, o.version
    into v_business_name, v_version
    from app.opportunities o
    where o.organization_id = p_organization_id and o.id = v_stored_opportunity_id;
    return query select v_stored_opportunity_id, v_business_name, v_version, true;
    return;
  end if;

  v_business_name := coalesce(
    nullif(btrim(coalesce(v_lead.business_name, '')), ''),
    nullif(btrim(coalesce(v_lead.entity_name, '')), ''),
    'Business not identified'
  );

  insert into app.opportunities (
    organization_id, business_name, stage, next_action, version
  ) values (
    p_organization_id, v_business_name, 'NEW',
    'Verify storefront, sign applications and supplier selection', 1
  )
  returning id, version into v_opportunity_id, v_version;

  insert into app.discovery_opportunity_adoptions (
    organization_id, opportunity_id, lead_key, actor_user_id,
    idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, v_opportunity_id, p_lead_key, p_actor_user_id,
    p_idempotency_key, p_command_hash, p_trace_id
  );

  return query select v_opportunity_id, v_business_name, v_version, false;
end;
$$;

create function api.adopt_discovery_lead(
  p_organization_id bigint,
  p_lead_key text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  opportunity_id bigint,
  business_name text,
  resulting_version bigint,
  replayed boolean
)
language sql
set search_path = ''
as $$
  select * from private.adopt_discovery_lead(
    p_organization_id, p_lead_key, (select auth.uid()),
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

revoke all on function private.adopt_discovery_lead(bigint, text, uuid, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function api.adopt_discovery_lead(bigint, text, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function private.adopt_discovery_lead(bigint, text, uuid, text, text, text)
  to authenticated;
grant execute on function api.adopt_discovery_lead(bigint, text, text, text, text)
  to authenticated;
