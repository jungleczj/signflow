begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
with sources as (
 select * from private.discovery_source_catalog where source_key in (
 'catalog:arcgis-hub:data.dsm.city','catalog:arcgis-hub:opendata.minneapolismn.gov')
), parents as (
 select id,source_key,source_version,status,permission_status,
 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as config_hash
 from private.discovery_source_catalog where id in (36,54)
)
select statement_timestamp() as checked_at,(select jsonb_agg(p order by id) from parents p) as parents,
 coalesce((select jsonb_agg(s order by id) from sources s),'[]'::jsonb) as sources,
 coalesce((select jsonb_agg(r order by r.id) from private.discovery_records r join sources s on s.id=r.source_id),'[]'::jsonb) as records,
 coalesce((select jsonb_agg(r order by r.id) from private.discovery_region_source_routes r join sources s on s.id=r.source_id),'[]'::jsonb) as routes,
 (select count(*) from private.discovery_leads) as total_leads,
 (select count(*) from private.discovery_contact_candidates where actor_key='system:task150:hub-catalog-v1') as contact_writes;
commit;
