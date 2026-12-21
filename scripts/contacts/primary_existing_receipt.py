"""Reuse a verified fixed-source structured archive without rewriting old facts.

All inputs are private, supplied from the caller's scoped read-only DB query
and actual current run. No network, SQL, receipt persistence or source changes.
A supplied archiveCommitted/fingerprint flag is never sufficient proof.
"""
import base64,binascii,json,re
from datetime import datetime,timezone
from hashlib import sha256
from urllib.parse import urlsplit,parse_qs
from primary_structured_runner import primary_row_request,run_primary_rows
from primary_archive_sql import STRUCTURED_SOURCES

PROJECT_REF='cqgahycxekkmjgowwldo'
SCOPE='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
RULE='primary-existing-original-receipt-v1'

def check(ok,rule):
 if not ok:raise ValueError('PRIMARY_EXISTING_'+rule)
def pid(v):return type(v) is int and v>0
def digest(body):return 'sha256:'+sha256(body).hexdigest()
def hashed(v):return isinstance(v,str) and bool(re.fullmatch('sha256:[a-f0-9]{64}',v))
def instant(value):
 try:
  t=datetime.fromisoformat(value.replace('Z','+00:00'))
  check(t.tzinfo is not None and t.utcoffset().total_seconds()==0 and t<=datetime.now(timezone.utc),'UTC')
  return t
 except (ValueError,TypeError,AttributeError):raise ValueError('PRIMARY_EXISTING_UTC') from None
def decoded(payload,expected):
 check(isinstance(payload,dict) and isinstance(payload.get('body'),str)
  and len(payload['body'])<=11000000 and hashed(expected),'BODY')
 try:body=base64.b64decode(payload['body'],validate=True)
 except (ValueError,binascii.Error):raise ValueError('PRIMARY_EXISTING_BODY') from None
 check(0<len(body)<=8000000 and digest(body)==expected,'RAW_HASH')
 return body

def same_original_query(stored,current,source_key,record_id):
 """Only the observed Chicago exact-single-ID IN spelling is equivalent."""
 if not isinstance(stored,str) or not isinstance(current,str) or not stored or not current:return False
 if stored==current:return True
 from primary_source_rows import CHICAGO
 if source_key!=CHICAGO or not isinstance(record_id,str) or not re.fullmatch(r'\d+',record_id):return False
 try:
  a,b=urlsplit(stored),urlsplit(current)
  if (a.scheme,a.netloc,a.path,a.fragment)!=(b.scheme,b.netloc,b.path,b.fragment):return False
  old=parse_qs(a.query,keep_blank_values=True,strict_parsing=True)
  expected=parse_qs(b.query,keep_blank_values=True,strict_parsing=True)
  if expected.get('$where')!=["permit_ = '"+record_id+"'"]:return False
  expected['$where']=["permit_ in ('"+record_id+"')"]
  return old==expected
 except (ValueError,TypeError,AttributeError):return False

