set time zone 'UTC';
with targets(source_id,region_id) as (values (330,87))
select jsonb_agg(jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
'source',jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'status',s.status,
'permission',s.permission_status,'permissionUrl',s.permission_url,'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),
'latest',not exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version)),
'region',jsonb_build_object('id',g.id,'key',g.region_key,'name',g.name,'stateCode',g.state_code),
'previousCheckpoint',(select to_jsonb(c) from private.discovery_scan_checkpoints c where c.source_id=s.id and c.region_id=g.id and c.stream='APPLICATIONS'),
'existingReceipt',null,
'existingLeads',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'key',l.lead_key,'sourceKey',ps.source_key,
'sourceRecordId',p.source_record_id,'parentRecordId',p.id,'rawHash',p.raw_hash,'rawPayload',p.raw_payload,
'appliedOn',l.applied_on,'plannedUse',l.planned_use,'qualificationVersion',l.qualification_version))
from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id
join private.discovery_source_catalog ps on ps.id=p.source_id where l.region_id=g.id and ps.source_key=s.source_key),'[]'::jsonb)) order by s.id) as scopes
from targets t join private.discovery_source_catalog s on s.id=t.source_id join private.discovery_regions g on g.id=t.region_id;
