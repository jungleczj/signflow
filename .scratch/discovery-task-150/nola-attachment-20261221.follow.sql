  attachment private.discovery_records%rowtype;
  candidate private.discovery_contact_candidates%rowtype;
  field jsonb;
  claim text;
  affected integer;
  contacts_added integer := 0;
  evidence_added integer := 0;
  searches_added integer;
  actor constant text := 'system:task150:nola-pdf-follow-v1';
  observed timestamptz := (j->>'observedAt')::timestamptz;
  receipt text := j->>'intent';
begin
  perform pg_advisory_xact_lock(hashtextextended('contact:nola-onestop-original-attachments',0));
  if j->>'organization' is distinct from 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE' or j->>'actor' is distinct from actor
      or receipt !~ '^nola-pdf-title-block-v1:[a-f0-9]{64}$' or observed>statement_timestamp()
      or jsonb_array_length(j->'fields')<>2
      or (select count(distinct f->>'sourcePhoneLabel') from jsonb_array_elements(j->'fields') f)<>2
  then raise exception 'NOLA_PDF_FOLLOW_SCOPE'; end if;
  select r.* into strict attachment
  from private.discovery_records r
  join private.discovery_leads l on l.id=34 and l.region_id=37 and l.renovation_record_id=127
  join private.discovery_records p on p.id=l.renovation_record_id and p.source_id=335
  join private.discovery_source_catalog s on s.id=r.source_id and s.source_key='contact:nola-onestop-original-attachments'
  join private.discovery_region_source_routes g on g.region_id=l.region_id and g.source_id=s.id and g.purpose='CONTACT'
  where r.id=329 and s.id=384 and s.source_version=1 and s.status='VERIFIED' and s.permission_status='PUBLIC_READ'
    and not exists (select 1 from private.discovery_source_catalog nx where nx.source_key=s.source_key and nx.source_version>1)
    and r.source_record_id=p.source_record_id and r.source_record_id=j->>'applicationRecordId'
    and r.address=l.address and r.unit is not distinct from l.unit and r.observed_at=observed
    and r.permission_status='PUBLIC_READ' and r.permission_url=s.permission_url
    and r.source_url=j->>'attachmentUrl' and r.raw_hash=j->>'rawHash'
    and p.raw_hash='sha256:'||encode(sha256(decode(p.raw_payload->>'body','base64')),'hex')
    and r.raw_payload->>'format'='ORIGINAL_PDF_PRIVATE_OBJECT_V1'
    and r.raw_payload#>>'{storage,sha256}'=r.raw_hash
    and jsonb_array_length(r.raw_payload#>'{primaryExtraction,contacts}')=2
    and exists (select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
      where b.id='discovery-originals' and b.public=false and o.name=r.raw_payload#>>'{storage,path}'
        and o.metadata->>'size'=r.raw_payload#>>'{storage,bytes}');
  for field in select value from jsonb_array_elements(j->'fields') loop
    if not (field ?& array['roleLabel','sourcePhoneLabel','method','selector','candidateKey','contactValue'])
      or field->>'roleLabel' is distinct from 'AIA TITLE BLOCK' or field->>'sourcePhoneLabel' not in ('(T)','(C)')
      or field->>'method' is distinct from 'PRIMARY_APPLICATION_RECORD'
      or field->>'selector' !~ '^pdf:page=1#line=[1-9][0-9]*:col=[1-9][0-9]*$'
      or field->>'candidateKey' !~ '^nola-pdf-appearance:[a-f0-9]{64}$'
      or regexp_replace(field->>'contactValue','[^0-9]','','g') !~ '^1?[2-9][0-9]{9}$'
      or exists (select 1 from private.discovery_contact_candidates c where c.lead_id=34 and c.channel='PHONE'
        and right(regexp_replace(c.contact_value,'[^0-9]','','g'),10)=right(regexp_replace(field->>'contactValue','[^0-9]','','g'),10)
        and c.candidate_key<>field->>'candidateKey')
    then raise exception 'NOLA_PDF_FOLLOW_FIELD'; end if;
    insert into private.discovery_contact_candidates(candidate_key,lead_id,candidate_kind,role_label,channel,
      contact_value,identity_status,identity_record_id,verification_method,permission_status,suppression_status,actor_key)
    values(field->>'candidateKey',34,'BUSINESS_CHANNEL','AIA TITLE BLOCK '||(field->>'sourcePhoneLabel'),'PHONE',
      field->>'contactValue','CANDIDATE',attachment.id,'PRIMARY_APPLICATION_RECORD','REVIEW_REQUIRED','UNASSESSED',actor)
    on conflict(candidate_key) do nothing;
    get diagnostics affected=row_count;
    contacts_added:=contacts_added+affected;
    select * into strict candidate from private.discovery_contact_candidates where candidate_key=field->>'candidateKey';
    if candidate.actor_key is distinct from actor or candidate.lead_id is distinct from 34
      or candidate.identity_record_id is distinct from attachment.id
      or candidate.channel is distinct from 'PHONE' or candidate.contact_value is distinct from field->>'contactValue'
      or candidate.role_label is distinct from 'AIA TITLE BLOCK '||(field->>'sourcePhoneLabel')
      or candidate.verification_method is distinct from 'PRIMARY_APPLICATION_RECORD'
      or candidate.buyer_authority is distinct from 'UNKNOWN' or candidate.reachability is distinct from 'UNKNOWN'
    then raise exception 'NOLA_PDF_FOLLOW_DRIFT'; end if;
    foreach claim in array array['ROLE','CONTACT_VALUE'] loop
      insert into private.discovery_contact_evidence(candidate_id,record_id,claim_type,first_party,independence_key,rationale,actor_key)
      values(candidate.id,attachment.id,claim,true,'city-of-new-orleans:onestop',
        'Literal AIA title block '||(field->>'sourcePhoneLabel')||' at '||(field->>'selector'),actor)
      on conflict(candidate_id,record_id,claim_type) do nothing;
      get diagnostics affected=row_count;
      evidence_added:=evidence_added+affected;
    end loop;
  end loop;
  insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,result_count,notes,actor_key)
  values(receipt,34,384,'FOUND',observed,attachment.id,2,
    'Original drawing page 1: T and C labels in the AIA title block; public redistribution, reachability and authority unresolved.',actor)
  on conflict(search_key) do nothing;
  get diagnostics searches_added=row_count;
  if not exists(select 1 from private.discovery_contact_searches q where q.search_key=receipt and q.lead_id=34
    and q.source_id=384 and q.evidence_record_id=attachment.id and q.outcome='FOUND' and q.result_count=2
    and q.checked_at=observed and q.actor_key=actor) then raise exception 'NOLA_PDF_FOLLOW_RECEIPT'; end if;
  perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('leadId',34,'sourceId',384,
    'originalId',attachment.id,'contactDelta',contacts_added,'evidenceDelta',evidence_added,
    'searchDelta',searches_added,'originalDelta',0,'confidenceCalculated',false)::text,true);
end;
