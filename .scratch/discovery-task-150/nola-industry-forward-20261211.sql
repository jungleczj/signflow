begin isolation level serializable;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local timezone='UTC';
do $industry$
declare j jsonb := '{"projectRef":"cqgahycxekkmjgowwldo","organization":"NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE","actorKey":"system:task150-common-archive","idempotencyKey":"task150:nola-industry-projection:20261211:v1","sourceId":335,"regionId":37,"items":[{"leadId":33,"recordId":126,"sourceRecordId":"1125714","rawHash":"sha256:83be1f2f32d7a6948cca1723e4f7aed350526a68fe237596feae219cd43b4b26","industryLabel":"Coffee shop"},{"leadId":34,"recordId":127,"sourceRecordId":"1125686","rawHash":"sha256:83be1f2f32d7a6948cca1723e4f7aed350526a68fe237596feae219cd43b4b26","industryLabel":"Restaurant"},{"leadId":35,"recordId":128,"sourceRecordId":"1127554","rawHash":"sha256:83be1f2f32d7a6948cca1723e4f7aed350526a68fe237596feae219cd43b4b26","industryLabel":"Retail shop"}]}'::jsonb;
x jsonb; l private.discovery_leads%rowtype; r private.discovery_records%rowtype;
before_row jsonb; n integer; changed integer:=0; result jsonb:='[]'::jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('us-la-new-orleans-submitted-building',0));
 if j->>'projectRef'<>'cqgahycxekkmjgowwldo' or j->>'organization'<>'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
 or j->>'actorKey'<>'system:task150-common-archive' or jsonb_array_length(j->'items')<>3
 then raise exception 'NOLA_INDUSTRY_SCOPE'; end if;
 for x in select value from jsonb_array_elements(j->'items') loop
  select * into strict l from private.discovery_leads where id=(x->>'leadId')::bigint for update;
  select * into strict r from private.discovery_records where id=(x->>'recordId')::bigint for share;
  if l.region_id<>37 or l.renovation_record_id<>r.id or l.field_record_id<>r.id
  or l.actor_key<>j->>'actorKey' or r.actor_key<>j->>'actorKey' or r.source_id<>335
  or r.source_record_id<>x->>'sourceRecordId' or r.raw_hash<>x->>'rawHash'
  or r.raw_payload#>>'{archiveReview,idempotencyKey}'<>'task150:nola-common-scan-archive:20261210:v1'
  or 'sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')<>r.raw_hash
  or x->>'industryLabel' not in ('Coffee shop','Restaurant','Retail shop')
  or (l.industry_label is not null and l.industry_label<>x->>'industryLabel')
  then raise exception 'NOLA_INDUSTRY_BINDING'; end if;
  before_row:=to_jsonb(l);
  update private.discovery_leads set industry_label=x->>'industryLabel'
   where id=l.id and industry_label is null and field_record_id=r.id;
  get diagnostics n=row_count; changed:=changed+n;
  select * into strict l from private.discovery_leads where id=l.id;
  if l.industry_label<>x->>'industryLabel' or to_jsonb(l)-'industry_label'<>before_row-'industry_label'
  then raise exception 'NOLA_INDUSTRY_UNEXPECTED_CHANGE'; end if;
  result:=result||jsonb_build_array(jsonb_build_object('leadId',l.id,'recordId',r.id,
    'industryLabel',l.industry_label,'appliedOn',l.applied_on,'otherFieldsUnchanged',true,'rawHash',r.raw_hash));
 end loop;
 perform set_config('signflow.nola_industry_receipt',jsonb_build_object('idempotencyKey',j->>'idempotencyKey',
  'changed',changed,'items',result)::text,true);
end;
$industry$;
select current_setting('signflow.nola_industry_receipt')::jsonb as receipt;
commit;
