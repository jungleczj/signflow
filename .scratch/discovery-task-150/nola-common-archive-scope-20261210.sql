-- Sole production project; minimal shared-public research metadata only.
set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'counts',jsonb_build_object('leads',(select count(*) from private.discovery_leads),
  'records',(select count(*) from private.discovery_records),'contacts',(select count(*) from private.discovery_contact_candidates)),
 'source',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,
   'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,
   'configurationHash','sha256:'||encode(extensions.digest(convert_to(s.configuration::text,'UTF8'),'sha256'),'hex'),
   'latest',not exists(select 1 from private.discovery_source_catalog newer
     where newer.source_key=s.source_key and newer.source_version>s.source_version))
   from private.discovery_source_catalog s where s.id=335 and s.source_key='us-la-new-orleans-submitted-building' and s.source_version=1),
 'region',(select jsonb_build_object('id',id,'key',region_key,'stateCode',state_code,'name',name)
   from private.discovery_regions where region_key='US:LA:CITY:NEW_ORLEANS'),
 'existingLeads',(select jsonb_agg(jsonb_build_object('id',l.id,'key',l.lead_key,'parentRecordId',r.id,
   'parentSourceId',r.source_id,'sourceRecordId',r.source_record_id,'rawHash',r.raw_hash,
   'qualificationVersion',l.qualification_version,'signCheckStatus',l.sign_check_status))
   from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
   where l.region_id=(select id from private.discovery_regions where region_key='US:LA:CITY:NEW_ORLEANS'))
) as scope;
