begin read only;
set local statement_timeout='20s';
do $$
declare member record; result jsonb; contacts integer; leads integer;
begin
 select m.organization_id,m.user_id into strict member
 from app.organization_members m join app.organizations o on o.id=m.organization_id
 where m.status='active' and o.status='active' order by m.organization_id,m.id limit 1;
 perform set_config('request.jwt.claim.sub',member.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',member.user_id::text,'role','authenticated')::text,true);
 result:=api.read_discovery_archive(member.organization_id,'US:IL:CITY:CHICAGO',30);
 select coalesce(sum(jsonb_array_length(l->'contacts')),0)::integer into contacts from jsonb_array_elements(result->'items') l;
 perform set_config('discovery.chicago_member_count',jsonb_array_length(result->'items')::text,true);
 perform set_config('discovery.chicago_member_contacts',contacts::text,true);
 select sum(jsonb_array_length(x->'items'))::integer into leads from (
  select api.read_discovery_archive(member.organization_id,k,30) x
  from unnest(array['US:TX:CITY:AUSTIN','US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY','US:NY:CITY:NEW_YORK_CITY','US:IL:CITY:CHICAGO']) k
 ) z;
 perform set_config('discovery.four_region_member_leads',leads::text,true);
end;$$;
select jsonb_build_object(
 'newLeads',(select count(*) from private.discovery_leads where actor_key='system:task150:chicago-published:20261207'),
 'newCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:chicago-published:20261207'),
 'newEvidenceLinks',(select count(*) from private.discovery_contact_evidence where actor_key='system:task150:chicago-published:20261207'),
 'newSearches',(select jsonb_object_agg(outcome,records) from (select outcome,count(*) records from private.discovery_contact_searches where actor_key='system:task150:chicago-published:20261207' group by outcome) x),
 'newCandidateWithheldForConflict',(select bool_and(identity_status='CONFLICT' and confidence_level='CANDIDATE' and buyer_authority='UNKNOWN' and reachability='UNKNOWN') from private.discovery_contact_candidates where actor_key='system:task150:chicago-published:20261207'),
 'allLeads',(select count(*) from private.discovery_leads),
 'allCandidates',(select count(*) from private.discovery_contact_candidates),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'allBuyerAndReachabilityUnknown',(select bool_and(buyer_authority='UNKNOWN' and authority_status='UNKNOWN' and reachability='UNKNOWN') from private.discovery_contact_candidates),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE'),
 'memberChicagoLeads',current_setting('discovery.chicago_member_count')::integer,
 'memberChicagoContacts',current_setting('discovery.chicago_member_contacts')::integer,
 'memberFourRegionLeads',current_setting('discovery.four_region_member_leads')::integer,
 'publicChicagoLeads',jsonb_array_length(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items'),
 'publicChicagoContacts',(select coalesce(sum(jsonb_array_length(l->'contacts')),0) from jsonb_array_elements(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items') l)
) as readback;
rollback;
