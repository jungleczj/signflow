begin read only;
set local role service_role;
set local statement_timeout='15s';
set local time zone 'UTC';
with p as (
 select l.id,l.renovation_record_id,r.observed_at,r.permission_status,r.raw_hash,
   r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex') as valid_bytes
 from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
 where l.region_id=37 and r.source_id=335 and (l.id,r.id) in ((33,126),(34,127),(35,128))
), originals as (
 select * from private.discovery_records where actor_key='system:task150:nola-issued-roles-v1'
), searches as (
 select * from private.discovery_contact_searches where actor_key='system:task150:nola-issued-roles-v1'
)
select (select count(*) from p where valid_bytes and permission_status='PUBLIC_READ' and observed_at<'2026-12-12 09:25:50.305696+00') as parents,
 (select count(*) from originals) as records,(select count(*) from searches) as searches,
 (select count(*) from private.discovery_contact_searches where lead_id in (33,34,35) and source_id=305) as all_issued_checks,
 (select count(distinct p.id) from p join searches q on q.lead_id=p.id join originals o on o.id=q.evidence_record_id
  where o.source_id=305 and q.source_id=305 and q.outcome='NOT_FOUND' and q.result_count=0
    and q.search_key=o.source_record_id||':'||p.id::text and q.checked_at=o.observed_at and o.permission_status='PUBLIC_READ'
    and o.raw_hash='sha256:'||encode(sha256(decode(o.raw_payload->>'body','base64')),'hex')
    and convert_from(decode(o.raw_payload->>'body','base64'),'UTF8')::jsonb='[]'::jsonb
    and o.raw_payload#>>'{archiveReview,scope}'='EXACT_NUMBERS_ISSUED_FEED_ONLY'
    and o.raw_payload#>>'{archiveReview,sourceExhausted}'='false') as confirmed,
 (select count(*) from private.discovery_contact_candidates where lead_id in (33,34,35)) as contacts;
commit;
