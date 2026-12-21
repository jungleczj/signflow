begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'newSources',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:nyc-reviewed:20261206'),
 'newRecords',(select count(*) from private.discovery_records where actor_key='system:task150:nyc-reviewed:20261206'),
 'newLeads',(select count(*) from private.discovery_leads where actor_key='system:task150:nyc-reviewed:20261206'),
 'newSearches',(select jsonb_object_agg(outcome,records) from (select outcome,count(*) records from private.discovery_contact_searches where actor_key='system:task150:nyc-reviewed:20261206' group by outcome) x),
 'newContactCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:nyc-reviewed:20261206'),
 'allLeads',(select count(*) from private.discovery_leads),
 'allContactCandidates',(select count(*) from private.discovery_contact_candidates),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE'),
 'publicNycCount',jsonb_array_length(api.read_public_discovery_snapshot('US:NY:CITY:NEW_YORK_CITY',30,200)->'items'),
 'publicNycContacts',(select coalesce(sum(jsonb_array_length(l->'contacts')),0) from jsonb_array_elements(api.read_public_discovery_snapshot('US:NY:CITY:NEW_YORK_CITY',30,200)->'items') l),
 'newLeadFacts',(select jsonb_agg(jsonb_build_object('permitNumber',l.permit_number,'signCheck',l.sign_check_status,'identity',l.identity_status,'originalStatus',r.source_status,'actualCaptureSelection',r.raw_payload?'selection','sourceAgency',private.discovery_lead_display_fields(l.id)->>'sourceAgency')) from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id where l.actor_key='system:task150:nyc-reviewed:20261206')
) as readback;
rollback;
