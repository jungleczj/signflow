begin read only;
set local role service_role;
set local statement_timeout='15s';
select id,source_key,
 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex') as configuration_hash
from private.discovery_source_catalog where source_key in (
 'catalog:arcgis-hub:data.dsm.city','catalog:arcgis-hub:opendata.minneapolismn.gov');
commit;
