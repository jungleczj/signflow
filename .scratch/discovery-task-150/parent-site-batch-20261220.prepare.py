"""Current DB -> byte-proven original site manifests; private original stays unchanged."""
from pathlib import Path
import sys,json,os,base64
from collections import Counter
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_parent_site import derive_parent_site
from primary_batch_plan import plan_primary_batch,write_private_plan
from primary_backfill import normalize
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=json.loads((D/'registered-current-1220.private.json').read_bytes())['rows'][0]['registry']
scope=json.loads((D/'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
latest={}
for s in registry['sources']:
 if s['key'] not in latest or latest[s['key']]['version']<s['version']:latest[s['key']]=s
assert registry['projectRef']==scope['projectRef']=='cqgahycxekkmjgowwldo'
targets=[];proofs=[]
for item in scope['leads']:
 l,p=item['lead'],item['parent'];s=latest[item['parentSourceKey']]
 assert l['renovation_record_id']==p['id']
 b=dict(sourceId=s['id'],sourceVersion=s['version'],leadId=l['id'],leadKey=l['lead_key'],regionKey=item['regionKey'],
  renovationRecordId=p['id'],parentRecord=dict(id=p['id'],recordId=p['source_record_id'],sourceId=p['source_id'],
   sourceKey=item['parentSourceKey'],sourceVersion=item['parentSourceVersion'],rawHash=p['raw_hash'],address=p['address'],unit=p['unit']),
  addressNeedle=p['address'],unitNeedle=p['unit'])
 if p['address'] is None:
  proof=derive_parent_site(registry,p)
  assert normalize(l['address']) in {normalize(a) for a in proof['addressVariants']} and l['unit']==proof['unit']
  b.update(addressNeedle=l['address'],originalSiteProof=dict(parent=p,proof=proof))
  proofs.append(dict(leadId=l['id'],sourceId=s['id'],parentRecordId=p['id'],rowSelector=proof['rowSelector'],
   parentAddressStillNull=True,originalSiteBound=True,unitState=proof['unitState']))
 if s['configuration'].get('primaryContactRecipe',{}).get('kind')=='FARGO_PERMIT':
  raw=base64.b64decode(p['raw_payload']['body'],validate=True);assert _hash(raw)==p['raw_hash']
  b['fargoReport']=dict(bodyBase64=p['raw_payload']['body'],rawHash=p['raw_hash'],url=p['source_url'],status=200,
   sourceId=p['source_id'],sourceVersion=item['parentSourceVersion'],archiveRecordId=p['id'],observedAt=p['observed_at'])
 targets.append(b)
os.umask(0o077)
plan=plan_primary_batch(registry,targets,project_ref=scope['projectRef'],organization=scope['organization'],
 actor='system:task150:parent-site:20261220')
directory=D/'parent-site-plan-1220'
if '--verify-existing' in sys.argv:
 assert json.loads((directory/'plan.private.json').read_bytes())==plan
 summary=dict(counts=plan['counts'],inputTargets=plan['inputTargets'],finalReplayEqual=True)
else:summary=write_private_plan(plan,directory)
summary.update(proofs=proofs,readySources=dict(Counter(str(i['sourceId']) for i in plan['entries'] if i['action']=='READY_MANIFEST')),
 registryHash=_hash((D/'registered-current-1220.private.json').read_bytes()),
 scopeHash=_hash((D/'primary-batch-scope-1220.private.json').read_bytes()),cloudWrites=0)
print(json.dumps(summary,sort_keys=True))
