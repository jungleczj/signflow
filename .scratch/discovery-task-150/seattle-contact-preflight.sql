begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'leads',(select count(*) from private.discovery_leads),
 'candidates',(select count(*) from private.discovery_contact_candidates),
 'records',(select count(*) from private.discovery_records),
 'newSeattleLeads',(select count(*) from private.discovery_leads where actor_key='system:task150:seattle-nj-reviewed:20261207'),
 'dahliaLead',(select count(*) from private.discovery_leads where lead_key='US:WA:SEATTLE:BUILDING:7170560-CN' and business_name='Dahlia Press' and address='83 COLUMBIA ST'),
 'dahliaCandidates',(select count(*) from private.discovery_contact_candidates c join private.discovery_leads l on l.id=c.lead_id where l.lead_key='US:WA:SEATTLE:BUILDING:7170560-CN'),
 'newContactSources',(select count(*) from private.discovery_source_catalog where source_key in ('contact:dahliapress-official','contact:ohso-maker-interviews','contact:overture-places')),
 'publicSeattle',jsonb_array_length(api.read_public_discovery_snapshot('US:WA:CITY:SEATTLE',30,200)->'items'),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records)
) as preflight;
rollback;
