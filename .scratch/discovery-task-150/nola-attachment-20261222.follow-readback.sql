begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='20s';
with originals as materialized (
  select r.*,s.source_key,s.source_version,s.status as catalog_status
  from private.discovery_records r join private.discovery_source_catalog s on s.id=r.source_id
  where s.source_key='contact:nola-onestop-original-attachments'
  and r.raw_hash='sha256:5021d83f8df0d85b23bb484bdcf8626fb59cc46e80e13f2df51469feb8d5bef4'
), candidates as materialized (
  select c.*,r.raw_payload from private.discovery_contact_candidates c
  join originals r on c.identity_record_id=r.id where c.lead_id=34
)
select jsonb_build_object(
  'originals',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'sourceId',source_id,'version',source_version,
    'catalogStatus',catalog_status,'rawHash',raw_hash,'actor',actor_key,'observedAt',observed_at,
    'bytes',raw_payload#>'{storage,bytes}','matchesStoredHash',raw_hash=raw_payload#>>'{storage,sha256}',
    'roleFields',jsonb_array_length(raw_payload#>'{primaryExtraction,contacts}'),
    'confidenceCalculated',raw_payload#>'{primaryExtraction,confidenceCalculated}')),'[]') from originals),
  'contacts',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'role',role_label,'channel',channel,
    'candidateKey',candidate_key,'valueHash','sha256:'||encode(sha256(convert_to(contact_value,'UTF8')),'hex'),
    'evidenceRationale',(select jsonb_agg(e.rationale order by e.claim_type) from private.discovery_contact_evidence e
      where e.candidate_id=candidates.id and e.record_id=candidates.identity_record_id and e.claim_type in ('ROLE','CONTACT_VALUE')),
    'method',verification_method,'permission',permission_status,'buyerAuthority',buyer_authority,'reachability',reachability,
    'suppression',suppression_status,'literalValueMatches', exists(select 1
      from jsonb_array_elements(raw_payload#>'{primaryExtraction,contacts}') x
      where x->>'candidateKey'=candidate_key and x->>'contactValue'=contact_value and x->>'sourceRoleLabel'=role_label))
    order by id),'[]') from candidates),
  'evidence',(select count(*) from private.discovery_contact_evidence e join candidates c on e.candidate_id=c.id
      where e.record_id=c.identity_record_id and e.first_party and e.claim_type in ('ROLE','CONTACT_VALUE')),
  'searches',(select coalesce(jsonb_agg(jsonb_build_object('resultCount',q.result_count,'outcome',q.outcome,'sourceId',q.source_id)),'[]')
      from private.discovery_contact_searches q join originals r on q.evidence_record_id=r.id where q.lead_id=34),
  'parentHashStillMatches',(select r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
      from private.discovery_records r join private.discovery_leads l on l.renovation_record_id=r.id
      where l.id=34 and r.id=127),
  'contactRoute',(select count(*) from private.discovery_region_source_routes a join originals r on r.source_id=a.source_id
      where a.region_id=37 and a.purpose='CONTACT')
) as result;
commit;
