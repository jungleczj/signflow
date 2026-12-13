set time zone 'UTC';
set statement_timeout='20s';
with sources as (
 select s.id,s.source_key,s.source_version,s.api_endpoint,s.source_kind,s.permission_status,s.permission_url,
  s.configuration->>'metadataHash' as metadata_hash,s.status,s.sample_readable,
 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') as config_hash,
 (select jsonb_agg(jsonb_build_array(r.region_id,r.purpose)) from private.discovery_region_source_routes r where r.source_id=s.id) routes
 from private.discovery_source_catalog s where s.source_key in ('us-la-new-orleans-permits','us-la-new-orleans-submitted-building')
), leads as (
 select l.id,l.address,l.unit,l.applied_on,l.lead_key,l.region_id,g.region_key,r.source_record_id,r.source_id,
  r.id as parent_id,r.raw_payload,r.raw_hash
 from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
 join private.discovery_regions g on g.id=l.region_id join sources s on s.id=r.source_id
 where g.region_key='US:LA:CITY:NEW_ORLEANS' and s.source_key='us-la-new-orleans-submitted-building'
)
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
 'source',(select jsonb_agg(s order by s.id) from sources s),'leads',(select jsonb_agg(l order by l.id) from leads l),
 'records',(select count(*) from private.discovery_records where actor_key='system:task150:nola-issued-roles-v1'),
 'searches',(select count(*) from private.discovery_contact_searches where actor_key='system:task150:nola-issued-roles-v1')) as result;
