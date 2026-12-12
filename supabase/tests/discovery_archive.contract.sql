-- Read metadata and exercise refusal paths only against this import's own keys.
-- No tenant, Auth, project or evidence mutation survives any attempted check.
begin;
set local statement_timeout = '10s';
do $$
declare n integer;
begin
  select count(*) into n from pg_class c join pg_namespace ns on ns.oid=c.relnamespace
  where ns.nspname='private' and c.relkind='r' and c.relname like 'discovery_%'
    and c.relrowsecurity and c.relforcerowsecurity
    and not has_table_privilege('anon',c.oid,'select')
    and not has_table_privilege('authenticated',c.oid,'select');
  if n<>9 then raise exception 'DISCOVERY_PRIVATE_RLS_CONTRACT'; end if;
  if (select count(*) from private.discovery_leads where lead_key in
    ('US:TX:AUSTIN:PR:13812621','US:TX:AUSTIN:PR:13803182'))<>2 then
    raise exception 'DISCOVERY_COHORT_NOT_ARCHIVED';
  end if;
  if exists(select 1 from private.discovery_leads where lead_key in
    ('US:TX:AUSTIN:PR:13812621','US:TX:AUSTIN:PR:13803182') and supplier_selection<>'UNKNOWN') then
    raise exception 'SUPPLIER_SELECTION_NOT_EVIDENCED';
  end if;
end $$;

do $$
declare target bigint;
begin
  select r.id into strict target from private.discovery_records r
  join private.discovery_source_catalog s on s.id=r.source_id
  where s.source_key='TX-AUSTIN-PLAN-REVIEW' and r.source_record_id='13803182';
  begin
    update private.discovery_records set raw_payload=raw_payload where id=target;
    raise exception 'EVIDENCE_MUTATION_NOT_REJECTED';
  exception when sqlstate '55000' then null;
  end;
  begin
    update private.discovery_source_catalog set name=name
    where source_key='TX-AUSTIN-PLAN-REVIEW' and source_version=1;
    raise exception 'SOURCE_VERSION_MUTATION_NOT_REJECTED';
  exception when sqlstate '55000' then null;
  end;
  begin
    update private.discovery_contact_candidates set authority_status='CONFIRMED',buyer_authority='CONFIRMED'
    where candidate_key='US:TX:AUSTIN:13803182:TABS:TENANT:PHONE';
    raise exception 'UNSUPPORTED_BUYER_AUTHORITY_ACCEPTED';
  exception when check_violation then null;
  end;
end $$;

set local role authenticated;
do $$
begin
  begin
    perform id from private.discovery_contact_candidates limit 1;
    raise exception 'AUTHENTICATED_CONTACT_LEAK';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform id from private.discovery_contact_candidates limit 1;
    raise exception 'ANONYMOUS_CONTACT_LEAK';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select 'PASS' as archive_contract,
  (select count(*) from private.discovery_regions where region_type='STATE') as states,
  (select count(*) from private.discovery_source_catalog where channel_key is null) as permit_sources,
  (select count(distinct source_key) from private.discovery_source_catalog where channel_key is not null) as contact_paths,
  (select count(*) from private.discovery_source_catalog where channel_key is not null) as contact_config_versions,
  (select count(*) from private.discovery_records) as evidence_records,
  (select count(*) from private.discovery_leads) as leads,
  (select count(*) from private.discovery_contact_candidates) as contact_candidates,
  (select count(*) from private.discovery_contact_evidence) as contact_evidence,
  (select count(*) from private.discovery_contact_searches where outcome='NOT_RUN') as paths_not_run,
  (select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records) as raw_hashes_valid,
  (select count(*) from private.discovery_source_catalog where status='ACTIVE') as auto_active_sources;
commit;
