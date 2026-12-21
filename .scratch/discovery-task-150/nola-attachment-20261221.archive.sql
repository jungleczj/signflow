  l private.discovery_leads%rowtype;
  parent private.discovery_records%rowtype;
  source private.discovery_source_catalog%rowtype;
  portal private.discovery_source_catalog%rowtype;
  attachment private.discovery_records%rowtype;
  candidate private.discovery_contact_candidates%rowtype;
  claim jsonb;
  evidence_claim text;
  affected integer;
  sources_added integer;
  routes_added integer;
  originals_added integer;
  contacts_added integer:=0;
  evidence_added integer:=0;
  searches_added integer;
  observed timestamptz:=(j->>'observedAt')::timestamptz;
  actor text:=j->>'actor';
  intent text:=j->>'intent';
  lead_id bigint:=(j#>>'{lead,id}')::bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(j->>'portalKey',0));
  if actor<>'system:task150:nola-original-pdf-v1'
    or j->>'organization'<>'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
    or observed>statement_timestamp()
    or j->>'permissionUrl'<>'https://nola.gov/search-permits/'
    or j->>'portalKey'<>'contact:nola-onestop-original-attachments'
    or j->>'url' !~ '^https://onestopapp[.]nola[.]gov/GetDocument[.]aspx[?]DocID=[0-9]{1,12}$'
    or j->>'rawHash' !~ '^sha256:[a-f0-9]{64}$'
    or j#>>'{payload,format}'<>'ORIGINAL_PDF_PRIVATE_OBJECT_V1'
    or j#>>'{payload,storage,bucket}'<>'discovery-originals'
    or j#>>'{payload,storage,path}'<>'sha256/'||substring(j->>'rawHash' from 8)||'.pdf'
    or j#>>'{payload,storage,sha256}'<>j->>'rawHash'
    or j#>>'{payload,primaryExtraction,confidenceCalculated}'<>'false'
    or jsonb_array_length(j#>'{payload,primaryExtraction,contacts}')<>2
    or (j#>>'{payload,storage,bytes}')::bigint not between 1 and 32000000
  then raise exception 'NOLA_PDF_SCOPE'; end if;
  select * into strict source from private.discovery_source_catalog
    where id=(j#>>'{parentSource,id}')::bigint;
  if source.source_key<>'us-la-new-orleans-submitted-building'
    or source.source_version<>(j#>>'{parentSource,version}')::integer
    or source.source_kind<>'APPLICATION' or source.status not in ('VERIFIED','ACTIVE')
    or source.permission_status<>'PUBLIC_READ'
    or 'sha256:'||encode(sha256(convert_to(source.configuration::text,'UTF8')),'hex')<>j#>>'{parentSource,hash}'
    or exists(select 1 from private.discovery_source_catalog s where s.source_key=source.source_key
       and s.source_version>source.source_version)
  then raise exception 'NOLA_PDF_APPLICATION_SOURCE_DRIFT'; end if;
  select * into strict l from private.discovery_leads where id=lead_id for share;
  select * into strict parent from private.discovery_records where id=l.renovation_record_id;
  if l.region_id<>37 or l.lead_key<>j#>>'{lead,key}' or l.address<>j#>>'{lead,address}'
    or l.unit is distinct from j#>>'{lead,unit}' or l.applied_on<>(j#>>'{lead,appliedOn}')::date
    or parent.id<>(j#>>'{lead,parentId}')::bigint or parent.source_id<>source.id
    or parent.source_record_id<>j#>>'{lead,applicationId}' or parent.raw_hash<>j#>>'{lead,parentHash}'
    or parent.permission_status<>'PUBLIC_READ' or parent.observed_at>observed
    or parent.raw_hash<>'sha256:'||encode(sha256(decode(parent.raw_payload->>'body','base64')),'hex')
    or parent.raw_payload#>>'{row,permitnumber}'<>j#>>'{lead,permit}'
    or not exists(select 1 from private.discovery_region_source_routes r where r.region_id=l.region_id
         and r.source_id=source.id and r.purpose='DISCOVER')
  then raise exception 'NOLA_PDF_PARENT_DRIFT'; end if;
  if not exists(select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
      where b.id='discovery-originals' and b.public=false and b.file_size_limit=32000000
        and b.allowed_mime_types=array['application/pdf']::text[]
        and o.name=j#>>'{payload,storage,path}'
        and (o.metadata->>'size')::bigint=(j#>>'{payload,storage,bytes}')::bigint)
  then raise exception 'NOLA_PDF_STORAGE_MISSING_OR_CHANGED'; end if;
  insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,
    name,source_url,access_method,publication_stage,verification,status,permission_status,permission_url,
    sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
  values(j->>'portalKey',1,'CONTACT','official-application','ONESTOP',
    'New Orleans One Stop public application attachments','https://onestopapp.nola.gov/',
    'Anonymous published application link followed by HTTPS GET',
    'ORIGINAL_APPLICATION_ATTACHMENT','SAMPLE_READ','VERIFIED','PUBLIC_READ',j->>'permissionUrl',
    true,false,'Shared private original evidence. Outreach and publication require independent permission.',
    j->'portalConfiguration',observed,actor)
  on conflict(source_key,source_version) do nothing;
  get diagnostics sources_added=row_count;
  select * into strict portal from private.discovery_source_catalog where source_key=j->>'portalKey'
    order by source_version desc limit 1;
  if portal.source_version<>1 or portal.actor_key<>actor or portal.configuration<>j->'portalConfiguration'
     or portal.permission_status<>'PUBLIC_READ' or portal.permission_url<>j->>'permissionUrl'
     or portal.source_kind<>'CONTACT' or portal.status<>'VERIFIED' or portal.early_lead_ready
  then raise exception 'NOLA_PDF_PORTAL_DRIFT'; end if;
  insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key)
    values(37,portal.id,'CONTACT',50,'Read public attachments linked from a verified One Stop original application.',actor)
    on conflict(region_id,source_id,purpose) do nothing;
  get diagnostics routes_added=row_count;
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
    permission_status,permission_url,applied_on,address,unit,raw_payload,actor_key)
    values(portal.id,parent.source_record_id,j->>'url',observed,j->>'rawHash',
      'PUBLIC_READ',portal.permission_url,l.applied_on,l.address,l.unit,j->'payload',actor)
    on conflict(source_id,source_record_id,raw_hash) do nothing;
  get diagnostics originals_added=row_count;
  select * into strict attachment from private.discovery_records
    where source_id=portal.id and source_record_id=parent.source_record_id and raw_hash=j->>'rawHash';
  if attachment.actor_key<>actor or attachment.source_url<>j->>'url' or attachment.raw_payload<>j->'payload'
    or attachment.observed_at<>observed or attachment.permission_status<>'PUBLIC_READ'
    or attachment.permission_url<>portal.permission_url or attachment.address<>l.address
    or attachment.unit is distinct from l.unit
  then raise exception 'NOLA_PDF_ORIGINAL_DRIFT'; end if;
  for claim in select value from jsonb_array_elements(j#>'{payload,primaryExtraction,contacts}') loop
    if claim->>'role'<>'ENGINEER' or claim->>'sourceRoleLabel' not in ('CIVIL/STRUCTURAL','MEP ENGINEER')
      or claim->>'channel'<>'PHONE' or claim->>'verificationMethod'<>'PRIMARY_APPLICATION_RECORD'
      or claim->>'fieldSelector' !~ '^pdf:page=1#line=[0-9]+:col=[0-9]+$'
      or claim->>'candidateKey' !~ '^nola-pdf-appearance:[a-f0-9]{64}$'
      or regexp_replace(claim->>'contactValue','[^0-9]','','g') !~ '^1?[2-9][0-9]{9}$'
      or exists(select 1 from private.discovery_contact_candidates c where c.lead_id=l.id and c.channel='PHONE'
          and right(regexp_replace(c.contact_value,'[^0-9]','','g'),10)
            = right(regexp_replace(claim->>'contactValue','[^0-9]','','g'),10)
          and c.candidate_key<>claim->>'candidateKey')
    then raise exception 'NOLA_PDF_ROLE_FIELD_OR_DUPLICATE'; end if;
    insert into private.discovery_contact_candidates(candidate_key,lead_id,candidate_kind,role_label,channel,contact_value,
      identity_status,identity_record_id,verification_method,permission_status,suppression_status,actor_key)
    values(claim->>'candidateKey',l.id,'BUSINESS_CHANNEL',claim->>'sourceRoleLabel','PHONE',claim->>'contactValue',
      'CANDIDATE',attachment.id,'PRIMARY_APPLICATION_RECORD','REVIEW_REQUIRED','UNASSESSED',actor)
    on conflict(candidate_key) do nothing;
    get diagnostics affected=row_count;
    contacts_added:=contacts_added+affected;
    select * into strict candidate from private.discovery_contact_candidates where candidate_key=claim->>'candidateKey';
    if candidate.actor_key<>actor or candidate.lead_id<>l.id or candidate.identity_record_id<>attachment.id
      or candidate.channel<>'PHONE' or candidate.contact_value<>claim->>'contactValue'
      or candidate.role_label<>claim->>'sourceRoleLabel' or candidate.verification_method<>'PRIMARY_APPLICATION_RECORD'
    then raise exception 'NOLA_PDF_CONTACT_DRIFT'; end if;
    foreach evidence_claim in array array['ROLE','CONTACT_VALUE'] loop
      insert into private.discovery_contact_evidence(candidate_id,record_id,claim_type,first_party,independence_key,rationale,actor_key)
      values(candidate.id,attachment.id,evidence_claim,true,'city-of-new-orleans:onestop',
        'Literal engineering contact block: '|| (claim->>'fieldSelector'),actor)
      on conflict(candidate_id,record_id,claim_type) do nothing;
      get diagnostics affected=row_count;
      evidence_added:=evidence_added+affected;
    end loop;
  end loop;
  insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,result_count,notes,actor_key)
    values(intent,l.id,portal.id,'FOUND',observed,attachment.id,2,
      'Page 1 engineering contact blocks only. Other roles, channels and coverage remain under review.',actor)
    on conflict(search_key) do nothing;
  get diagnostics searches_added=row_count;
  if not exists(select 1 from private.discovery_contact_searches q where q.search_key=intent
      and q.lead_id=l.id and q.source_id=portal.id and q.evidence_record_id=attachment.id and q.outcome='FOUND'
      and q.result_count=2 and q.checked_at=observed and q.actor_key=actor)
  then raise exception 'NOLA_PDF_RECEIPT_DRIFT'; end if;
  perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('sourceId',portal.id,'leadId',l.id,
    'originalId',attachment.id,'sourceDelta',sources_added,'routeDelta',routes_added,'originalDelta',originals_added,
    'contactDelta',contacts_added,'evidenceDelta',evidence_added,'searchDelta',searches_added,
    'verificationMethod','PRIMARY_APPLICATION_RECORD','confidenceCalculated',false)::text,true);
end;
