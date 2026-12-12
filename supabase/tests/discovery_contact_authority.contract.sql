-- Run the deployed rule's own CTEs over actual archived data. Variants are
-- read-only query transformations, not fixture/tenant/Auth writes. No PII output.
begin read only;
set local statement_timeout='25s';
do $$
declare
 definition text; rule_sql text; altered text; query text;
 candidate_count integer; winner_count integer; phone_channels integer;
begin
 definition:=pg_get_functiondef('private.read_discovery_archive(bigint,text,integer)'::regprocedure);
 if position('contact-multisource-v2' in definition)=0 then
  raise exception 'CONTACT_RULE_V2_NOT_DEPLOYED';
 end if;
 rule_sql:=substring(definition from position('with recursive region_ancestors' in definition)
  for position('), contact_destinations as (' in definition)-position('with recursive region_ancestors' in definition));
 rule_sql:=rule_sql||') ';
 rule_sql:=replace(rule_sql,'v_region.parent_id', '(select parent_id from private.discovery_regions where region_key=''US:TX:CITY:AUSTIN'')');
 rule_sql:=replace(rule_sql,'v_region.id', '(select id from private.discovery_regions where region_key=''US:TX:CITY:AUSTIN'')');
 rule_sql:=replace(rule_sql,'v_today','(statement_timestamp() at time zone ''UTC'')::date');
 rule_sql:=replace(rule_sql,'v_now','statement_timestamp()');
 rule_sql:=replace(rule_sql,'p_days','30');
 query:='select (select count(*)::integer from scored_candidates), (select count(*)::integer from winners), (select contact_channels from scored_candidates where candidate_key=''US:TX:AUSTIN:13803182:TABS:TENANT:PHONE'')';
 execute rule_sql||query into candidate_count,winner_count,phone_channels;
 if candidate_count<>2 or winner_count<>1 or phone_channels<>2 then
  raise exception 'CONTACT_REAL_MULTISOURCE_WINNER_NOT_FOUND';
 end if;

 -- Removing the independent directory must remove eligibility. Repeated claims
 -- or new keys in the same family cannot replace that missing second source.
 altered:=replace(rule_sql,'candidate_evidence as materialized (','archived_evidence as materialized (');
 altered:=replace(altered,'), independent_claims as (',
  '), candidate_evidence as materialized (select * from archived_evidence where source_family<>''yelp|yelp''), independent_claims as (');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 or phone_channels<>1 then raise exception 'CONTACT_SINGLE_SOURCE_PUBLISHED'; end if;
 altered:=replace(altered,'where source_family<>''yelp|yelp''), independent_claims',
  'where source_family<>''yelp|yelp'' union all select candidate_id,record_id,claim_type,first_party,independence_key||'':mirror'',source_family from archived_evidence where source_family<>''yelp|yelp''), independent_claims');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 or phone_channels<>1 then raise exception 'CONTACT_SAME_FAMILY_MIRROR_COUNTED_TWICE'; end if;

 -- A copied source using the same editorial origin remains one group even if
 -- the platform label differs. Mirrors cannot manufacture a second source.
 altered:=replace(rule_sql,'candidate_evidence as materialized (','archived_evidence as materialized (');
 altered:=replace(altered,'), independent_claims as (',
  '), candidate_evidence as materialized (select * from archived_evidence where source_family<>''yelp|yelp'' union all select candidate_id,record_id,claim_type,first_party,independence_key,''zz-mirror|mirror'' from archived_evidence where source_family<>''yelp|yelp''), independent_claims as (');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 or phone_channels<>1 then raise exception 'CONTACT_SHARED_ORIGIN_MIRROR_COUNTED_TWICE'; end if;

 altered:=replace(rule_sql,'''contact:tdlr-tenant''','''contact:not-tenant''');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 then raise exception 'CONTACT_UNTRUSTED_PRIMARY_ACCEPTED'; end if;

 altered:=replace(rule_sql,') as has_conflict',') or true as has_conflict');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 then raise exception 'CONTACT_CONFLICT_ACCEPTED'; end if;

 -- Two equal highest eligible rows must fail closed. This query-only duplicate
 -- exercises the deployed tie gate without creating another contact in DB.
 altered:=replace(rule_sql,'eligible_candidates as (','base_eligible_candidates as (');
 altered:=replace(altered,'), ranked_candidates as (',
  '), eligible_candidates as (select * from base_eligible_candidates union all select * from base_eligible_candidates), ranked_candidates as (');
 execute altered||query into candidate_count,winner_count,phone_channels;
 if winner_count<>0 then raise exception 'CONTACT_AMBIGUOUS_HIGHEST_PUBLISHED'; end if;
end;
$$;
select 'PASS' as discovery_contact_authority_contract,
 'ACTUAL_DEPLOYED_RULE_AND_ARCHIVED_SOURCES' as evidence,
 'NO_DATABASE_WRITES_OR_PII_OUTPUT' as scope;
commit;
