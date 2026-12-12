-- OUR DESIGN. Production-safe, read-only behavior/ACL contract: no tenant/Auth
-- creation, no fixture inserts and no archived evidence mutation. Run only after
-- the reviewed forward migration. Real HTTP/JWT session evidence is a separate
-- integration gate; this checks the actual SQL under Data API database roles.
begin read only;
set local statement_timeout = '20s';

do $$
declare
  v_private oid := to_regprocedure('private.read_discovery_archive(bigint,text,integer)');
  v_api oid := to_regprocedure('api.read_discovery_archive(bigint,text,integer)');
  v_organization bigint;
  v_actor uuid;
  v_other_organization bigint;
begin
  if v_private is null or v_api is null then
    raise exception 'DISCOVERY_READ_RPC_MISSING';
  end if;
  if not exists (
    select 1 from pg_proc p where p.oid = v_private and p.prosecdef
      and p.provolatile = 's' and p.prorettype = 'jsonb'::regtype
      and p.proconfig @> array['search_path=""']
      and exists (select 1 from unnest(p.proconfig) c where lower(c) = 'timezone=utc')
  ) or not exists (
    select 1 from pg_proc p where p.oid = v_api and not p.prosecdef
      and p.provolatile = 's' and p.proconfig @> array['search_path=""']
  ) then raise exception 'DISCOVERY_READ_FUNCTION_SECURITY_CONTRACT'; end if;
  if exists (
    select 1 from pg_proc p,
      lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.oid in (v_private, v_api) and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  ) or has_function_privilege('anon', v_private, 'EXECUTE')
     or has_function_privilege('anon', v_api, 'EXECUTE')
     or has_function_privilege('service_role', v_private, 'EXECUTE')
     or has_function_privilege('service_role', v_api, 'EXECUTE')
     or not has_function_privilege('authenticated', v_private, 'EXECUTE')
     or not has_function_privilege('authenticated', v_api, 'EXECUTE') then
    raise exception 'DISCOVERY_READ_EXECUTE_ACL_CONTRACT';
  end if;
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'private' and c.relkind = 'r'
      and c.relname like 'discovery_%'
      and (not c.relrowsecurity or not c.relforcerowsecurity
        or has_table_privilege('authenticated', c.oid, 'SELECT')
        or has_table_privilege('anon', c.oid, 'SELECT'))
  ) then raise exception 'DISCOVERY_ARCHIVE_DIRECT_TABLE_LEAK'; end if;

  -- Use an existing real member without printing identifiers or contact values.
  select m.organization_id, m.user_id into v_organization, v_actor
  from app.organization_members m join app.organizations o on o.id = m.organization_id
  where m.status = 'active' and o.status = 'active'
  order by m.organization_id, m.id limit 1;
  if v_organization is null or v_actor is null then
    raise exception 'EXISTING_ACTIVE_MEMBER_REQUIRED_FOR_DISCOVERY_CONTRACT';
  end if;
  select o.id into v_other_organization from app.organizations o
  where o.id <> v_organization and not exists (
    select 1 from app.organization_members m
    where m.organization_id = o.id and m.user_id = v_actor and m.status = 'active'
  ) order by o.id limit 1;
  if exists (select 1 from app.organizations where id = 9223372036854775807) then
    raise exception 'DISCOVERY_CONTRACT_ABSENT_ORGANIZATION_PRECONDITION';
  end if;
  perform set_config('request.jwt.claim.sub', v_actor::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_actor::text, 'role', 'authenticated'
  )::text, true);
  perform set_config('discovery_contract.organization', v_organization::text, true);
  perform set_config('discovery_contract.other_organization',
    coalesce(v_other_organization::text, ''), true);
end;
$$;

set local role authenticated;
do $$
declare
  v_organization bigint := current_setting('discovery_contract.organization')::bigint;
  v_other text := current_setting('discovery_contract.other_organization');
  v_result jsonb;
  v_count integer;
  v_days integer;
  v_item jsonb;
  v_contact jsonb;
