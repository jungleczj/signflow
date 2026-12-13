begin read only;
set local role service_role;
set local statement_timeout='15s';
set local time zone 'UTC';
with src as (
 select id,source_key,source_version,source_kind,status,permission_status,permission_url,api_endpoint,configuration,
 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as configuration_hash
 from private.discovery_source_catalog where source_key='us-nd-fargo-commercial-plan-reviews'
), lead as (
 select id,lead_key,region_id,address,unit,applied_on,renovation_record_id from private.discovery_leads
 where lead_key='US:ND:FARGO:APPLICATION:2612-0165-NEWC' and region_id=69
), parent as (
 select r.* from private.discovery_records r join lead l on l.renovation_record_id=r.id
), docs as (
 select r.* from private.discovery_records r join src s on r.source_id=s.id
 where r.source_url='https://permits.fargond.gov/PrmtView.aspx?ref=5Q5S3N' and s.source_version=4
)
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
 'organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
 'sources',(select jsonb_agg(s order by source_version) from src s),
 'lead',(select to_jsonb(l) from lead l),'parent',(select to_jsonb(p) from parent p),
 'documents',coalesce((select jsonb_agg(d order by id) from docs d),'[]'::jsonb),
 'existingChannels',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'channel',c.channel,
   'valueHash','sha256:'||encode(sha256(convert_to(c.contact_value,'UTF8')),'hex'))),'[]'::jsonb)
   from private.discovery_contact_candidates c join lead l on l.id=c.lead_id)
 ) as fargo;
commit;
