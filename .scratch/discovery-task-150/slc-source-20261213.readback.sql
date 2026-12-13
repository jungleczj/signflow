begin read only;
set local role service_role;
set local statement_timeout='15s';
set local time zone 'UTC';
with src as (
 select * from private.discovery_source_catalog where source_key='UT-SLC-ACTIVE-BUILDING-LAYER'
)
select statement_timestamp() as inspected,
 (select jsonb_agg(jsonb_build_object('id',id,'version',source_version,'status',status,'permission',permission_status,
   'configHash','sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex'),
   'readStatus',configuration->>'readStatus','latest',configuration->>'latestPublishedAppliedDate') order by source_version) from src) as versions,
 (select count(*) from private.discovery_records r join src s on r.source_id=s.id where s.source_version=3) as records,
 (select count(*) from private.discovery_records r join src s on r.source_id=s.id where s.source_version=3
   and r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
   and r.raw_payload->>'captureOnly'='true' and r.raw_payload#>>'{archiveReview,organization}'='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
   and r.actor_key='system:task150:slc-source-review-v3') as valid_records,
 (select count(*) from private.discovery_field_mappings m join src s on m.source_id=s.id where s.source_version=3) as mappings,
 (select count(*) from private.discovery_region_source_routes r join src s on r.source_id=s.id
  where s.source_version=3 and r.region_id=89 and r.purpose='DISCOVER') as routes,
 (select count(*) from private.discovery_leads where actor_key='system:task150:slc-source-review-v3') as lead_writes,
 (select count(*) from private.discovery_contact_candidates where actor_key='system:task150:slc-source-review-v3') as contact_writes,
 (select count(*) from private.discovery_leads) as total_leads;
commit;
