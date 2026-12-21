-- Shared public-source archive only; no member/tenant/auth access.
begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'leads',(select count(*) from private.discovery_leads),
 'candidates',(select count(*) from private.discovery_contact_candidates),
 'records',(select count(*) from private.discovery_records),
 'seattleRegions',(select count(*) from private.discovery_regions where region_key='US:WA:CITY:SEATTLE'),
 'stateNjRegions',(select count(*) from private.discovery_regions where region_key='US:NJ'),
 'newSeattleLeads',(select count(*) from private.discovery_leads where lead_key in ('US:WA:SEATTLE:BUILDING:7163828-CN','US:WA:SEATTLE:BUILDING:7167951-CN','US:WA:SEATTLE:BUILDING:7170560-CN')),
 'versions',(select jsonb_agg(jsonb_build_object('key',source_key,'version',source_version,'status',status,'permission',permission_status)) from private.discovery_source_catalog where source_key in ('WA-SEATTLE-BUILDING-PERMITS','WA-SEATTLE-TRADE-PERMITS','us-nj-state-construction-permits-issued','UT-SLC-ACTIVE-BUILDING-LAYER','contact:dahliapress-official','contact:ohso-maker-interviews','contact:townhub-public-directory','contact:osm')),
 'publicSeattle',jsonb_array_length(api.read_public_discovery_snapshot('US:WA:CITY:SEATTLE',30,200)->'items')
) as preflight;
rollback;
