"""Confirm actual DB archives before giving six current original runs receipts."""
from pathlib import Path
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_existing_receipt import receipt_from_existing_original
from primary_structured_runner import run_primary_rows
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
db=json.loads((D/'parent-site-existing-after-1220.private.json').read_bytes())['rows'][0]['snapshot']
scope=json.loads((D/'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
plan=json.loads((D/'parent-site-plan-1220/plan.private.json').read_bytes());summaries=[]
out=D/'parent-site-existing-replay-1220-v3';out.mkdir(mode=0o700,exist_ok=False);os.umask(0o077)
for i,e in enumerate(plan['entries']):
 if e['action']!='READY_MANIFEST' or not e['manifest']['binding'].get('originalSiteProof'):continue
 m=e['manifest'];b=m['binding'];s=next(x for x in m['registry']['sources'] if x['id']==b['sourceId'])
 saved=next(x for x in scope['leads'] if x['lead']['id']==b['leadId']);l,p=saved['lead'],saved['parent']
 source=D/'parent-site-actual-1220'/f'entry-{i+1:04d}';result=json.loads((source/'result.private.json').read_bytes())
 command,=result['archiveCommands'];body=(source/command['captureReceipt']['rawFile']).read_bytes()
 assert _hash(body)==command['rawHash']
 archived=[x for x in db['originals'] if x['leadId']==l['id']];assert len(archived)==1
 snapshot=dict(projectRef=db['projectRef'],organization=db['organization'],observedAt=db['observedAt'],source=dict(s,latest=True),
  lead=dict(id=l['id'],key=l['lead_key'],regionKey=saved['regionKey'],parentRecordId=p['id'],parentRecordHash=p['raw_hash'],
   parentSourceRecordId=p['source_record_id'],address=l['address'],unit=l['unit']),
  parent=p,originals=[archived[0]['record']],receipts=archived[0]['receipts'])
 receipt=receipt_from_existing_original(m,result,original_body=body,snapshot=snapshot)
 if not receipt['archiveCommitted']:
  assert receipt['outcome']=='EXISTING_ARCHIVE_PENDING' and 'fingerprint' not in receipt
  summaries.append(dict(leadId=l['id'],outcome=receipt['outcome'],reason=receipt['reason'],cloudWrites=0))
  continue
 assert receipt['archiveCommitted'] and receipt['fingerprint']==result['fingerprint']
 meta=command['record'];response={k:meta[k] for k in ('url','status','contentType','observedAt')};response['body']=body
 repeated=run_primary_rows(s,b,transport=lambda *a,**kw:response,capture=lambda x:command['captureReceipt'],receipt=receipt)
 assert repeated['outcome']=='UNCHANGED_ARCHIVED' and not repeated['archiveCommands']
 with os.fdopen(os.open(out/f'lead-{l["id"]}.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as h:
  json.dump(dict(receipt=receipt,snapshot=snapshot,result=repeated),h)
 summaries.append(dict(leadId=l['id'],storedRawRecordId=receipt['storedRawRecordId'],outcome=repeated['outcome'],
  archiveCommands=0,subjects=repeated['originalSubjectCount'],contacts=repeated['originalContactCount'],surfaceStatus=repeated['surfaceStatus']))
assert len(summaries)==6
print(json.dumps(dict(results=summaries,cloudWrites=0,networkRequestsInReplay=0,parentAddressesUnchanged=True),sort_keys=True))
