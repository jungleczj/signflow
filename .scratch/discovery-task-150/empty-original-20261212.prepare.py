"""PRIVATE real-capture replay into bounded current-version archive; no network/SQL execution."""
from pathlib import Path
from copy import deepcopy
import base64,json,os,sys
from hashlib import sha256
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_structured_runner import run_primary_rows,primary_row_request
from structured_primary_archive import build_archive_manifest
from primary_archive_sql import render_primary_archive_sql
base=ROOT/'private/discovery-contact-review-20261205/fixed-contact-pipeline-20261212'
d=json.loads((base/'empty-preflight.private.json').read_text())['rows'][0]['metadata']
m=json.loads((base/'live-db-manifest.private.json').read_text());b=deepcopy(m['binding'])
s=next(s for s in d['sources'] if s['id']==350);l=next(l for l in d['leads'] if l['id']==14)
assert s['version']==4 and not any(x['key']==s['key'] and x['version']>s['version'] for x in d['sources'])
m['registry']['sources']=deepcopy(d['sources']);b['url']=primary_row_request(s,b);m['binding']=b
captures=base/'live-db-run';items=[(p,json.loads(p.read_text())) for p in captures.glob('capture-*.json')]
p,meta=next((p,v) for p,v in items if v.get('recordId','missing') is None and v.get('rowIndex')==0)
body=(captures/meta['rawFile']).read_bytes()
assert meta['sourceId']==s['id'] and meta['sourceVersion']==s['version'] and meta['url']==b['url']
cap={'captureCommitted':True,'rawHash':meta['rawHash'],'rawFile':meta['rawFile'],'metadataFile':p.name}
response={k:meta[k] for k in ('url','status','contentType','observedAt')};response['body']=body
r=run_primary_rows(s,b,transport=lambda *a,**k:response,capture=lambda e:cap)
assert r['outcome']=='READY_TO_ARCHIVE' and r['originalFieldsState']=='EMPTY_MAPPED_FIELDS' and r['originalSubjectCount']==0
_,robot=next((p,v) for p,v in items if v.get('kind')=='ROBOTS')
robot_body=(captures/robot['rawFile']).read_bytes()
permissions=[{'kind':'ROBOTS','recordId':'task150:seattle:robots:20261212','url':robot['url'],
 'httpStatus':robot['status'],'observedAt':robot['observedAt'],'rawHash':robot['rawHash'],
 'bodyBase64':base64.b64encode(robot_body).decode()}]
pf={'projectRef':d['projectRef'],'source':{k:s[k] for k in ('id','key','version','endpoint','status','permissionUrl','configurationHash')},
'lead':{'id':l['id'],'key':l['key'],'parentRecordId':l['renovationRecordId'],'parentRecordHash':l['rawHash'],
'parentSourceRecordId':l['sourceRecordId'],'address':l['address'],'unit':l['unit'],'regionId':l['regionId'],'regionKey':l['regionKey']},
'discoveryCopy':{'regionId':l['regionId'],
'routes':sorted([{k:x[k] for k in ('regionId','purpose','priority','coverageScope')} for x in d['routes']
 if x['sourceId']==s['id'] and x['purpose'] in ('DISCOVER','SIGN_EXCLUSION')],key=lambda x:x['purpose']),
'fieldMappings':sorted([{k:x[k] for k in ('sourceField','canonicalField','dataType','semantics')} for x in d['fieldMappings']
 if x['sourceId']==s['id']],key=lambda x:x['sourceField'])}}
pf['source'].update(permissionStatus=s['permission'],primaryRecipe=s['configuration']['primaryContactRecipe'],latest=True)
item=build_archive_manifest(m,r,original_body=body,preflight=pf,permission_records=permissions,
 intent_key='task150:seattle-empty-primary:20261212:lead14')
sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
out=base/'empty-archive';out.mkdir(mode=0o700,exist_ok=False)
for name,value in [('manifest.private.json',json.dumps(item,sort_keys=True)),('result.private.json',json.dumps(r,sort_keys=True)),
 ('run-manifest.private.json',json.dumps(m,sort_keys=True)),('command.private.sql',sql)]:
 with os.fdopen(os.open(out/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(value)
plan={'status':'PREPARED_NOT_EXECUTED','projectRef':d['projectRef'],'organization':item['organization'],
 'actor':item['actorKey'],'idempotency':item['intentKey'],'sourceId':350,'sourceVersion':4,'leadId':14,
 'scope':'EXACT_MAPPED_ORIGINAL_FIELDS_ONLY','expectedRawRecords':2,'expectedSearchReceipts':1,'expectedResultCount':0,
 'expectedOutcome':'NOT_FOUND','catalogPermissionReference':True,'sourceVersionChanges':0,'contactChanges':0,
 'originalObservationPreserved':True,'networkReadsInReplay':0,'sqlHash':'sha256:'+sha256(sql.encode()).hexdigest()}
(ROOT/'.scratch/discovery-task-150/empty-original-20261212.cloud-plan.json').write_text(json.dumps(plan,indent=2)+'\n')
print(plan)
