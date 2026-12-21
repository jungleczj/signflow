begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'newSourceVersions',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:chicago-reviewed:20261207'),
 'newRoutes',(select count(*) from private.discovery_region_source_routes where actor_key='system:task150:chicago-reviewed:20261207'),
 'newMappings',(select count(*) from private.discovery_field_mappings where actor_key='system:task150:chicago-reviewed:20261207'),
 'newRawRecords',(select count(*) from private.discovery_records where actor_key='system:task150:chicago-reviewed:20261207'),
 'newRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records where actor_key='system:task150:chicago-reviewed:20261207'),
 'newLeads',(select count(*) from private.discovery_leads where actor_key='system:task150:chicago-reviewed:20261207'),
 'newContacts',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:chicago-reviewed:20261207'),
 'newActiveSources',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:chicago-reviewed:20261207' and status='ACTIVE'),
 'allLeads',(select count(*) from private.discovery_leads),
 'allCandidates',(select count(*) from private.discovery_contact_candidates),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'allSourceVersions',(select count(*) from private.discovery_source_catalog),
 'newCatalogStates',(select jsonb_agg(jsonb_build_object('key',source_key,'version',source_version,'status',status,'permission',permission_status)) from private.discovery_source_catalog where actor_key='system:task150:chicago-reviewed:20261207'),
 'chicagoPublicCount',jsonb_array_length(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items')
) as readback;
rollback;
