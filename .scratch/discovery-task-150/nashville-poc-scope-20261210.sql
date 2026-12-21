-- Read-only shared research metadata. No names, addresses or contact values.
set statement_timeout='20s';
select jsonb_build_object(
  'projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
  'sources',(select jsonb_agg(jsonb_build_object('id',id,'key',source_key,'version',source_version,
    'status',status,'permission',permission_status)) from private.discovery_source_catalog
    where source_key='TN-NASHVILLE-APPLICATIONS'),
  'records',(select jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,
    'sourceRecordId',r.source_record_id,'rawHash',r.raw_hash,'observedAt',r.observed_at,
    'format',r.raw_payload->>'format','hasHttpStatus',r.raw_payload ? 'httpStatus',
    'hasSubjects',r.raw_payload ? 'subjects',
    'bodyHashMatches',case when r.raw_payload ? 'body' then
      'sha256:'||encode(extensions.digest(decode(r.raw_payload->>'body','base64'),'sha256'),'hex')=r.raw_hash else false end))
    from private.discovery_records r join private.discovery_source_catalog s on s.id=r.source_id
    where s.source_key='TN-NASHVILLE-APPLICATIONS'),
  'leads',(select jsonb_agg(jsonb_build_object('id',l.id,'key',l.lead_key,'parentRecordId',l.renovation_record_id,
    'contactCandidates',(select count(*) from private.discovery_contact_candidates c where c.lead_id=l.id)))
    from private.discovery_leads l where l.lead_key like 'US:TN:NASHVILLE:APPLICATION:%')
) as scope;
