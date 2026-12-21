begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
 'counts',jsonb_build_object('leads',(select count(*) from private.discovery_leads),
  'raw',(select count(*) from private.discovery_records),
  'sources',(select count(*) from private.discovery_source_catalog),
  'contacts',(select count(*) from private.discovery_contact_candidates)),
 'oldLeadHash',(select md5(string_agg(to_jsonb(l)::text,',' order by l.id)) from private.discovery_leads l
  where l.actor_key is distinct from 'system:task150:nyc-current:20261221'),
 'rows',coalesce((select jsonb_agg(jsonb_build_object('leadId',l.id,'recordId',r.id,'appliedOn',l.applied_on,
  'sourceId',r.source_id,'rawHash',r.raw_hash,'bodyHashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex'),
  'identityStatus',l.identity_status,'signCheckStatus',l.sign_check_status,'supplierSelection',l.supplier_selection,
  'contactSurfaces',r.raw_payload#>>'{researchState,contactSurfaces}') order by l.id)
  from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
  where l.actor_key='system:task150:nyc-current:20261221' and l.region_id=65 and r.source_id=345),'[]'::jsonb)) as review;
commit;
