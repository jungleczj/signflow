"""Export exact current DB parent bindings; never infer a missing original URL."""
from pathlib import Path
from hashlib import sha256
from collections import Counter
import json,sys,os,base64
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_batch_plan import plan_primary_batch,write_private_plan,normalize,document_identity
from primary_application_fields import Document,fields
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=json.loads((D/'registered-current-1214-v2.private.json').read_bytes())['rows'][0]['registry']
scope=json.loads((D/'primary-batch-scope-1214.private.json').read_bytes())['rows'][0]['scope']
docs=json.loads((D/'primary-batch-documents-1214.private.json').read_bytes())['rows'][0]['documents']
assert scope['projectRef']==registry['projectRef']=='cqgahycxekkmjgowwldo' and scope['count']==len(scope['leads'])==48
latest={}
for s in registry['sources']:
 if s['key'] not in latest or s['version']>latest[s['key']]['version']:latest[s['key']]=s
targets=[];supplementReview=0
for i in scope['leads']:
 l,p=i['lead'],i['parent'];s=latest[i['parentSourceKey']]
 assert l['renovation_record_id']==p['id']
 target=dict(sourceId=s['id'],sourceVersion=s['version'],leadId=l['id'],leadKey=l['lead_key'],regionKey=i['regionKey'],
  renovationRecordId=p['id'],parentRecord=dict(id=p['id'],recordId=p['source_record_id'],rawHash=p['raw_hash'],
   sourceId=p['source_id'],sourceVersion=i['parentSourceVersion'],sourceKey=i['parentSourceKey'],address=p['address'],unit=p['unit']),
  addressNeedle=p['address'],unitNeedle=p['unit'])
 if s['configuration'].get('primaryContactRecipe',{}).get('kind')=='FARGO_PERMIT':
  body=base64.b64decode(p['raw_payload']['body'],validate=True);assert _hash(body)==p['raw_hash']
  target['fargoReport']=dict(bodyBase64=p['raw_payload']['body'],rawHash=p['raw_hash'],url=p['source_url'],status=200,
   sourceId=p['source_id'],sourceVersion=i['parentSourceVersion'],archiveRecordId=p['id'],observedAt=p['observed_at'])
 related=[a for a in docs if a['leadId']==l['id']]
 if related:
  assert len(related)==1
  a=related[0];r=a['record'];body=base64.b64decode(r['raw_payload']['body'],validate=True);assert _hash(body)==r['raw_hash']
  saved=document_identity(body)
  if normalize(saved.get('location address',''))==normalize(p['address']):
   s=latest[a['sourceKey']];target.update(sourceId=s['id'],sourceVersion=s['version'],
    publishedDocument=dict(sourceId=r['source_id'],sourceVersion=a['sourceVersion'],recordId=r['source_record_id'],url=r['source_url'],
     rawHash=r['raw_hash'],observedAt=r['observed_at'],status=200,permission=r['permission_status'],bodyBase64=r['raw_payload']['body']))
  else:supplementReview+=1
 targets.append(target)
actor='system:task150:primary-batch:20261214'
os.umask(0o077)
plan=plan_primary_batch(registry,targets,project_ref=registry['projectRef'],organization=scope['organization'],actor=actor)
out=D/'primary-batch-plan-1214'
if '--verify-existing' in sys.argv:
 assert json.loads((out/'plan.private.json').read_bytes())==plan
 summary={k:plan[k] for k in ('rule','counts','inputTargets','duplicatesSkipped','allReady','networkRequests','cloudWrites','archiveCommitted')}
 summary['finalPlannerReplayEqual']=True
else:summary=write_private_plan(plan,out)
summary.update(snapshotHash=_hash((D/'primary-batch-scope-1214.private.json').read_bytes()),
 registryHash=_hash((D/'registered-current-1214-v2.private.json').read_bytes()),
 officialDocumentSiteReview=supplementReview,readySources=dict(Counter(str(i['sourceId']) for i in plan['entries'] if i['action']=='READY_MANIFEST')))
print(json.dumps(summary,sort_keys=True))
