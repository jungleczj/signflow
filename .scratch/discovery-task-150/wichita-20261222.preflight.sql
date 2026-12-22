begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
  'parent',(select jsonb_build_object('id',id,'key',source_key,'version',source_version,'endpoint',api_endpoint,
    'status',status,'permission',permission_status,'url',source_url,
    'configurationHash','sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex'))
    from private.discovery_source_catalog where id=38),
  'laterParentVersions',(select count(*) from private.discovery_source_catalog
    where source_key='us-ks-wichita-mabcd-permits' and source_version>1),
  'regionMatches',(select count(*) from private.discovery_regions where id=33
    and region_key='US:KS:COUNTY:WICHITA_SEDGWICK_COUNTY_MABCD'),
  'existing',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'source',to_jsonb(s),
      'routes',(select count(*) from private.discovery_region_source_routes r where r.source_id=s.id),
      'mappings',(select count(*) from private.discovery_field_mappings m where m.source_id=s.id))),'[]')
    from private.discovery_source_catalog s
    where s.source_key='contact:ks-wichita-mabcd-original-lookup'
      or s.source_url='https://mabcdportal.sedgwickcounty.org/Views/CDR/CDRLookUpMain.aspx'),
  'totalLeads',(select count(*) from private.discovery_leads)
) as result;
commit;