def receipt_from_existing_original(run_manifest,run_result,*,original_body,snapshot,archive_history=None):
 """Return a current-run receipt only after real stored evidence is validated.

 snapshot: projectRef, organization, observedAt, source (registry model plus
 latest), lead (normalized id/key/site/parent fields), parent (full DB row),
 originals and receipts (full original/search rows selected for this lead).
 If the original parent address column is null, the binding must carry a full
 originalSiteProof context identical to snapshot.parent; fixed-field byte proof
 is revalidated without assigning the derived address to the saved parent.
 Missing DB rows return EXISTING_ARCHIVE_PENDING, never a committed receipt.
 An old record's actor/time remain unchanged; equality of immutable bytes and
 their source/site/subject facts permits the current runner to skip its write.
 A captured version different from the archive version also requires the old
 append command and its source readback to agree with the original DB receipt
 and current response. archive_history carries {manifest, archiveSource}.
 """
 check(all(isinstance(x,dict) for x in (run_manifest,run_result,snapshot)),'INPUT')
 check(run_manifest.get('projectRef')==snapshot.get('projectRef')==PROJECT_REF
  and run_manifest.get('organization')==snapshot.get('organization')==SCOPE,'SCOPE')
 checked=instant(snapshot.get('observedAt'))
 binding=run_manifest.get('binding');registry=run_manifest.get('registry')
 check(isinstance(binding,dict) and isinstance(registry,dict) and isinstance(registry.get('sources'),list)
  and registry.get('projectRef',PROJECT_REF)==PROJECT_REF,'MANIFEST')
 source_ids=[];source_versions=[]
 for s in registry['sources']:
  check(isinstance(s,dict) and pid(s.get('id')) and pid(s.get('version')) and isinstance(s.get('key'),str),'SOURCE')
  source_ids.append(s['id']);source_versions.append((s['key'],s['version']))
 check(len(set(source_ids))==len(source_ids) and len(set(source_versions))==len(source_versions),'SOURCE_AMBIGUOUS')
 candidates=[s for s in registry['sources'] if s.get('id')==binding.get('sourceId') and s.get('version')==binding.get('sourceVersion')]
 check(len(candidates)==1,'SOURCE')
 source=candidates[0];current=snapshot.get('source');contract=STRUCTURED_SOURCES.get(source.get('key'))
 check(contract is not None,'SOURCE_CONTRACT')
 endpoint,policy,recipe=contract
 check(isinstance(current,dict) and current.get('latest') is True
  and source.get('endpoint')==endpoint and source.get('permissionUrl')==policy
  and source.get('permission')=='PUBLIC_READ' and source.get('status') in ('VERIFIED','ACTIVE')
  and source.get('configuration',{}).get('primaryContactRecipe')==recipe
  and hashed(source.get('configurationHash')),'SOURCE_CONTRACT')
 check(not any(s.get('key')==source['key'] and s.get('version',0)>source['version'] for s in registry['sources']),'SOURCE_DRIFT')
 check(all(current.get(k)==source.get(k) for k in ('id','key','version','endpoint','permissionUrl',
  'permission','status','configurationHash','configuration')),'SOURCE_DRIFT')
 url=primary_row_request(source,binding)
 check(binding.get('url')==url,'CURRENT_URL')
 parent=snapshot.get('parent');lead=snapshot.get('lead');bp=binding.get('parentRecord')
 check(all(isinstance(x,dict) for x in (parent,lead,bp)) and pid(parent.get('id')),'PARENT')
 expected={'id':binding.get('leadId'),'key':binding.get('leadKey'),'regionKey':binding.get('regionKey'),
  'parentRecordId':binding.get('renovationRecordId'),'parentRecordHash':bp.get('rawHash'),
  'parentSourceRecordId':bp.get('recordId'),'address':binding.get('addressNeedle'),'unit':binding.get('unitNeedle')}
 check(all(lead.get(k)==v for k,v in expected.items()) and pid(lead.get('id'))
  and parent['id']==bp.get('id')==lead['parentRecordId']
  and parent.get('raw_hash')==lead['parentRecordHash']
  and parent.get('source_record_id')==lead['parentSourceRecordId']
  and parent.get('unit')==lead['unit'],'PARENT_SITE')
 if parent.get('address') is None or 'originalSiteProof' in binding:
  evidence=binding.get('originalSiteProof')
  check(isinstance(evidence,dict) and evidence.get('parent')==parent,'PARENT_SITE_PROOF')
  from primary_batch_plan import verify_original_site
  try:site=verify_original_site(registry,binding)
  except ValueError:raise ValueError('PRIMARY_EXISTING_PARENT_SITE_PROOF') from None
  check(site is not None,'PARENT_SITE_PROOF')
 else:check(parent['address']==lead['address'],'PARENT_SITE')
 parent_sources=[s for s in registry['sources'] if s.get('id')==parent.get('source_id')]
 check(len(parent_sources)==1 and parent_sources[0].get('key')==source['key']
  and (bp.get('sourceId') is None or bp['sourceId']==parent['source_id'])
  and (bp.get('sourceVersion') is None or bp['sourceVersion']==parent_sources[0].get('version')),'PARENT_SOURCE')
 decoded(parent.get('raw_payload'),parent['raw_hash'])
 check(run_result.get('outcome')=='READY_TO_ARCHIVE' and run_result.get('archiveCommitted') is False
  and isinstance(run_result.get('archiveCommands'),list) and len(run_result['archiveCommands'])==1
  and isinstance(original_body,bytes) and 0<len(original_body)<=1000000,'CURRENT_RUN')
 command=run_result['archiveCommands'][0]
 check(isinstance(command,dict) and command.get('rawHash')==digest(original_body)
  and isinstance(command.get('captureReceipt'),dict) and isinstance(command.get('record'),dict),'CURRENT_COMMAND')
 metadata=command['record'];capture=command['captureReceipt']
 check(all(k in metadata for k in ('url','status','contentType','observedAt')),'CURRENT_COMMAND')
 observed=instant(metadata['observedAt'])
 response={k:metadata[k] for k in ('url','status','contentType','observedAt')};response['body']=original_body
 replay=run_primary_rows(source,binding,transport=lambda *a,**k:response,capture=lambda e:capture)
 check(replay.get('outcome')=='READY_TO_ARCHIVE' and replay.get('archiveCommands')==run_result['archiveCommands']
  and replay.get('fingerprint')==run_result.get('fingerprint')
  and replay.get('originalContactCount')==run_result.get('originalContactCount')==0
  and replay.get('originalSubjectCount')==run_result.get('originalSubjectCount'),'CURRENT_REPLAY')
 subjects=command['primaryExtraction']['subjects']
 originals=snapshot.get('originals');receipts=snapshot.get('receipts')
 check(isinstance(originals,list) and isinstance(receipts,list),'STORED_ROWS')
 if not originals or not receipts:
  return dict(outcome='EXISTING_ARCHIVE_PENDING',archiveCommitted=False,
   reason='MISSING_STORED_ORIGINAL' if not originals else 'MISSING_BOUND_DB_SEARCH_RECEIPT')
 check(len(originals)==1 and isinstance(originals[0],dict),'STORED_CARDINALITY')
 stored=originals[0];payload=stored.get('raw_payload')
 check(pid(stored.get('id')) and stored.get('source_id')==source['id']
  and stored.get('source_record_id')==bp['recordId'] and same_original_query(stored.get('source_url'),url,source['key'],bp['recordId'])
  and stored.get('raw_hash')==command['rawHash'] and stored.get('permission_status')=='PUBLIC_READ'
  and stored.get('permission_url')==source['permissionUrl']
  and isinstance(stored.get('actor_key'),str) and stored['actor_key'].startswith('system:'),'STORED_ORIGINAL')
 stored_observed=instant(stored.get('observed_at'))
 check(stored_observed<=observed and stored_observed<=checked,'STORED_OBSERVATION')
 check(decoded(payload,stored['raw_hash'])==original_body
  and payload.get('format')=='HTTP_RESPONSE_BODY_BASE64_V1' and payload.get('httpStatus')==200
  and payload.get('method')=='GET' and payload.get('kind')=='ORIGINAL','STORED_PAYLOAD')
 extraction=payload.get('primaryExtraction')
 check(isinstance(extraction,dict) and extraction.get('ruleVersion')=='primary-application-fields-v1'
  and extraction.get('leadKey')==binding['leadKey'] and extraction.get('applicationRecordId')==bp['recordId']
  and extraction.get('parentRecordId')==bp['id'] and extraction.get('subjects')==subjects
  and extraction.get('contacts')==[] and extraction.get('confidenceCalculated') is False
  and all(extraction.get(k)=='NOT_RUN' for k in ('detailsStatus','contactsStatus','attachmentsStatus')),'STORED_EXTRACTION')
 row=extraction.get('structuredRow')
 check(isinstance(row,dict) and row.get('ruleVersion')=='official-structured-primary-fields-v1'
  and row.get('rowSelector')=='$[0]'
  and all(row.get(k)==recipe[k] for k in ('idField','addressFields','unitField')),'STORED_ROW_PROOF')
 captured=row.get('capturedSource')
 check(isinstance(captured,dict) and set(captured)=={'id','version'},'STORED_ROW_PROOF')
 historical_source=None
 if captured!=dict(id=source['id'],version=source['version']):
  historical=[s for s in registry['sources'] if s.get('id')==captured['id'] and s.get('version')==captured['version']]
  check(len(historical)==1 and historical[0].get('key')==source['key'] and captured['version']<source['version']
   and historical[0].get('endpoint')==source['endpoint'] and historical[0].get('permissionUrl')==source['permissionUrl']
   and historical[0].get('permission')=='PUBLIC_READ' and historical[0].get('status') in ('VERIFIED','ACTIVE'),
   'STORED_ROW_PROOF')
  historical_source=historical[0]
 if not subjects:check(row.get('mappedFieldsOutcome')=='EMPTY_MAPPED_FIELDS','STORED_EMPTY_FIELD_PROOF')
 ids=set();keys=set()
 for receipt in receipts:
  check(isinstance(receipt,dict) and pid(receipt.get('id')) and receipt['id'] not in ids
   and isinstance(receipt.get('search_key'),str) and receipt['search_key'].endswith(':PRIMARY')
   and receipt['search_key'] not in keys and receipt.get('lead_id')==lead['id']
   and receipt.get('source_id')==source['id'] and receipt.get('evidence_record_id')==stored['id']
   and receipt.get('result_count')==len(subjects) and type(receipt.get('result_count')) is int
   and receipt.get('outcome')==('FOUND' if subjects else 'NOT_FOUND')
   and receipt.get('actor_key')==stored['actor_key'] and isinstance(receipt.get('notes'),str)
   and re.fullmatch('PRIMARY_ARCHIVE_V1:sha256:[a-f0-9]{64}',receipt['notes']),'STORED_RECEIPT')
  checked_at=instant(receipt.get('checked_at'))
  check(stored_observed<=checked_at<=checked,'RECEIPT_OBSERVATION')
  ids.add(receipt['id']);keys.add(receipt['search_key'])
 if historical_source is not None:
  if archive_history is None:
   return dict(outcome='EXISTING_ARCHIVE_PENDING',archiveCommitted=False,reason='HISTORICAL_CAPTURE_VERSION_REPLAY_REQUIRED')
  check(isinstance(archive_history,dict) and set(archive_history)=={'manifest','archiveSource'},'HISTORICAL_MANIFEST')
  check_appended_archive(archive_history,run_manifest,run_result,source,historical_source,stored,lead,receipts)
 return dict(archiveCommitted=True,fingerprint=replay['fingerprint'],rule=RULE,
  storedRawRecordId=stored['id'],storedObservedAt=stored['observed_at'],boundSearchReceiptIds=sorted(ids))


