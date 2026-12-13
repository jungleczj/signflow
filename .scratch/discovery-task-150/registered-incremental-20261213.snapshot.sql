begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('capturedAt',statement_timestamp(),'projectRef','cqgahycxekkmjgowwldo',
 'regions',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'key',r.region_key,'parentId',r.parent_id,'type',r.region_type,'name',r.name,'stateCode',r.state_code,'coverageStatus',r.coverage_status,'checkedAt',r.checked_at) order by r.id) from private.discovery_regions r),'[]'::jsonb),
 'sources',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,'channelKey',s.channel_key,'platform',s.provider_platform,'name',s.name,'url',s.source_url,'endpoint',s.api_endpoint,'accessMethod',s.access_method,'publicationStage',s.publication_stage,'verification',s.verification,'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,'sampleReadable',s.sample_readable,'earlyLeadReady',s.early_lead_ready,'configuration',s.configuration,'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),'checkedAt',s.checked_at) order by s.id) from private.discovery_source_catalog s),'[]'::jsonb),
 'routes',coalesce((select jsonb_agg(jsonb_build_object('sourceId',r.source_id,'regionId',r.region_id,'purpose',r.purpose,'priority',r.priority,'coverageScope',r.coverage_scope) order by r.id) from private.discovery_region_source_routes r),'[]'::jsonb),
 'fieldMappings',coalesce((select jsonb_agg(jsonb_build_object('sourceId',f.source_id,'sourceField',f.source_field,'canonicalField',f.canonical_field,'dataType',f.data_type,'semantics',f.semantics) order by f.id) from private.discovery_field_mappings f),'[]'::jsonb)) as registry,
 jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','capturedAt',statement_timestamp(),
 'checkpoints',coalesce((select jsonb_agg(to_jsonb(cp)||jsonb_build_object('durable_committed',exists(
   select 1 from private.discovery_scan_receipts q where q.scope_key=cp.scope_key
     and q.idempotency_key=cp.idempotency_key and q.command_hash=cp.command_hash and q.revision=cp.revision)))
   from private.discovery_scan_checkpoints cp where cp.stream='APPLICATIONS'),'[]'::jsonb)) as snapshot;
commit;
