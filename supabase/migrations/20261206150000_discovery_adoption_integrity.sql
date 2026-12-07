-- source: supabase/schemas/160_discovery_adoption_integrity.sql
-- OUR DESIGN: forward integrity repair for explicit archive adoption. No Project
-- is created here. Preserve a frozen source FK and serialize by org + lead.
-- Existing deployed schema158/migration are immutable.
alter table app.discovery_opportunity_adoptions force row level security;
alter table app.discovery_opportunity_adoptions add column source_record_id bigint references private.discovery_records(id) on delete restrict;
update app.discovery_opportunity_adoptions a set source_record_id=l.renovation_record_id
from private.discovery_leads l where a.lead_key=l.lead_key and a.source_record_id is null;
alter table app.discovery_opportunity_adoptions alter column source_record_id set not null;
create index discovery_adoption_source_idx on app.discovery_opportunity_adoptions(source_record_id);
create trigger discovery_adoption_active_actor before insert or update of organization_id, actor_user_id
on app.discovery_opportunity_adoptions for each row execute function private.enforce_active_membership_reference('actor_user_id');

create or replace function private.adopt_discovery_lead(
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
  v_stored_lead_key text;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if btrim(coalesce(p_lead_key, '')) = ''
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = ''
     or length(p_lead_key)>200 or length(p_idempotency_key)>200
     or length(p_trace_id)>200 or length(p_command_hash)>200 then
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

  perform pg_advisory_xact_lock(hashtextextended(p_organization_id::text || ':DISCOVERY_ADOPTION:' || p_lead_key, 0));

  select l.* into v_lead
  from private.discovery_leads l
  where l.lead_key = p_lead_key;
  if not found then
    raise exception using errcode = 'P0002', message = 'DISCOVERY_LEAD_NOT_FOUND';
  end if;

  if not exists(select 1 from private.discovery_records r join private.discovery_source_catalog s on s.id=r.source_id
    where r.id=v_lead.renovation_record_id and r.permission_status in ('PUBLIC_READ','APPROVED')
      and s.permission_status in ('PUBLIC_READ','APPROVED') and r.observed_at<=statement_timestamp()
      and s.status <> 'REJECTED'
      and (select latest.permission_status from private.discovery_source_catalog latest
        where latest.source_key=s.source_key order by latest.source_version desc limit 1) in ('PUBLIC_READ','APPROVED')
      and not exists(select 1 from private.discovery_source_catalog revoked where revoked.source_key=s.source_key
        and revoked.source_version>=s.source_version and (revoked.status='REJECTED' or revoked.permission_status='NOT_ALLOWED'))) then
    raise exception using errcode='42501',message='DISCOVERY_SOURCE_NOT_APPROVED';
  end if;
  if p_organization_id is distinct from (select m.organization_id from api.active_memberships m
    where m.user_id=p_actor_user_id and m.status='active' order by m.organization_id limit 1) then
    raise exception using errcode='42501',message='WORKSPACE_MISMATCH';
  end if;

  if exists (
    select 1 from app.entity_suppressions s
    where s.organization_id = p_organization_id
      and (
        (s.entity_kind = 'OPPORTUNITY' and (
          lower(s.entity_key) in (lower(p_lead_key), 'discovery:'||v_lead.id::text)
          or exists(select 1 from app.discovery_opportunity_adoptions a where a.organization_id=p_organization_id
            and a.lead_key=p_lead_key and a.opportunity_id::text=lower(btrim(s.entity_key)))
          or not exists(select 1 from app.discovery_opportunity_adoptions a where a.organization_id=p_organization_id and a.lead_key=p_lead_key)))
        -- Until a source business entity has a durable tenant bridge, an
        -- unrelated-looking entity ID cannot be certified unrelated.
        or s.entity_kind = 'BUSINESS_ENTITY'
        or (s.entity_kind='DOMAIN' and (v_lead.website_url is null or
          regexp_replace(split_part(regexp_replace(lower(btrim(s.entity_key)),'^https?://',''), '/', 1),'^www[.]','') !~ '^[a-z0-9][a-z0-9.-]*[.][a-z]{2,}$'
          or regexp_replace(split_part(regexp_replace(lower(v_lead.website_url),'^https?://',''), '/', 1),'^www[.]','') = regexp_replace(split_part(regexp_replace(lower(btrim(s.entity_key)),'^https?://',''), '/', 1),'^www[.]','')
          or right(regexp_replace(split_part(regexp_replace(lower(v_lead.website_url),'^https?://',''), '/', 1),'^www[.]',''),length(regexp_replace(split_part(regexp_replace(lower(btrim(s.entity_key)),'^https?://',''), '/', 1),'^www[.]',''))+1) = '.'||regexp_replace(split_part(regexp_replace(lower(btrim(s.entity_key)),'^https?://',''), '/', 1),'^www[.]','')))
      )
  ) then
    raise exception using errcode = '42501', message = 'ORGANIZATION_SUPPRESSION_ACTIVE';
  end if;

  select a.command_hash, a.actor_user_id, a.opportunity_id, a.lead_key
  into v_stored_hash, v_stored_actor, v_stored_opportunity_id, v_stored_lead_key
  from app.discovery_opportunity_adoptions a
  where a.organization_id = p_organization_id
    and a.idempotency_key = p_idempotency_key;
  if found then
    if v_stored_hash <> p_command_hash
       or v_stored_actor <> p_actor_user_id
       or v_stored_lead_key <> p_lead_key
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
    idempotency_key, command_hash, trace_id, source_record_id
  ) values (
    p_organization_id, v_opportunity_id, p_lead_key, p_actor_user_id,
    p_idempotency_key, p_command_hash, p_trace_id, v_lead.renovation_record_id
  );

  return query select v_opportunity_id, v_business_name, v_version, false;
end;
$$;
