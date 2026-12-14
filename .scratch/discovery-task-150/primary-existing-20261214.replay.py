"""Real exact DB archived originals -> actual current runner repeat receipts."""
from pathlib import Path
from copy import deepcopy
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_existing_receipt import receipt_from_existing_original
from primary_structured_runner import run_primary_rows
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
existing=json.loads((D/'primary-existing-originals-1214.private.json').read_bytes())['rows'][0]['snapshot']
scope=json.loads((D/'primary-batch-scope-1214.private.json').read_bytes())['rows'][0]['scope']
plan=json.loads((D/'primary-batch-plan-1214/plan.private.json').read_bytes())
out=D/'primary-existing-replay-1214';out.mkdir(mode=0o700,exist_ok=False);summaries=[];os.umask(0o077)
for index,e in enumerate(plan['entries']):
 if e['action']!='READY_MANIFEST' or e['sourceId']!=345:continue
 m=e['manifest'];b=m['binding'];s=next(i for i in m['registry']['sources'] if i['id']==345)
 db=next(i for i in scope['leads'] if i['lead']['id']==b['leadId']);l,p=db['lead'],db['parent']
 current=D/'primary-batch-actual-1214'/f'entry-{index+1:04d}'
 result=json.loads((current/'result.private.json').read_bytes());cmd,=result['archiveCommands']
 body=(current/cmd['captureReceipt']['rawFile']).read_bytes();assert _hash(body)==cmd['rawHash']
 archived=[i for i in existing['originals'] if i['leadId']==l['id']];assert len(archived)==1
 snapshot=dict(projectRef=existing['projectRef'],organization=existing['organization'],observedAt=existing['capturedAt'],
  source=dict(s,latest=True),lead=dict(id=l['id'],key=l['lead_key'],regionKey=db['regionKey'],parentRecordId=p['id'],
    parentRecordHash=p['raw_hash'],parentSourceRecordId=p['source_record_id'],address=l['address'],unit=l['unit']),
  parent=p,originals=[archived[0]['record']],receipts=archived[0]['receipts'])
 receipt=receipt_from_existing_original(m,result,original_body=body,snapshot=snapshot)
 assert receipt['archiveCommitted'] and receipt['fingerprint']==result['fingerprint']
 record=cmd['record'];response={k:record[k] for k in ('url','status','contentType','observedAt')};response['body']=body
 repeated=run_primary_rows(s,b,transport=lambda *a,**kw:response,capture=lambda x:cmd['captureReceipt'],receipt=receipt)
 assert repeated['archiveCommitted'] and repeated['outcome']=='UNCHANGED_ARCHIVED' and not repeated['archiveCommands']
 value=dict(receipt=receipt,snapshot=snapshot,result=repeated)
 with os.fdopen(os.open(out/f'lead-{l["id"]}.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as h:json.dump(value,h)
 summaries.append(dict(leadId=l['id'],storedRawRecordId=receipt['storedRawRecordId'],outcome=repeated['outcome'],
  archiveCommitted=True,repeatArchiveCommands=len(repeated['archiveCommands']),originalSubjects=repeated['originalSubjectCount'],
  contacts=repeated['originalContactCount'],surfaceStatus=repeated['surfaceStatus'],cloudWrites=0))
print(json.dumps(dict(results=summaries,cloudWrites=0,networkRequestsInReplay=0,immutableOriginalsPreserved=True),sort_keys=True))