def check_appended_archive(history,run_manifest,run_result,source,historical_source,stored,lead,receipts):
 """Project actual stored rows into the established append-version verifier."""
 from structured_primary_archive import receipt_from_readback

 manifest=history['manifest'];archive_source=history['archiveSource']
 check(isinstance(manifest,dict) and manifest.get('sourceMode','APPEND_REVIEWED_VERSION')=='APPEND_REVIEWED_VERSION',
       'HISTORICAL_MANIFEST')
 check(isinstance(archive_source,dict) and all(archive_source.get(k)==source.get(k) for k in (
       'id','key','version','kind','endpoint','status','permissionUrl','configurationHash')),'HISTORICAL_SOURCE')
 originals=[record for record in manifest.get('records',[]) if record.get('kind')=='ORIGINAL']
 archived_source=manifest.get('source',{})
 check(len(originals)==1 and archived_source.get('id')==historical_source['id']
       and archived_source.get('version')==historical_source['version']
       and archived_source.get('configurationHash')==historical_source.get('configurationHash')
       and originals[0].get('url')==stored['source_url']
       and originals[0].get('recordId')==stored['source_record_id'], 'HISTORICAL_MANIFEST')
 receipt_key=str(manifest.get('intentKey'))+':PRIMARY'
 matching=[receipt for receipt in receipts if receipt['search_key']==receipt_key]
 check(len(matching)==1,'HISTORICAL_RECEIPT')
 receipt=matching[0]
 extraction=stored['raw_payload']['primaryExtraction']
 row=extraction['structuredRow']
 readback=dict(projectRef=PROJECT_REF, sourceConfigurationHash=historical_source['configurationHash'],
    archiveSource=archive_source,
    parents=[dict(leadId=lead['id'],parentRecordId=lead['parentRecordId'],rawHash=lead['parentRecordHash'])],
    originals=[dict(leadId=receipt['lead_id'],sourceId=stored['source_id'],rawRecordId=stored['id'],
        receiptKey=receipt['search_key'],receiptNotesHash=digest(receipt['notes'].encode()),
        resultCount=receipt['result_count'],outcome=receipt['outcome'],actorKey=stored['actor_key'],
        rawHash=stored['raw_hash'],parentRecordId=str(extraction['parentRecordId']),
        capturedSource=row['capturedSource'],rowSelector=row['rowSelector'], observedAt=stored['observed_at'],
        subjects=len(extraction['subjects']),contacts=len(extraction['contacts']),hashValid=True,
        **{k:extraction[k] for k in ('detailsStatus','contactsStatus','attachmentsStatus','confidenceCalculated')})])
 confirmation=receipt_from_readback(manifest,run_result,readback,run_manifest=run_manifest)
 check(confirmation==dict(archiveCommitted=True,fingerprint=run_result['fingerprint']),'HISTORICAL_RECEIPT')
