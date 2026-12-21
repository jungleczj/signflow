begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'nowMaxVersion',(select max(source_version) from private.discovery_source_catalog where source_key='us-ny-nyc-dob-now-job-application-filings'),
 'specialSignVersions',(select count(*) from private.discovery_source_catalog where source_key='us-ny-nyc-sign-application-filings'),
 'legacyVersions',(select count(*) from private.discovery_source_catalog where source_key='us-ny-nyc-bis-job-application-filings'),
 'nycRegionRows',(select count(*) from private.discovery_regions where region_key='US:NY:CITY:NEW_YORK_CITY'),
 'nycExistingLeads',(select count(*) from private.discovery_leads where region_id=(select id from private.discovery_regions where region_key='US:NY:CITY:NEW_YORK_CITY')),
 'currentLeads',(select count(*) from private.discovery_leads),
 'currentCandidates',(select count(*) from private.discovery_contact_candidates),
 'currentRecords',(select count(*) from private.discovery_records),
 'currentSourceVersions',(select count(*) from private.discovery_source_catalog),
 'healthSourceKeyRows',(select count(*) from private.discovery_source_catalog where source_key='contact:nyc-restaurant-inspections'),
 'healthEndpointRows',(select count(*) from private.discovery_source_catalog where api_endpoint='https://data.cityofnewyork.us/resource/43nn-pn8j.json'),
 'intentRecords',(select count(*) from private.discovery_records where actor_key='system:task150:nyc-reviewed:20261206')
) as preflight;
rollback;
