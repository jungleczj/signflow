-- No raw field, location, business, identity or contact values are returned.
begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='15s';
with sources as (
 select s.id,s.source_key,s.source_version,s.source_kind,s.api_endpoint,s.status,s.permission_status,s.permission_url,
 s.configuration->>'metadataHash' as metadata_hash,s.sample_readable,
 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') as config_hash,
 (select jsonb_agg(jsonb_build_array(z.region_id,z.purpose) order by z.region_id,z.purpose) from private.discovery_region_source_routes z where z.source_id=s.id) as routes
 from private.discovery_source_catalog s where s.source_key in ('us-ca-los-angeles-submitted-building','contact:la-business-registration')
), parents as (
 select l.id as lead,r.id as parent,r.source_id,l.region_id,l.applied_on,r.observed_at,r.permission_status,
   'sha256:'||encode(sha256(convert_to(r.source_record_id,'UTF8')),'hex') as record_key,
   'sha256:'||encode(sha256(convert_to(l.address,'UTF8')),'hex') as location_key,
   'sha256:'||encode(sha256(convert_to(l.unit,'UTF8')),'hex') as unit_key,
   r.raw_payload->>'format' as format,r.raw_payload->>'rowCanonicalHash' as canonical_hash,
   r.raw_hash,r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex') as bytes_valid,
   (select count(*) from private.discovery_contact_searches q where q.lead_id=l.id) as attempts,
   exists(select 1 from private.discovery_contact_searches q
     where q.lead_id=l.id and q.evidence_record_id=r.id and q.source_id=r.source_id
     and q.actor_key='system:task150:la-application-columns-v1' and q.outcome='NOT_FOUND'
     and q.checked_at=r.observed_at and q.result_count=0
     and q.search_key='la:application-columns:v1:'||l.id::text||':'||r.id::text||':'||substr(r.raw_hash,8)
     and q.notes like 'LA submitted API fields only.%') as reviewed
 from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
 join private.discovery_regions g on g.id=l.region_id
 where g.region_key='US:CA:CITY:LOS_ANGELES' and r.source_id in (select id from sources)
)
select statement_timestamp() as observed_at,(select jsonb_agg(s order by id) from sources s) as sources,
 (select jsonb_agg(p order by lead) from parents p) as parents,
 (select count(*) from private.discovery_contact_searches where actor_key='system:task150:la-application-columns-v1') as attempts,
 (select count(*) from private.discovery_contact_candidates c join parents p on p.lead=c.lead_id) as candidate_count;
commit;
