-- SYNTHETIC CONTRACT PROOF ONLY; DO NOT EXECUTE AGAINST A REAL DATABASE.
begin isolation level serializable;
set local lock_timeout='5s';
set local statement_timeout='45s';
set local timezone='UTC';
set local standard_conforming_strings=on;
do $checkpoint_7b7f69a6793e3ae3$
declare
 j jsonb := '{"actorKey":"system:checkpoint-fixture","candidateLeadIds":[101],"candidates":[{"applicationRecordId":"1","appliedOn":"2026-12-02","currentPageRawHash":"sha256:543843c6d3e1160be84163a79547bde9db4e5dce8afda7590d730ca8fa80af41","leadId":101,"parentRecordId":201,"plannedUse":"New coffee shop tenant interior renovation","qualificationVersion":"nola-submitted-storefront-v1","row":{"address":"100 Fictional St SUITE 2","application_submitted":"2026-12-02T00:00:00.000","class":"Building","currentstatus":"Application Submitted","d_create":"2026-12-09T00:00:00.000","descr":"Renovation of existing building into coffee shop.","isclosed":"False","isdeleted":"False","issue_date":"2026-12-08T00:00:00.000","landuse":"Business Use","permitnumber":"26-99999-RNVN","prmtid":"1","type":"Renovation"},"rowSelector":"$[0]"}],"commandHash":"sha256:119e24ad13c8255c584552c165bad60c4bdcdc6d2123449dc40cd5077657512f","completedThrough":"2026-12-10T01:01:00+00:00","dateField":"application_submitted","existingReceipt":null,"expectedRevision":1,"fieldMappings":[{"canonicalField":"address","dataType":null,"semantics":"Synthetic source-published fact","sourceField":"address"},{"canonicalField":"applied_on","dataType":null,"semantics":"Synthetic source-published fact","sourceField":"application_submitted"},{"canonicalField":"source_scope","dataType":null,"semantics":"Synthetic source-published fact","sourceField":"descr"},{"canonicalField":"permit_number","dataType":null,"semantics":"Synthetic source-published fact","sourceField":"permitnumber"},{"canonicalField":"source_record_id","dataType":null,"semantics":"Synthetic source-published fact","sourceField":"prmtid"}],"idField":"prmtid","idempotencyKey":"task150:checkpoint:fixture:v1","lastFullScan":"2026-12-10T01:01:00+00:00","mode":"BASELINE","organizationScope":"NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE","packetHash":"sha256:a6048fd8cfb51d90bfc4fa8bb3df8fb9dfebcfc1bdc4418e0b3eb2b838fe6b77","pages":[{"context":{"observedAt":"2026-12-10T01:01:00+00:00","pageIndex":1,"sliceSince":null,"sliceThrough":null,"windowFrom":"2026-11-10","windowThrough":"2026-12-10"},"observedAt":"2026-12-10T01:01:00Z","payload":{"body":"W3sicHJtdGlkIjogIjEiLCAicGVybWl0bnVtYmVyIjogIjI2LTk5OTk5LVJOVk4iLCAiYWRkcmVzcyI6ICIxMDAgRmljdGlvbmFsIFN0IFNVSVRFIDIiLCAiYXBwbGljYXRpb25fc3VibWl0dGVkIjogIjIwMjYtMTItMDJUMDA6MDA6MDAuMDAwIiwgImlzc3VlX2RhdGUiOiAiMjAyNi0xMi0wOFQwMDowMDowMC4wMDAiLCAiZF9jcmVhdGUiOiAiMjAyNi0xMi0wOVQwMDowMDowMC4wMDAiLCAiY2xhc3MiOiAiQnVpbGRpbmciLCAibGFuZHVzZSI6ICJCdXNpbmVzcyBVc2UiLCAidHlwZSI6ICJSZW5vdmF0aW9uIiwgImN1cnJlbnRzdGF0dXMiOiAiQXBwbGljYXRpb24gU3VibWl0dGVkIiwgImlzY2xvc2VkIjogIkZhbHNlIiwgImlzZGVsZXRlZCI6ICJGYWxzZSIsICJkZXNjciI6ICJSZW5vdmF0aW9uIG9mIGV4aXN0aW5nIGJ1aWxkaW5nIGludG8gY29mZmVlIHNob3AuIn1d","dateField":"application_submitted","format":"HTTP_RESPONSE_BODY_BASE64_V1","httpStatus":200,"idField":"prmtid","kind":"DISCOVERY_APPLICATION_PAGE_V1","method":"GET","pageSize":100,"platform":"SOCRATA","queryHash":"sha256:3737f86c54804273477be54496ba902ecd02ca2f8ede9b0aaee7d6da5747c450","regionKey":"US:XX:CITY:FIXTURE","requestWindowFrom":"2026-11-10","requestWindowThrough":"2026-12-10","scopeKey":"0ee9f6c25bb43accf86f39d322a2d19e21b115e74f2c862de2ac24ce73c62a3e","sourceConfigurationHash":"sha256:0000000000000000000000000000000000000000000000000000000000000000","sourceKey":"fixture-source","sourceVersion":2,"stream":"APPLICATIONS"},"rawHash":"sha256:543843c6d3e1160be84163a79547bde9db4e5dce8afda7590d730ca8fa80af41","recordId":"DISCOVERY_PAGE:0ee9f6c25bb43accf86f39d322a2d19e21b115e74f2c862de2ac24ce73c62a3e:3737f86c54804273477be54496ba902ecd02ca2f8ede9b0aaee7d6da5747c450:543843c6d3e1160be84163a79547bde9db4e5dce8afda7590d730ca8fa80af41","url":"https://data.example.gov/resource/abcd-efgh.json?%24select=prmtid%2Cpermitnumber%2Capplication_submitted%2Caddress%2Cdescr&%24where=%281%3D1%29+AND+application_submitted+%3E%3D+%272026-11-10T00%3A00%3A00.000%27+AND+application_submitted+%3C+%272026-12-10T00%3A00%3A00.000%27&%24order=application_submitted+asc%2Cprmtid+asc&%24limit=100"}],"platform":"SOCRATA","previous":null,"projectRef":"cqgahycxekkmjgowwldo","region":{"id":3,"key":"US:XX:CITY:FIXTURE"},"replayExpected":false,"scopeKey":"0ee9f6c25bb43accf86f39d322a2d19e21b115e74f2c862de2ac24ce73c62a3e","source":{"configuration":{"candidateRule":"nola-submitted-storefront-v1","scanRecipe":{"dateField":"application_submitted","dateMode":"NOMINAL_ISO","idField":"prmtid","idMode":"TEXT","platform":"SOCRATA","select":["prmtid","permitnumber","application_submitted","address","descr"],"stream":"APPLICATIONS","version":1}},"configurationHash":"sha256:0000000000000000000000000000000000000000000000000000000000000000","endpoint":"https://data.example.gov/resource/abcd-efgh.json","id":7,"key":"fixture-source","latest":true,"permission":"PUBLIC_READ","permissionUrl":"https://data.example.gov/policy","status":"VERIFIED","url":"https://data.example.gov/about","version":2},"stream":"APPLICATIONS","version":1,"visibility":"PRIVATE","windowFrom":"2026-11-10","windowThrough":"2026-12-10"}'::jsonb;
 s private.discovery_source_catalog%rowtype;
 cp private.discovery_scan_checkpoints%rowtype; page private.discovery_records%rowtype;
 parent private.discovery_records%rowtype; lead private.discovery_leads%rowtype;
 parent_source private.discovery_source_catalog%rowtype;
 saved private.discovery_scan_receipts%rowtype; result jsonb;
 x jsonb; parent_body jsonb; parent_rows jsonb; parent_row jsonb; mappings jsonb;
 contexts jsonb:='[]'::jsonb;
 n integer; raw_delta integer:=0; checkpoint_delta integer:=0; has_previous boolean;
 raw_ids bigint[]:='{}'::bigint[]; lead_ids bigint[]:='{}'::bigint[];
