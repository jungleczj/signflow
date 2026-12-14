"""Actual three exact NYC originals -> reviewed bounded archival inputs."""
from pathlib import Path
from hashlib import sha256
import json,sys,os,base64
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from structured_primary_archive import build_archive_manifest
from primary_archive_sql import render_primary_archive_sql
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
plan=json.loads((D/'primary-batch-plan-1214/plan.private.json').read_bytes())
scope=json.loads((D/'primary-batch-scope-1214.private.json').read_bytes())['rows'][0]['scope']
registry=json.loads((D/'registered-current-1214-v2.private.json').read_bytes())['rows'][0]['registry']
summaries=[];os.umask(0o077)
for index,entry in enumerate(plan['entries']):
 if entry['action']!='READY_MANIFEST' or entry['sourceId']!=345:continue
 m=entry['manifest'];b=m['binding'];s=next(i for i in registry['sources'] if i['id']==b['sourceId'])
 db=next(i for i in scope['leads'] if i['lead']['id']==b['leadId']);l,p=db['lead'],db['parent']
 assert l['address']==p['address']==b['addressNeedle'] and l['unit']==p['unit']==b.get('unitNeedle')
 assert l['renovation_record_id']==p['id']==b['renovationRecordId']
 captures=D/'primary-batch-actual-1214'/f'entry-{index+1:04d}';result=json.loads((captures/'result.private.json').read_bytes())
 command,=result['archiveCommands'];raw=(captures/command['captureReceipt']['rawFile']).read_bytes()
 captured=[json.loads(i.read_bytes()) for i in captures.glob('capture-*.json')]
 robot,=[i for i in captured if i.get('kind')=='ROBOTS']
 robot_body=(captures/robot['rawFile']).read_bytes();assert _hash(robot_body)==robot['rawHash']
 permissions=[dict(kind='ROBOTS',recordId=f'task150:primary-batch:20261214:robots:{l["id"]}',url=robot['url'],
  httpStatus=robot['status'],observedAt=robot['observedAt'],rawHash=robot['rawHash'],bodyBase64=base64.b64encode(robot_body).decode())]
 def project(table,keys,order):
  return sorted([{k:v[k] for k in keys} for v in registry[table] if v['sourceId']==s['id']
   and (table!='routes' or v['purpose'] in ('DISCOVER','SIGN_EXCLUSION'))],key=lambda x:x[order])
 pf=dict(projectRef=registry['projectRef'],source={**{k:s[k] for k in ('id','key','version','endpoint','status','permissionUrl','configurationHash')},
  'permissionStatus':s['permission'],'primaryRecipe':s['configuration']['primaryContactRecipe'],'latest':True},
  lead=dict(id=l['id'],key=l['lead_key'],parentRecordId=p['id'],parentRecordHash=p['raw_hash'],parentSourceRecordId=p['source_record_id'],
   address=l['address'],unit=l['unit'],regionId=l['region_id'],regionKey=db['regionKey']),
  discoveryCopy=dict(regionId=l['region_id'],routes=project('routes',('regionId','purpose','priority','coverageScope'),'purpose'),
   fieldMappings=project('fieldMappings',('sourceField','canonicalField','dataType','semantics'),'sourceField')))
 item=build_archive_manifest(m,result,original_body=raw,preflight=pf,permission_records=permissions,
  intent_key=f'task150:primary-batch:20261214:lead{l["id"]}')
 sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
 assert item['sourceMode']=='REUSE_CURRENT_VERSION' and not item['tuples']
 prefix=f'primary-batch-{l["id"]}-1214'
 for suffix,value in [('plan.private.json',json.dumps(item,sort_keys=True).encode()),('reviewed.sql',sql.encode())]:
  path=D/(prefix+'.'+suffix)
  if path.exists():assert path.read_bytes()==value
  else:
   with os.fdopen(os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'wb') as f:f.write(value)
 summaries.append(dict(leadId=l['id'],parentRecordId=p['id'],sourceId=s['id'],sourceVersion=s['version'],
  sourceMode=item['sourceMode'],planned=dict(rawRecords=2,subjects=result['originalSubjectCount'],newContactChannels=0,searchReceipts=1),
  sqlHash=_hash(sql.encode()),originalHash=_hash(raw),actor=item['actorKey'],idempotencyKey=item['intentKey']))
print(json.dumps(dict(projectRef=registry['projectRef'],organization=scope['organization'],items=summaries,cloudWrites=0),sort_keys=True))
