begin read only;
set local statement_timeout='20s';
select jsonb_build_object(
 'regions',(select jsonb_agg(jsonb_build_object('id',r.id,'key',r.region_key,'parentId',r.parent_id,'type',r.region_type,'stateCode',r.state_code,'name',r.name,'officialUrl',r.official_url,'coverageStatus',r.coverage_status)) from private.discovery_regions r),
 'sources',(select jsonb_agg(jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,'channelKey',s.channel_key,'platform',s.provider_platform,'name',s.name,'url',s.source_url,'endpoint',s.api_endpoint,'accessMethod',s.access_method,'publicationStage',s.publication_stage,'verification',s.verification,'permission',s.permission_status,'permissionUrl',s.permission_url,'status',s.status,'sampleReadable',s.sample_readable,'earlyLeadReady',s.early_lead_ready,'limitations',s.limitations)) from private.discovery_source_catalog s),
 'routes',(select jsonb_agg(jsonb_build_object('regionId',r.region_id,'sourceId',r.source_id,'purpose',r.purpose,'priority',r.priority,'coverageScope',r.coverage_scope)) from private.discovery_region_source_routes r),
 'fieldMappings',(select jsonb_agg(jsonb_build_object('sourceId',m.source_id,'sourceField',m.source_field,'canonicalField',m.canonical_field,'type',m.data_type,'semantics',m.semantics)) from private.discovery_field_mappings m)
) as registry;
commit;
