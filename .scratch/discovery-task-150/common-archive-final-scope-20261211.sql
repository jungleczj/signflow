-- Read-only final counters and five exact research bindings. No personal data.
set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'counts',jsonb_build_object('regions',(select count(*) from private.discovery_regions),
  'sourceVersions',(select count(*) from private.discovery_source_catalog),
  'routes',(select count(*) from private.discovery_region_source_routes),
  'leads',(select count(*) from private.discovery_leads),
  'records',(select count(*) from private.discovery_records),
  'contactCandidates',(select count(*) from private.discovery_contact_candidates)),
 'items',(select jsonb_agg(jsonb_build_object('leadId',l.id,'recordId',r.id,'sourceId',r.source_id,
   'sourceRecordId',r.source_record_id,'rawHash',r.raw_hash,'appliedOn',l.applied_on,
   'industryLabel',l.industry_label,'identityStatus',l.identity_status,'signCheckStatus',l.sign_check_status,
   'supplierSelection',l.supplier_selection,'contactCandidates',(select count(*) from private.discovery_contact_candidates c where c.lead_id=l.id),
   'bodyHashValid','sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')=r.raw_hash,
   'fieldRecordBound',l.field_record_id=r.id,'addressRecordBound',l.address_record_id=r.id) order by l.id)
  from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
  where (l.id in (33,34,35) and r.source_id=335 and l.region_id=37)
   or (l.id in (39,40) and r.source_id=331 and l.region_id=65)),
 'philadelphiaSource',(select jsonb_build_object('id',s.id,'status',s.status,'permission',s.permission_status,
   'autoRefresh',s.configuration->'autoRefresh','earlyLeadReady',s.early_lead_ready,
   'contactRoutes',(select count(*) from private.discovery_region_source_routes r where r.source_id=s.id and r.region_id=77 and r.purpose='CONTACT'),
   'fieldMappings',(select count(*) from private.discovery_field_mappings m where m.source_id=s.id),
   'rawRecords',(select count(*) from private.discovery_records r where r.source_id=s.id))
  from private.discovery_source_catalog s where s.id=341 and s.source_key='us-pa-philadelphia-issued-permits-carto')
) as proof;
