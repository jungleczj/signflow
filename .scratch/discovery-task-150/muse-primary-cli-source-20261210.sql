select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','registry',jsonb_build_object('sources',jsonb_build_array(jsonb_build_object(
'id',s.id,'key',s.source_key,'version',s.source_version,'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,'configuration',s.configuration))),
'binding',jsonb_build_object('sourceId',s.id,'sourceVersion',s.source_version,'leadId',l.id,'leadKey',l.lead_key,
'regionKey',g.region_key,'renovationRecordId',l.renovation_record_id,'parentRecord',jsonb_build_object('id',p.id,'recordId',p.source_record_id))) as manifest
from private.discovery_source_catalog s cross join private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join private.discovery_regions g on g.id=l.region_id
where s.id=339 and s.source_key='contact:tdlr-tenant' and s.source_version=2 and l.id=2 and l.lead_key='US:TX:AUSTIN:PR:13803182';
