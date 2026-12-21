set time zone 'UTC';
set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),'sourceId',331,
 'routes',(select coalesce(jsonb_agg(jsonb_build_object('regionId',r.region_id,'purpose',r.purpose,'priority',r.priority,'coverageScope',r.coverage_scope) order by r.region_id,r.purpose),'[]'::jsonb) from private.discovery_region_source_routes r where r.source_id=331),
 'fieldMappings',(select coalesce(jsonb_agg(jsonb_build_object('sourceField',m.source_field,'canonicalField',m.canonical_field,'dataType',m.data_type,'semantics',m.semantics) order by m.source_field collate "C"),'[]'::jsonb) from private.discovery_field_mappings m where m.source_id=331),
 'serviceSourceSelect',has_table_privilege('service_role','private.discovery_source_catalog','SELECT'),
 'serviceSourceUpdate',has_table_privilege('service_role','private.discovery_source_catalog','UPDATE'),
 'serviceRouteInsert',has_table_privilege('service_role','private.discovery_region_source_routes','INSERT'),
 'serviceMappingInsert',has_table_privilege('service_role','private.discovery_field_mappings','INSERT')) as scope;
