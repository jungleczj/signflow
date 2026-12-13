begin read only;
set local role service_role;
set local statement_timeout='15s';
set local time zone 'UTC';
with records as (
 select r.* from private.discovery_records r join private.discovery_leads l on l.id=32
 where r.source_id=338 and r.actor_key='system:task150:fargo-original-refresh-v1'
   and r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
), source as (
 select id,source_version,status,permission_status,
 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as configuration_hash
 from private.discovery_source_catalog where source_key='us-nd-fargo-commercial-plan-reviews'
)
select statement_timestamp() as checked_at,(select jsonb_agg(s order by source_version) from source s) as versions,
 (select count(*) from records) as records,
 (select count(*) from records r where r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
   and r.raw_payload#>>'{archiveReview,organization}'='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
   and r.raw_payload#>>'{primaryExtraction,recordBinding,parentRecordId}'='117'
   and r.raw_payload#>>'{primaryExtraction,confidenceComputed}'='false') as valid_records,
 (select count(*) from private.discovery_contact_evidence e join records r on r.id=e.record_id
   where e.actor_key='system:task150:fargo-original-refresh-v1') as evidence,
 (select count(*) from private.discovery_contact_searches q join records r on r.id=q.evidence_record_id
   where q.actor_key='system:task150:fargo-original-refresh-v1' and q.outcome='FOUND' and q.result_count=2) as searches,
 (select count(*) from private.discovery_contact_candidates where actor_key='system:task150:fargo-original-refresh-v1') as new_candidates,
 (select count(*) from private.discovery_contact_candidates c join private.discovery_leads l on l.id=c.lead_id
    where l.lead_key='US:ND:FARGO:APPLICATION:2612-0165-NEWC') as lead_channels,
 (select count(*) from private.discovery_leads) as total_leads;
commit;
