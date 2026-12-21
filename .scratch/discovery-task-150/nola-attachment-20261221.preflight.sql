begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='20s';
with target as materialized (
  select l.id, l.lead_key, l.region_id, l.address, l.unit, l.applied_on,
    r.id as parent_id, r.source_id as parent_source_id, r.source_record_id, r.raw_hash, r.observed_at,
    r.permission_status, r.permission_url,
    r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex') as original_bytes_match,
    r.raw_payload->'row'->>'permitnumber' as permitnumber,
    s.source_key,s.source_version,
    'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') as configuration_hash
  from private.discovery_leads l
  join private.discovery_records r on r.id=l.renovation_record_id
  join private.discovery_source_catalog s on s.id=r.source_id
  where l.region_id=37 and s.source_key='us-la-new-orleans-submitted-building' and r.source_record_id='1125686'
)
select jsonb_build_object(
 'projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
 'parents',coalesce((select jsonb_agg(to_jsonb(target)) from target),'[]'),
 'currentSource',(select jsonb_build_object('id',s.id,'version',s.source_version,'kind',s.source_kind,
  'key',s.source_key,'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,
  'hash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),
  'discoveryRoute',exists(select 1 from private.discovery_region_source_routes t where t.source_id=s.id and t.region_id=37 and t.purpose='DISCOVER'))
  from private.discovery_source_catalog s where s.source_key='us-la-new-orleans-submitted-building'
  order by s.source_version desc limit 1),
 'portalSources',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'key',s.source_key,'url',s.source_url,
   'version',s.source_version,'permission',s.permission_status,'status',s.status) order by s.id)
   from private.discovery_source_catalog s where s.source_url like 'https://onestopapp.nola.gov/%'
   or s.api_endpoint like 'https://onestopapp.nola.gov/%'
   or s.source_key='contact:nola-onestop-original-attachments'),'[]'),
 'existingOriginals',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,'hash',r.raw_hash,'format',r.raw_payload->>'format') order by r.id)
   from private.discovery_records r where r.raw_hash='sha256:5021d83f8df0d85b23bb484bdcf8626fb59cc46e80e13f2df51469feb8d5bef4'),'[]'),
 'existingContacts',(select count(*) from private.discovery_contact_candidates c join target on target.id=c.lead_id),
 'regionControls',(select jsonb_build_object('key',region_key,'coverage',coverage_status) from private.discovery_regions where id=37)
) as scope;
commit;
