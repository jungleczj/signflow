begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='20s';
with source as (
 select z.id,z.source_key,z.source_version,z.status,z.source_kind,z.permission_status,z.permission_url,z.api_endpoint,
 'sha256:'||encode(sha256(convert_to(z.configuration::text,'UTF8')),'hex') as config_hash,
 (select jsonb_agg(jsonb_build_array(region_id,purpose)) from private.discovery_region_source_routes rt where rt.source_id=z.id) as routes
 from private.discovery_source_catalog z where source_key='TX-AUSTIN-PLAN-REVIEW'
), raw as (
 select r.* from private.discovery_records r where r.source_id=330
 and r.raw_hash='sha256:5c167d34aeb2b705295927be072b9f3db174c55d93d7f5454c55b0ecd9f7ce31'
)
select jsonb_build_object(
 'projectRef','cqgahycxekkmjgowwldo','source',(select jsonb_agg(s order by id) from source s),
 'observedAt',statement_timestamp(),'region',(select region_key from private.discovery_regions where id=87),
 'parents','[]'::jsonb,
 'sourceParentHashes',(select coalesce(jsonb_agg(distinct encode(sha256(convert_to(p.source_record_id,'UTF8')),'hex')),'[]'::jsonb)
 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join source s on s.id=p.source_id),
 'counts',jsonb_build_object('raw',(select count(*) from private.discovery_records),
 'leads',(select count(*) from private.discovery_leads),'candidates',(select count(*) from private.discovery_contact_candidates),
 'searches',(select count(*) from private.discovery_contact_searches),'evidence',(select count(*) from private.discovery_contact_evidence)),
 'rows',(select coalesce(jsonb_agg(jsonb_build_object(
 'id',id,'recordHash',encode(sha256(convert_to(source_record_id,'UTF8')),'hex'),'rawHash',raw_hash,
 'actor',actor_key,'appliedOn',applied_on,'observedAt',observed_at,'permission',permission_status,
 'permissionUrl',permission_url,'bodyHashValid',raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex'),
 'roles',jsonb_array_length(raw_payload#>'{primaryExtraction,subjects}'),
 'phones',jsonb_array_length(raw_payload#>'{primaryExtraction,contacts}'),
 'extractionHash','sha256:'||encode(sha256(convert_to((raw_payload#>'{primaryExtraction}')::text,'UTF8')),'hex'),
 'confidenceCalculated',raw_payload#>'{primaryExtraction,confidenceCalculated}',
 'site',raw_payload#>>'{primaryExtraction,siteStatus}','details',raw_payload#>>'{primaryExtraction,detailsStatus}',
 'contacts',raw_payload#>>'{primaryExtraction,contactsStatus}','attachments',raw_payload#>>'{primaryExtraction,attachmentsStatus}'
 ) order by id),'[]'::jsonb) from raw)) as result;
commit;
