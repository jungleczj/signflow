begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'newSources',(select count(*) from private.discovery_source_catalog where source_key in ('contact:austin-food-inspections','contact:austin-water-permittees','contact:austin-food-organics','contact:austin-abc-details')),
 'newSearches',(select jsonb_object_agg(outcome,n) from (select q.outcome,count(*) n from private.discovery_contact_searches q join private.discovery_source_catalog s on s.id=q.source_id where s.source_key in ('contact:austin-food-inspections','contact:austin-water-permittees','contact:austin-food-organics','contact:austin-abc-details') group by q.outcome) x),
 'cannonIdentity',(select identity_status from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13812621'),
 'cannonContacts',(select count(*) from private.discovery_contact_candidates c join private.discovery_leads l on l.id=c.lead_id where l.lead_key='US:TX:AUSTIN:PR:13812621'),
 'candidates',(select count(*) from private.discovery_contact_candidates),
 'rawRecords',(select count(*) from private.discovery_records),
 'rawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'contactEvidence',(select count(*) from private.discovery_contact_evidence),
 'pausedABCAccess',exists(select 1 from private.discovery_source_catalog where source_key='contact:austin-abc-details' and permission_status='NOT_ALLOWED' and status='PAUSED' and not sample_readable),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads)
) as official_lookup_readback;
commit;
