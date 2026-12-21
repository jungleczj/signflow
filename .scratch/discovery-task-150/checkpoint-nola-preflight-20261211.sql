set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'source',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'status',s.status,
  'permission',s.permission_status,'permissionUrl',s.permission_url,
  'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),
  'latest',not exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version))
  from private.discovery_source_catalog s where s.id=335 and s.source_key='us-la-new-orleans-submitted-building'),
 'region',(select jsonb_build_object('id',id,'key',region_key) from private.discovery_regions where id=37),
 'previousCheckpoint',(select to_jsonb(cp) from private.discovery_scan_checkpoints cp where source_id=335 and region_id=37 and stream='APPLICATIONS'),
 'existingReceipt',(select to_jsonb(q) from private.discovery_scan_receipts q where idempotency_key='task150:nola-application-baseline:20261211:v1'),
 'candidateBindings',(select jsonb_agg(jsonb_build_object('applicationRecordId',r.source_record_id,'leadId',l.id,'parentRecordId',r.id) order by r.source_record_id)
  from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
  where l.id in (33,34,35) and l.region_id=37 and r.source_id=335)) as scope;