begin
  v_result := api.read_discovery_archive(v_organization, 'US:TX:CITY:AUSTIN');
  if v_result ->> 'regionKey' <> 'US:TX:CITY:AUSTIN'
     or jsonb_typeof(v_result -> 'items') <> 'array'
     or jsonb_typeof(v_result -> 'sourceStatus') <> 'array'
     or v_result ->> 'coverageStatus' is null then
    raise exception 'DISCOVERY_READ_PUBLIC_SUMMARY_SHAPE';
  end if;
  if v_result::text ~ '"(raw_payload|rawPayload|actor_key|actorKey|owner|applicant|other)"[[:space:]]*:' then
    raise exception 'DISCOVERY_READ_RAW_OR_OWNER_LEAK';
  end if;
  for v_item in select value from jsonb_array_elements(v_result -> 'items') loop
    if v_item ->> 'organizationId' <> v_organization::text
       or v_item ->> 'id' !~ '^[0-9]+$'
       or v_item ->> 'leadKey' is null
       or (v_item ->> 'appliedOn')::date < (statement_timestamp() at time zone 'UTC')::date - 29
       or (v_item ->> 'appliedOn')::date > (statement_timestamp() at time zone 'UTC')::date
       or v_item ->> 'supplierSelection' <> 'UNKNOWN'
       or v_item #>> '{signCheckEvidence,isLive}' <> 'false'
       or v_item #>> '{renovationEvidence,sourceKey}' is null
       or v_item #>> '{renovationEvidence,recordId}' is null
       or v_item #>> '{renovationEvidence,url}' !~ '^https://'
       or v_item #>> '{renovationEvidence,rawHash}' !~ '^sha256:[a-f0-9]{64}$'
       or v_item #>> '{renovationEvidence,observedAt}' is null
       or v_item #>> '{renovationEvidence,permissionUrl}' !~ '^https://' then
      raise exception 'DISCOVERY_READ_PROVENANCE_OR_DATE_CONTRACT';
    end if;
    if (v_item ->> 'signCheckedAt')::timestamptz < statement_timestamp() - interval '24 hours'
       and v_item #>> '{signCheckEvidence,freshnessStatus}' <> 'STALE' then
      raise exception 'DISCOVERY_READ_STALE_NEGATIVE_CHECK_MISREPRESENTED';
    end if;
    for v_contact in select value from jsonb_array_elements(v_item -> 'contacts') loop
      if v_contact ->> 'identityStatus' <> 'VERIFIED'
         or v_contact ->> 'permissionStatus' <> 'PUBLIC_BUSINESS'
         or v_contact ->> 'suppressionStatus' <> 'CLEAR'
         or v_contact #>> '{verification,state}' <> 'VERIFIED_MULTI_SOURCE'
         or v_contact #>> '{verification,ruleVersion}' <> 'contact-multisource-v2'
         or (v_contact #>> '{verification,independentIdentityChannels}')::integer < 2
         or (v_contact #>> '{verification,independentContactChannels}')::integer < 2
         or (v_contact #>> '{verification,hasFirstPartyContact}' <> 'true'
           and v_contact #>> '{verification,hasAuthoritativeGovernmentContact}' <> 'true')
         or v_contact #>> '{verification,hasConflict}' <> 'false'
         or jsonb_array_length(v_contact -> 'evidenceProvenance') < 2 then
        raise exception 'DISCOVERY_SINGLE_SOURCE_CONTACT_UPGRADED';
      end if;
    end loop;
  end loop;

  v_result := api.read_discovery_archive(v_organization, 'US:ZZ:CITY:DISCOVERY_UNREGISTERED');
  if v_result ->> 'coverageStatus' <> 'UNAVAILABLE'
     or v_result #>> '{sourceStatus,0,readStatus}' <> 'REGION_NOT_REGISTERED'
     or jsonb_array_length(v_result -> 'items') <> 0 then
    raise exception 'DISCOVERY_UNKNOWN_REGION_MISREPRESENTED_AS_ZERO';
  end if;
  foreach v_days in array array[-1, 0, 31, null] loop
    begin
      perform api.read_discovery_archive(v_organization, 'US:TX:CITY:AUSTIN', v_days);
      raise exception 'DISCOVERY_UNBOUNDED_DAY_INPUT_ACCEPTED';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform api.read_discovery_archive(v_organization, repeat('X', 121), 30);
    raise exception 'DISCOVERY_UNBOUNDED_REGION_ACCEPTED';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform api.read_discovery_archive(9223372036854775807, 'US:TX:CITY:AUSTIN', 30);
    raise exception 'DISCOVERY_FAKE_ORGANIZATION_ACCEPTED';
  exception when insufficient_privilege then null;
  end;
  if v_other <> '' then
    begin
      perform api.read_discovery_archive(v_other::bigint, 'US:TX:CITY:AUSTIN', 30);
      raise exception 'DISCOVERY_CROSS_ORGANIZATION_READ_ACCEPTED';
    exception when insufficient_privilege then null;
    end;
  end if;
  begin
    perform id from private.discovery_contact_candidates limit 1;
    raise exception 'DISCOVERY_AUTHENTICATED_DIRECT_CONTACT_LEAK';
  exception when insufficient_privilege then null;
  end;
  -- Missing UID is denied even when the database role is authenticated.
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  begin
    perform api.read_discovery_archive(v_organization, 'US:TX:CITY:AUSTIN', 30);
    raise exception 'DISCOVERY_MISSING_AUTH_UID_ACCEPTED';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

set local role anon;
do $$
begin
  begin
    perform api.read_discovery_archive(1, 'US:TX:CITY:AUSTIN', 30);
    raise exception 'DISCOVERY_ANONYMOUS_RPC_ACCEPTED';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- These aggregate assertions are deliberately tied to the reviewed cohort, not
-- to fixture contacts. They reveal counts/booleans only. They remain valid when
-- the dated leads age out: only currently in-window records are compared.
do $$
declare
  v_organization bigint := current_setting('discovery_contract.organization')::bigint;
  v_actor uuid;
  v_result jsonb;
  v_expected integer;
begin
  select m.user_id into strict v_actor from app.organization_members m
  where m.organization_id = v_organization and m.status = 'active'
  order by m.id limit 1;
  perform set_config('request.jwt.claim.sub', v_actor::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_actor::text, 'role', 'authenticated'
  )::text, true);
  v_result := api.read_discovery_archive(v_organization, 'US:TX:CITY:AUSTIN', 30);
  select least(count(*), 200)::integer into v_expected
  from private.discovery_leads l join private.discovery_regions r on r.id = l.region_id
  where r.region_key = 'US:TX:CITY:AUSTIN'
    and l.applied_on >= (statement_timestamp() at time zone 'UTC')::date - 29
    and l.applied_on <= (statement_timestamp() at time zone 'UTC')::date;
  if jsonb_array_length(v_result -> 'items') <> v_expected then
    raise exception 'DISCOVERY_ARCHIVED_LEADS_NOT_READABLE';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_result -> 'items') l,
      lateral jsonb_array_elements(l -> 'contacts') c
    where c ->> 'id' = (select id::text from private.discovery_contact_candidates
      where candidate_key = 'US:TX:AUSTIN:13803182:TABS:TENANT:PHONE')
  ) and (
    select count(distinct r.source_id) from private.discovery_contact_evidence e
    join private.discovery_contact_candidates c on c.id = e.candidate_id
    join private.discovery_records r on r.id = e.record_id
    where c.candidate_key = 'US:TX:AUSTIN:13803182:TABS:TENANT:PHONE'
      and e.claim_type = 'CONTACT_VALUE'
  ) < 2 then
    raise exception 'DISCOVERY_REVIEWED_SINGLE_SOURCE_PHONE_LEAK';
  end if;
end;
$$;

select 'PASS' as discovery_archive_read_contract,
  case when current_setting('discovery_contract.other_organization') <> ''
    then 'CHECKED_EXISTING_OTHER_ORGANIZATION'
    else 'NO_EXISTING_UNAUTHORIZED_ORGANIZATION_AVAILABLE'
  end as cross_organization_case,
  'NO_TENANT_AUTH_OR_ARCHIVE_WRITES' as write_scope;
commit;
