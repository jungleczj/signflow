-- Read-only exact NYC331/v3 shared-public scope; no PII/contact field values.
set statement_timeout='20s';
select jsonb_build_object(
 'projectRef','cqgahycxekkmjgowwldo',
 'checkedAt',statement_timestamp(),
 'source',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,
   'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,
   'configurationHash','sha256:'||encode(extensions.digest(convert_to(s.configuration::text,'UTF8'),'sha256'),'hex'),
   'latest',not exists(select 1 from private.discovery_source_catalog newer
     where newer.source_key=s.source_key and newer.source_version>s.source_version))
   from private.discovery_source_catalog s
   where s.id=331 and s.source_key='us-ny-nyc-dob-now-job-application-filings' and s.source_version=3),
 'region',(select jsonb_build_object('id',id,'key',region_key,'stateCode',state_code,'name',name)
   from private.discovery_regions where id=65 and region_key='US:NY:CITY:NEW_YORK_CITY'),
 'discoverRouteExists',exists(select 1 from private.discovery_region_source_routes
   where region_id=65 and source_id=331 and purpose='DISCOVER'),
 'existingLeads',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'parentRecordId',r.id,
   'sourceKey',parent_source.source_key,'sourceRecordId',r.source_record_id,
   'parentSourceId',parent_source.id,'parentSourceVersion',parent_source.source_version)
   order by l.id),'[]'::jsonb)
   from private.discovery_leads l
   join private.discovery_records r on r.id=l.renovation_record_id
   join private.discovery_source_catalog parent_source on parent_source.id=r.source_id
   where parent_source.source_key='us-ny-nyc-dob-now-job-application-filings'),
 'counts',jsonb_build_object('regionLeads',(select count(*) from private.discovery_leads where region_id=65),
   'leads',(select count(*) from private.discovery_leads),'records',(select count(*) from private.discovery_records),
   'contacts',(select count(*) from private.discovery_contact_candidates))
) as scope;