begin
 perform pg_advisory_xact_lock(hashtextextended('discovery-checkpoint-idem:'||(j->>'idempotencyKey'),0));
 select * into saved from private.discovery_scan_receipts where idempotency_key=j->>'idempotencyKey';
 if found then
  if saved.scope_key is distinct from j->>'scopeKey' or saved.command_hash is distinct from j->>'commandHash'
   or saved.actor_key is distinct from j->>'actorKey' or saved.organization_scope is distinct from j->>'organizationScope'
  then raise exception 'CHECKPOINT_IDEMPOTENCY_DRIFT'; end if;
  perform set_config('signflow.discovery_checkpoint_receipt',
   (saved.receipt||jsonb_build_object('rawDelta',0,'checkpointDelta',0))::text,true);
  return;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(j#>>'{source,key}',0));
 select * into strict s from private.discovery_source_catalog where id=(j#>>'{source,id}')::bigint;
 if s.source_key is distinct from j#>>'{source,key}' or s.source_version<>(j#>>'{source,version}')::integer
 or s.source_kind<>'APPLICATION' or s.status not in ('VERIFIED','ACTIVE') or s.status<>j#>>'{source,status}'
 or s.permission_status not in ('PUBLIC_READ','APPROVED') or s.permission_status<>j#>>'{source,permission}'
 or s.permission_url is distinct from j#>>'{source,permissionUrl}'
 or s.api_endpoint is distinct from j#>>'{source,endpoint}' or s.source_url is distinct from j#>>'{source,url}'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>j#>>'{source,configurationHash}'
 or s.configuration is distinct from j#>'{source,configuration}'
 or exists(select 1 from private.discovery_source_catalog newer where newer.source_key=s.source_key and newer.source_version>s.source_version)
 then raise exception 'CHECKPOINT_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_regions where id=(j#>>'{region,id}')::bigint and region_key=j#>>'{region,key}' for share;
 if not found then raise exception 'CHECKPOINT_REGION_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes where source_id=s.id and region_id=(j#>>'{region,id}')::bigint
 and purpose='DISCOVER' for share;
 if not found then raise exception 'CHECKPOINT_ROUTE_DRIFT'; end if;
 perform 1 from private.discovery_field_mappings where source_id=s.id for share;
 select coalesce(jsonb_agg(jsonb_build_object('sourceField',source_field,'canonicalField',canonical_field,
  'dataType',data_type,'semantics',semantics) order by source_field collate "C"),'[]'::jsonb) into mappings
 from private.discovery_field_mappings where source_id=s.id;
 if mappings is distinct from j->'fieldMappings' then raise exception 'CHECKPOINT_MAPPING_DRIFT'; end if;
 select * into cp from private.discovery_scan_checkpoints where scope_key=j->>'scopeKey' for update;
 has_previous:=found;
 if has_previous and cp.idempotency_key=j->>'idempotencyKey'
 then raise exception 'CHECKPOINT_RECEIPT_MISSING'; end if;
 if (j->'previous')='null'::jsonb then
  if has_previous then raise exception 'CHECKPOINT_PREVIOUS_CAS'; end if;
 elsif not has_previous or cp.revision<>(j#>>'{previous,revision}')::bigint
  or cp.command_hash is distinct from j#>>'{previous,command_hash}'
 then raise exception 'CHECKPOINT_PREVIOUS_CAS'; end if;
 if has_previous and (cp.source_id<>s.id or cp.region_id<>(j#>>'{region,id}')::bigint or cp.stream<>'APPLICATIONS'
  or cp.organization_scope<>j->>'organizationScope'
  or cp.source_configuration_hash<>j#>>'{source,configurationHash}'
  or cp.completed_through>(j->>'completedThrough')::timestamptz)
 then raise exception 'CHECKPOINT_REGRESSION_OR_SCOPE'; end if;
 -- Binding proof is complete before the first possible page insert.
 for x in select value from jsonb_array_elements(j->'candidates') loop
  select * into strict lead from private.discovery_leads where id=(x->>'leadId')::bigint for share;
  select * into strict parent from private.discovery_records where id=(x->>'parentRecordId')::bigint;
  select * into strict parent_source from private.discovery_source_catalog where id=parent.source_id;
  if lead.region_id<>(j#>>'{region,id}')::bigint or lead.renovation_record_id<>parent.id
   or parent_source.source_key<>s.source_key or parent.source_record_id is distinct from x->>'applicationRecordId'
   or lead.applied_on is distinct from (x->>'appliedOn')::date
   or lead.qualification_version is distinct from x->>'qualificationVersion' or lead.planned_use is distinct from x->>'plannedUse'
  then raise exception 'CHECKPOINT_CANDIDATE_BINDING'; end if;
  begin
   if parent.raw_payload->>'format' is distinct from 'HTTP_RESPONSE_BODY_BASE64_V1'
    or parent.raw_payload->>'body' is null
    or 'sha256:'||encode(sha256(decode(parent.raw_payload->>'body','base64')),'hex')<>parent.raw_hash
   then raise exception 'CHECKPOINT_PARENT_BODY_HASH'; end if;
   parent_body:=convert_from(decode(parent.raw_payload->>'body','base64'),'UTF8')::jsonb;
  exception when others then raise exception 'CHECKPOINT_PARENT_BODY_ENCODING'; end;
  if jsonb_typeof(parent_body)='array' then parent_rows:=parent_body;
  elsif jsonb_typeof(parent_body)='object' and jsonb_typeof(parent_body->'features')='array' then
   select coalesce(jsonb_agg(value->'attributes'),'[]'::jsonb) into parent_rows from jsonb_array_elements(parent_body->'features');
  else raise exception 'CHECKPOINT_PARENT_BODY_SCHEMA'; end if;
  select count(*),jsonb_agg(value)->0 into n,parent_row from jsonb_array_elements(parent_rows)
   where value->>(j->>'idField')=x->>'applicationRecordId';
  if n<>1 or parent_row is distinct from x->'row' then raise exception 'CHECKPOINT_PARENT_ROW_MISMATCH'; end if;
  lead_ids:=array_append(lead_ids,lead.id);
 end loop;
 for x in select value from jsonb_array_elements(j->'pages') loop
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
     permission_status,permission_url,raw_payload,actor_key)
   values(s.id,x->>'recordId',x->>'url',(x->>'observedAt')::timestamptz,x->>'rawHash',s.permission_status,
     s.permission_url,x->'payload',j->>'actorKey')
   on conflict(source_id,source_record_id,raw_hash) do nothing;
  get diagnostics n=row_count; raw_delta:=raw_delta+n;
  select * into strict page from private.discovery_records where source_id=s.id and source_record_id=x->>'recordId'
   and raw_hash=x->>'rawHash';
  if page.source_url is distinct from x->>'url' or page.permission_status<>s.permission_status
   or page.permission_url is distinct from s.permission_url or page.raw_payload is distinct from x->'payload'
   or page.observed_at>(x->>'observedAt')::timestamptz
   or 'sha256:'||encode(sha256(decode(page.raw_payload->>'body','base64')),'hex')<>page.raw_hash
  then raise exception 'CHECKPOINT_PAGE_DRIFT'; end if;
  raw_ids:=array_append(raw_ids,page.id);
  contexts:=contexts||jsonb_build_array((x->'context')||jsonb_build_object('recordId',page.id));
 end loop;
  if has_previous and j->>'mode'='DELTA' and cp.last_full_scan is distinct from (j->>'lastFullScan')::timestamptz
  then raise exception 'CHECKPOINT_FULL_SCAN_DRIFT'; end if;
  if has_previous then
   update private.discovery_scan_checkpoints set revision=cp.revision+1,
    completed_through=(j->>'completedThrough')::timestamptz,last_full_scan=(j->>'lastFullScan')::timestamptz,
    window_from=(j->>'windowFrom')::date,window_through=(j->>'windowThrough')::date,
    page_record_ids=raw_ids,candidate_lead_ids=lead_ids,page_context=contexts,source_configuration_hash=j#>>'{source,configurationHash}',
    actor_key=j->>'actorKey',idempotency_key=j->>'idempotencyKey',command_hash=j->>'commandHash',updated_at=statement_timestamp()
   where scope_key=cp.scope_key and revision=cp.revision and command_hash=cp.command_hash;
  else
   insert into private.discovery_scan_checkpoints(scope_key,source_id,region_id,stream,revision,completed_through,last_full_scan,
    window_from,window_through,page_record_ids,candidate_lead_ids,page_context,source_configuration_hash,actor_key,idempotency_key,
    command_hash,organization_scope,updated_at)
   values(j->>'scopeKey',s.id,(j#>>'{region,id}')::bigint,'APPLICATIONS',1,(j->>'completedThrough')::timestamptz,
    (j->>'lastFullScan')::timestamptz,(j->>'windowFrom')::date,(j->>'windowThrough')::date,raw_ids,lead_ids,contexts,
    j#>>'{source,configurationHash}',j->>'actorKey',j->>'idempotencyKey',j->>'commandHash',j->>'organizationScope',statement_timestamp())
   on conflict(scope_key) do nothing;
  end if;
  get diagnostics checkpoint_delta=row_count;
  if checkpoint_delta<>1 then raise exception 'CHECKPOINT_WRITE_CAS'; end if;
  select * into strict cp from private.discovery_scan_checkpoints where scope_key=j->>'scopeKey';
  if cp.revision<>(j->>'expectedRevision')::bigint or cp.command_hash<>j->>'commandHash'
   or cp.page_record_ids is distinct from raw_ids or cp.candidate_lead_ids is distinct from lead_ids
   or cp.page_context is distinct from contexts
   or cp.completed_through is distinct from (j->>'completedThrough')::timestamptz
  then raise exception 'CHECKPOINT_READBACK_DRIFT'; end if;
 result:=jsonb_build_object('scopeKey',cp.scope_key,'revision',cp.revision,
  'rawDelta',raw_delta,'checkpointDelta',checkpoint_delta,
  'completedThrough',cp.completed_through,'rawIds',to_jsonb(cp.page_record_ids),'leadIds',to_jsonb(cp.candidate_lead_ids),
  'pageContexts',cp.page_context);
 insert into private.discovery_scan_receipts(idempotency_key,scope_key,revision,command_hash,actor_key,organization_scope,receipt)
 values(j->>'idempotencyKey',cp.scope_key,cp.revision,j->>'commandHash',j->>'actorKey',j->>'organizationScope',result)
 on conflict(idempotency_key) do nothing;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'CHECKPOINT_IDEMPOTENCY_DRIFT'; end if;
 perform set_config('signflow.discovery_checkpoint_receipt',result::text,true);
end;
$checkpoint_7b7f69a6793e3ae3$;
select current_setting('signflow.discovery_checkpoint_receipt')::jsonb as receipt;
commit;
