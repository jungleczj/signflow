-- Bounded before/after metadata, no original contact values in results.
begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'counts',jsonb_build_object('leads',(select count(*) from private.discovery_leads),
  'sources',(select count(*) from private.discovery_source_catalog),
  'raw',(select count(*) from private.discovery_records),
  'candidates',(select count(*) from private.discovery_contact_candidates),
  'searches',(select count(*) from private.discovery_contact_searches)),
 'leadHash',(select md5(string_agg(to_jsonb(l)::text,',' order by l.id)) from private.discovery_leads l),
 'candidateHash',(select md5(string_agg(to_jsonb(c)::text,',' order by c.id)) from private.discovery_contact_candidates c),
 'parentHash',(select md5(string_agg(to_jsonb(r)::text,',' order by r.id)) from private.discovery_records r where r.id in (140,141,178)),
 'existingMatchingOriginals',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'leadId',l.id,
  'rawHash',r.raw_hash,'observedAt',r.observed_at,'actor',r.actor_key) order by l.id,r.id)
  from private.discovery_records r join private.discovery_records p on p.source_record_id=r.source_record_id
  join private.discovery_leads l on l.renovation_record_id=p.id
  where r.source_id=345 and l.id in (39,40,50) and r.raw_hash in
  ('sha256:0db43b02e3c2fecdf3b179bc4a2e44f6fa39e0701eba4b809ebbb961390808bc',
   'sha256:04a85cc6e8cac6536fb112a3dbc04b6c8c5e802993277e6784df680d4eed0c14',
   'sha256:1b0160bc4a95021ea3a323d8356c0dee433fe3625a1ad5c747158a381f162911')),'[]'::jsonb),
 'originals',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'leadId',l.id,'sourceId',r.source_id,
  'hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex'),
  'rawHash',r.raw_hash,'observedAt',r.observed_at,
  'subjects',jsonb_array_length(r.raw_payload#>'{primaryExtraction,subjects}'),
  'roles',(select jsonb_agg(x->>'role') from jsonb_array_elements(r.raw_payload#>'{primaryExtraction,subjects}') x),
  'contacts',jsonb_array_length(r.raw_payload#>'{primaryExtraction,contacts}'),
  'confidenceCalculated',r.raw_payload#>'{primaryExtraction,confidenceCalculated}',
  'detailsStatus',r.raw_payload#>>'{primaryExtraction,detailsStatus}',
  'contactsStatus',r.raw_payload#>>'{primaryExtraction,contactsStatus}',
  'attachmentsStatus',r.raw_payload#>>'{primaryExtraction,attachmentsStatus}') order by l.id,r.id)
  from private.discovery_records r join private.discovery_leads l
   on r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
  where r.actor_key='system:task150:primary-batch:20261214' and r.source_id=345 and l.id in (39,40,50)),'[]'::jsonb),
 'receipts',coalesce((select jsonb_agg(jsonb_build_object('leadId',s.lead_id,'sourceId',s.source_id,
  'searchKey',s.search_key,'outcome',s.outcome,'resultCount',s.result_count,
  'evidenceRecordId',s.evidence_record_id,'notesHash',md5(s.notes),'actor',s.actor_key) order by s.lead_id)
  from private.discovery_contact_searches s where s.search_key in
  ('task150:primary-batch:20261214:lead39:PRIMARY','task150:primary-batch:20261214:lead40:PRIMARY',
   'task150:primary-batch:20261214:lead50:PRIMARY')),'[]'::jsonb)) as result;
commit;
