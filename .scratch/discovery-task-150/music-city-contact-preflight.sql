begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'leadScope',(select count(*) from private.discovery_leads where lead_key='US:TN:NASHVILLE:APPLICATION:T2026098509' and lower(business_name)='music city thrift' and address ~* '3780.*NOLENSVILLE'),
 'firstPartyMaxVersion',(select max(source_version) from private.discovery_source_catalog where source_key='contact:music-city-thrift-official'),
 'newDirectoryVersions',(select count(*) from private.discovery_source_catalog where source_key='contact:thriftstores-directory'),
 'existingIntentRecords',(select count(*) from private.discovery_records where actor_key='system:task150:music-city-contact:20261206'),
 'existingIntentCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:music-city-contact:20261206'),
 'currentLeads',(select count(*) from private.discovery_leads),
 'currentCandidates',(select count(*) from private.discovery_contact_candidates),
 'currentRecords',(select count(*) from private.discovery_records),
 'currentEvidence',(select count(*) from private.discovery_contact_evidence),
 'currentSearches',(select count(*) from private.discovery_contact_searches),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE')
) as preflight;
rollback;
