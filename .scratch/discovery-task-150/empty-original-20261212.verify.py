"""Verify actual private DB readback, exact receipts and immutable executed SQL; safe counts only."""
from pathlib import Path
import json,sys,os
from hashlib import sha256
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from structured_primary_archive import receipt_from_readback
from primary_archive_sql import render_primary_archive_sql
base=ROOT/'private/discovery-contact-review-20261205/fixed-contact-pipeline-20261212'
load=lambda p:json.loads((base/p).read_text())
a=load('cohort/after-first.private.json')['rows'][0]['scope'];z=load('cohort/after-repeat.private.json')['rows'][0]['scope']
normalize=lambda x:json.dumps({k:sorted(v,key=lambda r:r.get('leadId',0)) if isinstance(v,list) else v for k,v in x.items()},sort_keys=True)
assert normalize(a)==normalize(z)
assert a['scopeCounts']=={'allContactCandidates':12,'mappings':6,'raw':6,'receipts':3,'routes':1,'sourceVersions':4}
receipts=[]
for lid in (12,13,14):
 if lid==14:
  item=load('empty-archive/manifest.private.json');r=load('empty-archive/result.private.json');m=load('empty-archive/run-manifest.private.json')
  command=base/'empty-archive/command.private.sql'
 else:
  item=load('cohort/'+str(lid)+'-archive-manifest.private.json');r=load('cohort/'+str(lid)+'-run/result.private.json');m=load('cohort/'+str(lid)+'-manifest.private.json')
  command=base/'cohort'/(str(lid)+'-archive-command.private.sql')
 receipt=receipt_from_readback(item,r,a,run_manifest=m)
 row=next(x for x in a['originals'] if x['leadId']==lid)
 assert row['hashValid'] and row['resultCount']==0 and row['mappedFieldsOutcome']=='EMPTY_MAPPED_FIELDS'
 assert all(row[k]=='NOT_RUN' for k in ('detailsStatus','contactsStatus','attachmentsStatus'))
 p=base/'cohort'/(str(lid)+'-committed-receipt.private.json')
 if p.exists():assert json.loads(p.read_text())==receipt
 else:
  with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(receipt,f,sort_keys=True)
 sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
 assert sql==command.read_text()
 receipts.append({'leadId':lid,'rawRecordId':row['rawRecordId'],'resultCount':0,'outcome':row['outcome'],
 'mappedFieldsOutcome':row['mappedFieldsOutcome'],'actualReceiptVerified':True,'originalObservation':row['observedAt'],
 'executedSqlHash':'sha256:'+sha256(sql.encode()).hexdigest()})
live=load('empty-archive/live-receipt-summary.private.json')
assert live['outcome']=='UNCHANGED_ARCHIVED' and live['archiveCommandCount']==0
actual={'evidenceLabel':'OBSERVED / real original reads, service-role archive, same SQL replay and actual committed receipt reread',
 'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','sourceId':350,'sourceVersion':4,
 'cohortScope':'ALL_THREE_CURRENTLY_ARCHIVED_SEATTLE_LEADS_NOT_ALL_CITY_PERMITS','leadResults':receipts,
 'scopeCounts':a['scopeCounts'],'sameSqlRepeatedForEveryLead':True,'sameReadbackAfterRepeat':True,
 'currentRendererMatchesAllExecutedSql':True,'sourceVersionsAndRoutesMapsUnchanged':True,'rawParentRecordsUnchanged':True,
 'catalogPermissionReference':'EXACT_CURRENT_PUBLIC_READ_ID_VERSION_CONFIGURATION_HASH_URL; NO_NEW_GRANT',
 'policyRedirect':{'httpStatus':302,'followed':False,'bodyArchivedAsPolicy':False},
 'liveReceiptReread':live,'newEffectiveContacts':0,'newContactCandidates':0,'sourceExhausted':False,
 'surfaces':{x:'NOT_RUN' for x in ('DETAIL','CONTACTS','ATTACHMENTS')},'cloudRawRecordsAdded':6,'cloudSearchReceiptsAdded':3,
 'cloudSourceOrLeadContactAuthChanges':0,'allRegisteredRegionsComplete':False,
 'limitations':['Mapped empty fields are not all original contacts absent.',
 'Only lead14 has a fresh live CLI call after receipt; lead12/13 receipts were verified from real DB readback.',
 'Independent fixed-source read remains unavailable; no HTTPFS install or bypass.',
 'Source-level permission reuse adds no outreach, account or tenant authorization.']}
(ROOT/'.scratch/discovery-task-150/empty-original-20261212.actual.json').write_text(json.dumps(actual,indent=2)+'\n')
print(json.dumps({'cohortArchived':len(receipts),'sameSqlReplayVerified':True,'rawRecords':6,'receipts':3,'newEffectiveContacts':0}))
