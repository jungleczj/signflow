begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'allLeads',(select count(*) from private.discovery_leads),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allCandidates',(select count(*) from private.discovery_contact_candidates),
 'sourceVersions',(select jsonb_agg(jsonb_build_object('key',source_key,'version',source_version,'permission',permission_status,'status',status)) from private.discovery_source_catalog where source_key in ('us-il-chicago-issued-permits','contact:chicago-business-licenses','contact:chicago-bacp-notices','contact:fifty50group-official','contact:kindling-official')),
 'chicagoRegions',(select count(*) from private.discovery_regions where region_key='US:IL:CITY:CHICAGO'),
 'existingLead',(select count(*) from private.discovery_leads where lead_key='US:IL:CHICAGO:BUILDING:101089416'),
 'intentRecords',(select count(*) from private.discovery_records where actor_key='system:task150:chicago-reviewed:20261207'),
 'chicagoPublicCount',jsonb_array_length(api.read_public_discovery_snapshot('US:IL:CITY:CHICAGO',30,200)->'items')
) as preflight;
rollback;
