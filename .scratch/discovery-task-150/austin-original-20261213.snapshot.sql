begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='20s';
with sources as (
 select s.id,s.source_key,s.source_version,s.status,s.source_kind,s.permission_status,s.permission_url,s.api_endpoint,
  'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') as config_hash,
  (select jsonb_agg(jsonb_build_array(r.region_id,r.purpose)) from private.discovery_region_source_routes r where r.source_id=s.id) as routes
 from private.discovery_source_catalog s where s.source_key='TX-AUSTIN-PLAN-REVIEW'
), parents as (
 select l.id,l.lead_key,l.address,l.unit,l.applied_on,l.latitude,l.longitude,l.address_record_id,l.field_record_id,
 p.id as parent_id,p.source_record_id,p.raw_hash,p.observed_at as parent_observed,
 (select jsonb_agg(jsonb_build_object('digitsHash',
    encode(sha256(convert_to(right(regexp_replace(c.contact_value,'[^0-9]','','g'),10),'UTF8')),'hex')))
    from private.discovery_contact_candidates c where c.lead_id=l.id and c.channel='PHONE') as candidates,
 (select jsonb_build_object('observedAt',r.observed_at,'parentId',p.id,
     'sourceVersion',(r.raw_payload->>'sourceVersion')::integer,'primaryRule',r.raw_payload#>>'{primaryExtraction,ruleVersion}')
  from private.discovery_records r join sources s on s.id=r.source_id
  where r.source_record_id=p.source_record_id and r.actor_key='system:task150:austin-pr-contact-v2'
   and r.permission_status='PUBLIC_READ' and r.permission_url=s.permission_url
   and r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
   and r.raw_payload#>>'{primaryExtraction,siteStatus}'='EXACT_ARCHIVED_APPLICATION_ADDRESS_AND_POINT'
   and r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
   and r.observed_at>=p.observed_at and r.applied_on=l.applied_on
   and exists(select 1 from private.discovery_contact_searches q where q.lead_id=l.id and q.evidence_record_id=r.id
       and q.actor_key=r.actor_key and q.source_id=r.source_id and q.outcome in ('FOUND','NOT_FOUND'))
  order by r.observed_at desc,r.id desc limit 1) as last_primary
 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join sources s on s.id=p.source_id
 where l.region_id=87 and l.address_record_id is not null and l.field_record_id=p.id
   and l.latitude is not null and l.longitude is not null and p.permission_status='PUBLIC_READ'
 order by l.id limit 51
)
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','region','US:TX:CITY:AUSTIN',
 'observedAt',statement_timestamp(),'source',(select jsonb_agg(s order by id) from sources s),
 'parents',coalesce((select jsonb_agg(p order by id) from parents p),'[]'::jsonb)) as result;
commit;
