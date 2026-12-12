set time zone 'UTC';
set statement_timeout='15s';
with s as (select z.id,source_key,source_version,source_kind,status,permission_status,permission_url,
  api_endpoint,source_url,sample_readable,verification,configuration->>'signRule' as rule,configuration->>'signOnlyFields' as sign_fields,
  'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as config_hash,
  (select count(*) from private.discovery_field_mappings where source_id=z.id) as fields,
  (select jsonb_agg(jsonb_build_array(region_id,purpose)) from private.discovery_region_source_routes where source_id=z.id) as routes
 from private.discovery_source_catalog z where source_key='TX-AUSTIN-SIGN-BANNER'),
l as (select a.id,a.lead_key,a.address,a.unit,a.latitude,a.longitude,a.applied_on,a.sign_check_status,a.sign_checked_at,
 a.sign_check_evidence,a.supplier_selection,a.region_id,a.renovation_record_id,r.source_record_id,r.raw_hash,
 a.updated_at,g.region_key
 from private.discovery_leads a join private.discovery_records r on r.id=a.renovation_record_id
 join private.discovery_regions g on g.id=a.region_id join private.discovery_source_catalog k on k.id=r.source_id
 where g.region_key='US:TX:CITY:AUSTIN' and k.source_key='TX-AUSTIN-PLAN-REVIEW')
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
 'leads',(select jsonb_agg(l order by l.id) from l),'versions',(select jsonb_agg(s order by s.source_version) from s),
 'checks',(select count(*) from private.discovery_records where actor_key='system:task150:tx-sign-scope-v1')) as result;
