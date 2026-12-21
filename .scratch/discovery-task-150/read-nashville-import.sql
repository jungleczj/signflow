begin read only;
set local statement_timeout='20s';
with leads as (
 select l.* from private.discovery_leads l where l.lead_key in ('US:TN:NASHVILLE:APPLICATION:T2026100432','US:TN:NASHVILLE:APPLICATION:T2026098509','US:TN:NASHVILLE:APPLICATION:T2026097164')
), published as (
 select api.read_public_discovery_snapshot('US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY',30,200) as result
)
select jsonb_build_object('totalLeads',(select count(*) from private.discovery_leads),'targetLeads',(select count(*) from leads),
'businessNames',(select jsonb_agg(business_name order by business_name) from leads),'allCandidateIdentity',(select bool_and(identity_status='CANDIDATE') from leads),
'allSupplierUnknown',(select bool_and(supplier_selection='UNKNOWN') from leads),'signEvidenceBound',(select bool_and(jsonb_array_length(sign_check_evidence->'record_ids')=2) from leads),
'rawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
'publicRows',(select jsonb_array_length(result->'items') from published),'anonymousContacts',(select sum(jsonb_array_length(value->'contacts')) from published,lateral jsonb_array_elements(result->'items')),
'wrongAustinAgency',(select count(*) from published,lateral jsonb_array_elements(result->'items') where value->'facts'->>'sourceAgency'='City of Austin'),
'contactsCreated',(select count(*) from private.discovery_contact_candidates c join leads l on c.lead_id=l.id),
'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE'),
'rawRecords',(select count(*) from private.discovery_records)) as readback;
rollback;
