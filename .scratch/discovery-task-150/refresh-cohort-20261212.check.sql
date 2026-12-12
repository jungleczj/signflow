set time zone 'UTC';
set statement_timeout='20s';
with s as (select id,source_key,source_version,status,source_kind,permission_status,permission_url,api_endpoint,
 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as config_hash,
 (select count(*) from private.discovery_records r where r.source_id=z.id) as raw_count,
 (select count(*) from private.discovery_field_mappings m where m.source_id=z.id) as mapping_count,
 (select jsonb_agg(jsonb_build_array(region_id,purpose)) from private.discovery_region_source_routes rt where rt.source_id=z.id) as routes
 from private.discovery_source_catalog z where source_key in ('TX-AUSTIN-PLAN-REVIEW','TX-AUSTIN-ISSUED-CONSTRUCTION')),
l as (select l.id,l.lead_key,l.applied_on,l.address,l.unit,l.latitude,l.longitude,l.address_record_id,l.field_record_id,
 p.id as parent_id,p.source_record_id,p.raw_hash,
 (select jsonb_agg(jsonb_build_object('id',c.id,'role',c.role_label,'channel',c.channel,'method',c.verification_method,
 'suppression',c.suppression_status,'permission',c.permission_status,'digitsHash',case when c.channel='PHONE' then
 encode(sha256(convert_to(right(regexp_replace(c.contact_value,'[^0-9]','','g'),10),'UTF8')),'hex') end))
 from private.discovery_contact_candidates c where c.lead_id=l.id) as candidates
 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join s on s.id=p.source_id
 where l.region_id=87 and s.source_key='TX-AUSTIN-PLAN-REVIEW')
select jsonb_build_object('source',(select jsonb_agg(s order by id) from s),'parents',(select jsonb_agg(l order by id) from l),
 'observedAt',statement_timestamp(),'region',(select region_key from private.discovery_regions where id=87),
 'records',(select count(*) from private.discovery_records where actor_key='system:task150:austin-pr-contact-v2'),
 'candidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:austin-pr-contact-v2'),
 'evidence',(select count(*) from private.discovery_contact_evidence where actor_key='system:task150:austin-pr-contact-v2'),
 'searches',(select count(*) from private.discovery_contact_searches where actor_key='system:task150:austin-pr-contact-v2')) as result;
