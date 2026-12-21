begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','observedAt',statement_timestamp(),
 'counts',jsonb_build_object('leads',(select count(*) from private.discovery_leads),
  'sources',(select count(*) from private.discovery_source_catalog),'raw',(select count(*) from private.discovery_records),
  'candidates',(select count(*) from private.discovery_contact_candidates),'searches',(select count(*) from private.discovery_contact_searches)),
 'leadHash',(select md5(string_agg(to_jsonb(l)::text,',' order by l.id)) from private.discovery_leads l),
 'candidateHash',(select md5(string_agg(to_jsonb(c)::text,',' order by c.id)) from private.discovery_contact_candidates c),
 'parentHash',(select md5(string_agg(to_jsonb(p)::text,',' order by p.id)) from private.discovery_records p where p.id in (48,49,57,68,69,70)),
 'oldOriginalHash',(select md5(string_agg(to_jsonb(r)::text,',' order by r.id)) from private.discovery_records r where r.id in (160,165,167,169)),
 'originals',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,'leadId',l.id,
  'rawHash',r.raw_hash,'observedAt',r.observed_at,'parentRecordId',r.raw_payload#>'{primaryExtraction,parentRecordId}',
  'hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex'),
  'subjects',jsonb_array_length(r.raw_payload#>'{primaryExtraction,subjects}'),
  'contacts',jsonb_array_length(r.raw_payload#>'{primaryExtraction,contacts}'),
  'confidenceCalculated',r.raw_payload#>'{primaryExtraction,confidenceCalculated}') order by l.id,r.id)
  from private.discovery_records r join private.discovery_leads l on r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
  where r.actor_key='system:task150:parent-site:20261220' and r.source_id=345 and l.id in (8,9)),'[]'::jsonb),
 'receipts',coalesce((select jsonb_agg(jsonb_build_object('leadId',s.lead_id,'sourceId',s.source_id,'evidenceRecordId',s.evidence_record_id,
  'outcome',s.outcome,'resultCount',s.result_count) order by s.lead_id)
  from private.discovery_contact_searches s where s.search_key in
  ('task150:parent-site:20261220:lead8:PRIMARY','task150:parent-site:20261220:lead9:PRIMARY')),'[]'::jsonb)) as result;
commit;
