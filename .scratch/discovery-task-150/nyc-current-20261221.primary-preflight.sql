begin read only;
set local role service_role;
set time zone 'UTC';
set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'source',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'endpoint',s.api_endpoint,'status',s.status,'permissionStatus',s.permission_status,'permissionUrl',s.permission_url,'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),'primaryRecipe',s.configuration->'primaryContactRecipe','latest',not exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version)) from private.discovery_source_catalog s where s.id=345),
 'leads',(select jsonb_agg(jsonb_build_object('id',l.id,'key',l.lead_key,'parentRecordId',p.id,'parentRecordHash',p.raw_hash,'parentSourceRecordId',p.source_record_id,'address',l.address,'unit',l.unit,'regionId',l.region_id,'regionKey',g.region_key) order by l.id) from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join private.discovery_regions g on g.id=l.region_id where l.id in(83) and l.region_id=65 and p.source_id=345),
 'discoveryCopy',jsonb_build_object('regionId',65,'routes',(select jsonb_agg(jsonb_build_object('regionId',r.region_id,'purpose',r.purpose,'priority',r.priority,'coverageScope',r.coverage_scope) order by r.region_id,r.purpose) from private.discovery_region_source_routes r where source_id=345 and purpose='DISCOVER'),'fieldMappings',(select jsonb_agg(jsonb_build_object('sourceField',source_field,'canonicalField',canonical_field,'dataType',data_type,'semantics',semantics) order by source_field collate "C") from private.discovery_field_mappings where source_id=345)),
 'existingReceipts',(select count(*) from private.discovery_contact_searches where search_key in('task150:nyc-current-original:20261221:lead83:PRIMARY'))) as scope;

commit;
