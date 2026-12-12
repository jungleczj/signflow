-- Scoped real-row contract: no Auth/tenant creation, no persisted Project,
-- no source mutation, no PII output. Existing adopted source is replayed only.
begin;
set local statement_timeout = '20s';
do $$
declare
  a app.discovery_opportunity_adoptions%rowtype;
  actual record;
  other_lead text;
  other_org bigint;
  definition text;
begin
  if not (select relforcerowsecurity from pg_class where oid='app.discovery_opportunity_adoptions'::regclass)
    or has_table_privilege('authenticated','app.discovery_opportunity_adoptions','INSERT')
    or has_table_privilege('anon','app.discovery_opportunity_adoptions','SELECT')
    or has_function_privilege('anon','api.adopt_discovery_lead(bigint,text,text,text,text)','EXECUTE') then
    raise exception 'DISCOVERY_ADOPTION_ACL';
  end if;
  if exists(select 1 from app.discovery_opportunity_adoptions adopted
    left join private.discovery_leads l on l.lead_key=adopted.lead_key
    where adopted.source_record_id is distinct from l.renovation_record_id) then
    raise exception 'DISCOVERY_ADOPTION_SOURCE_FK';
  end if;
  select pg_get_functiondef('private.adopt_discovery_lead(bigint,text,uuid,text,text,text)'::regprocedure) into definition;
  if definition not like '%v_stored_lead_key <> p_lead_key%'
    or definition not like '%revoked.status=''REJECTED''%'
    or definition not like '%pg_advisory_xact_lock%' then raise exception 'DISCOVERY_ADOPTION_INTEGRITY_GUARDS'; end if;
  select adopted.* into a from app.discovery_opportunity_adoptions adopted
    join app.organization_members m on m.organization_id=adopted.organization_id and m.user_id=adopted.actor_user_id and m.status='active'
    order by adopted.id limit 1;
  if not found then raise exception 'DISCOVERY_ADOPTION_REAL_ROW_PRECONDITION'; end if;
  perform set_config('request.jwt.claim.sub',a.actor_user_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a.actor_user_id,'role','authenticated')::text,true);
  select * into actual from api.adopt_discovery_lead(a.organization_id,a.lead_key,a.idempotency_key,a.command_hash,'discovery-adoption-real-replay');
  if actual.opportunity_id<>a.opportunity_id or not actual.replayed or actual.resulting_version<>(select version from app.opportunities where id=a.opportunity_id and organization_id=a.organization_id) then
    raise exception 'DISCOVERY_ADOPTION_REAL_REPLAY';
  end if;
  select lead_key into other_lead from private.discovery_leads where lead_key<>a.lead_key order by id limit 1;
  if other_lead is null then raise exception 'DISCOVERY_ADOPTION_SECOND_LEAD_PRECONDITION'; end if;
  begin
    perform api.adopt_discovery_lead(a.organization_id,other_lead,a.idempotency_key,a.command_hash,'discovery-adoption-wrong-lead');
    raise exception 'DISCOVERY_ADOPTION_WRONG_LEAD_ACCEPTED';
  exception when unique_violation then
    if SQLERRM<>'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  begin
    perform api.adopt_discovery_lead(a.organization_id,a.lead_key,a.idempotency_key,a.command_hash||'-changed','discovery-adoption-wrong-hash');
    raise exception 'DISCOVERY_ADOPTION_WRONG_HASH_ACCEPTED';
  exception when unique_violation then
    if SQLERRM<>'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  select o.id into other_org from app.organizations o where o.status='active' and not exists(select 1 from app.organization_members m where m.organization_id=o.id and m.user_id=a.actor_user_id and m.status='active') order by o.id limit 1;
  if other_org is null then raise exception 'DISCOVERY_ADOPTION_OTHER_ORG_PRECONDITION'; end if;
  begin
    perform api.adopt_discovery_lead(other_org,a.lead_key,'discovery-adoption-cross-org',a.command_hash,'discovery-adoption-cross-org');
    raise exception 'DISCOVERY_ADOPTION_CROSS_ORG_ACCEPTED';
  exception when insufficient_privilege then
    if SQLERRM<>'ACTIVE_MEMBERSHIP_REQUIRED' then raise; end if;
  end;
end;
$$;
rollback;
select 'PASS' as discovery_adoption_contract;
