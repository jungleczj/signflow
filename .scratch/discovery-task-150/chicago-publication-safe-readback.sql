-- Shared public-source research aggregates only. No auth claims, membership,
-- organization selection, contact values, tenant tables or tenant RPCs.
begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'newLeads',(select count(*) from private.discovery_leads where actor_key='system:task150:chicago-published:20261207'),
 'newCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:chicago-published:20261207'),
 'newEvidenceLinks',(select count(*) from private.discovery_contact_evidence where actor_key='system:task150:chicago-published:20261207'),
 'newSearches',(select jsonb_object_agg(outcome,records) from (select outcome,count(*) records from private.discovery_contact_searches where actor_key='system:task150:chicago-published:20261207' group by outcome) x),
 'notRunHasNoExecutionFacts',(select bool_and(checked_at is null and result_count is null and evidence_record_id is null) from private.discovery_contact_searches where actor_key='system:task150:chicago-published:20261207' and outcome='NOT_RUN'),
 'newCandidateIdentity',(select jsonb_agg(jsonb_build_object('identity',identity_status,'confidence',confidence_level,'buyer',buyer_authority,'reachability',reachability)) from private.discovery_contact_candidates where actor_key='system:task150:chicago-published:20261207'),
 'allLeads',(select count(*) from private.discovery_leads),
 'allCandidates',(select count(*) from private.discovery_contact_candidates),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'allBuyerAndReachabilityUnknown',(select bool_and(buyer_authority='UNKNOWN' and authority_status='UNKNOWN' and reachability='UNKNOWN') from private.discovery_contact_candidates),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE'),
 'publicChicagoLeads',jsonb_array_length(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items'),
 'publicChicagoContacts',(select coalesce(sum(jsonb_array_length(l->'contacts')),0) from jsonb_array_elements(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items') l)
) as readback;
rollback;
