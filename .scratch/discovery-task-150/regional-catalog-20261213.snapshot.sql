begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
with related as (
 select id,source_key,source_version,api_endpoint,status,permission_status,
   'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as configuration_hash
 from private.discovery_source_catalog where id in (12,15,26,46,57,71,85,106,319,340)
    or source_key like 'catalog:socrata:%' or source_key='us-md-statewide-building-permits-hb1193'
    or api_endpoint='https://opendata.maryland.gov/resource/bjy7-trsw.json'
), source_rows as (
 select * from private.discovery_source_catalog where actor_key='system:task150:regional-catalog-v1'
)
select statement_timestamp() as observed_at,
 (select jsonb_agg(r order by id) from related r) as sources,
 (select count(*) from source_rows) as imported_sources,
 (select count(*) from source_rows where status='ACTIVE') as active,
 (select count(*) from source_rows where status='DISCOVERED') as discovered,
 (select count(*) from source_rows where permission_status='REVIEW_REQUIRED') as pending_permission,
 (select count(*) from private.discovery_records r join source_rows s on s.id=r.source_id) as records,
 (select count(*) from private.discovery_records r join source_rows s on s.id=r.source_id
  where r.actor_key=s.actor_key and r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
    and r.raw_payload->>'captureOnly'='true'
    and r.raw_payload#>>'{archiveReview,organization}'='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE') as valid_records,
 (select count(*) from private.discovery_region_source_routes r join source_rows s on s.id=r.source_id) as routes,
 (select count(*) from private.discovery_field_mappings m join source_rows s on s.id=m.source_id) as mappings,
 (select count(*) from private.discovery_contact_candidates where actor_key='system:task150:regional-catalog-v1') as contacts,
 (select count(*) from private.discovery_leads) as total_leads,
 (select count(*) from private.discovery_region_source_routes r join source_rows s on s.id=r.source_id
 where s.source_key='us-md-statewide-building-permits-hb1193' and r.region_id=41) as incorrect_baltimore_routes;
commit;
