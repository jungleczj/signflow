"""Two changed NYC originals, preserving every old parent/observation and source version."""
from pathlib import Path
import json,sys,base64,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from structured_primary_archive import build_archive_manifest
from primary_archive_sql import render_primary_archive_sql
from primary_batch_plan import verify_original_site
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
scope=json.loads((D/'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
reg=json.loads((D/'registered-current-1220.private.json').read_bytes())['rows'][0]['registry']
plan=json.loads((D/'parent-site-plan-1220/plan.private.json').read_bytes());summaries=[]
existing=json.loads((D/'parent-site-existing-1220.private.json').read_bytes())['rows'][0]['snapshot']
os.umask(0o077)
for i,e in enumerate(plan['entries']):
 if e['leadId'] not in (8,9):continue
 assert not any(x['leadId']==e['leadId'] for x in existing['originals'])
 m=e['manifest'];b=m['binding'];proof=verify_original_site(reg,b)
 s=next(s for s in reg['sources'] if s['id']==b['sourceId'])
 db=next(x for x in scope['leads'] if x['lead']['id']==b['leadId']);l,p=db['lead'],db['parent']
 assert p==b['originalSiteProof']['parent'] and l['address']==b['addressNeedle'] and l['unit']==b.get('unitNeedle')
 path=D/'parent-site-actual-1220'/f'entry-{i+1:04d}';r=json.loads((path/'result.private.json').read_bytes())
 command,=r['archiveCommands'];raw=(path/command['captureReceipt']['rawFile']).read_bytes()
 capture=[json.loads(x.read_bytes()) for x in path.glob('capture-*.json')];robot,=[x for x in capture if x.get('kind')=='ROBOTS']
 body=(path/robot['rawFile']).read_bytes();assert _hash(body)==robot['rawHash']
 permissions=[dict(kind='ROBOTS',recordId=f'task150:parent-site:20261220:robots:{l["id"]}',url=robot['url'],
  httpStatus=robot['status'],rawHash=robot['rawHash'],observedAt=robot['observedAt'],bodyBase64=base64.b64encode(body).decode())]
 def project(table,keys,order):return sorted([{k:x[k] for k in keys} for x in reg[table] if x['sourceId']==s['id']
   and (table!='routes' or x['purpose'] in ('DISCOVER','SIGN_EXCLUSION'))],key=lambda x:x[order])
 preflight=dict(projectRef=reg['projectRef'],source={**{k:s[k] for k in ('id','key','version','endpoint','status','permissionUrl','configurationHash')},
  'latest':True,'permissionStatus':s['permission'],'primaryRecipe':s['configuration']['primaryContactRecipe']},
  lead=dict(id=l['id'],key=l['lead_key'],parentRecordId=p['id'],parentRecordHash=p['raw_hash'],parentSourceRecordId=p['source_record_id'],
   address=l['address'],unit=l['unit'],regionId=l['region_id'],regionKey=db['regionKey']),
  discoveryCopy=dict(regionId=l['region_id'],routes=project('routes',('regionId','purpose','priority','coverageScope'),'purpose'),
   fieldMappings=project('fieldMappings',('sourceField','canonicalField','dataType','semantics'),'sourceField')))
 item=build_archive_manifest(m,r,original_body=raw,preflight=preflight,permission_records=permissions,
  intent_key=f'task150:parent-site:20261220:lead{l["id"]}')
 sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
 assert item['sourceMode']=='REUSE_CURRENT_VERSION' and not item['tuples'] and s['id']==345 and s['version']==4
 prefix=f'parent-site-{l["id"]}-1220'
 for suffix,value in [('plan.private.json',json.dumps(item,sort_keys=True).encode()),('reviewed.sql',sql.encode())]:
  target=D/(prefix+'.'+suffix)
  if target.exists():assert target.read_bytes()==value
  else:
   with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(value)
 summaries.append(dict(leadId=l['id'],sourceId=s['id'],sourceVersion=s['version'],parentRecordId=p['id'],
  parentAddressStillNull=True,originalSubjects=r['originalSubjectCount'],newContactChannels=0,
  proposedRawRecords=2,proposedSearches=1,actor=item['actorKey'],idempotencyKey=item['intentKey'],
  sqlHash=_hash(sql.encode()),originalHash=command['rawHash'],parentProofFingerprint=proof['fingerprint']))
print(json.dumps(dict(projectRef=scope['projectRef'],organization=scope['organization'],items=summaries,cloudWrites=0),sort_keys=True))
