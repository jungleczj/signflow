set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'checkpointTableExists',to_regclass('private.discovery_scan_checkpoints') is not null,
 'rawMutationGuardExists',to_regprocedure('private.reject_raw_snapshot_mutation()') is not null,
 'versions',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
 'nolaSource',(select jsonb_build_object('id',id,'key',source_key,'version',source_version,'status',status,
  'permission',permission_status,'configurationHash','sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex'))
  from private.discovery_source_catalog where id=335 and source_key='us-la-new-orleans-submitted-building'),
 'nolaBindings',(select jsonb_agg(jsonb_build_object('applicationRecordId',r.source_record_id,'leadId',l.id,
  'parentRecordId',r.id,'parentSourceId',r.source_id,'rawFormat',r.raw_payload->>'format',
  'rawBodyHashValid','sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')=r.raw_hash,
  'bodyJsonType',jsonb_typeof(convert_from(decode(r.raw_payload->>'body','base64'),'UTF8')::jsonb)))
  from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
  where l.id in (33,34,35) and l.region_id=37 and r.source_id=335)) as proof;
