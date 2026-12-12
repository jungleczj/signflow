"""PRIVATE cohort replay through the common archive adapter; no network/SQL execution."""
from pathlib import Path
from copy import deepcopy
import base64,json,os,sys
from hashlib import sha256
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_structured_runner import run_primary_rows,primary_row_request
from structured_primary_archive import build_archive_manifest
from primary_archive_sql import render_primary_archive_sql
base=ROOT/'private/discovery-contact-review-20261205/fixed-contact-pipeline-20261212'
d=json.loads((base/'all-seattle-preflight.private.json').read_text())['rows'][0]['metadata'];out=base/'cohort';plans=[]
s=next(s for s in d['sources'] if s['id']==350)
for l in sorted(d['leads'],key=lambda l:l['id']):
 if l['id']==14:continue
 m=json.loads((out/(str(l['id'])+'-manifest.private.json')).read_text());b=m['binding'];b['url']=primary_row_request(s,b)
 capture_dir=out/(str(l['id'])+'-run');r=json.loads((capture_dir/'result.private.json').read_text())
 assert r['outcome']=='READY_TO_ARCHIVE' and len(r['archiveCommands'])==1
 command=r['archiveCommands'][0];raw=(capture_dir/command['captureReceipt']['rawFile']).read_bytes()
 robots=[json.loads(p.read_text()) for p in capture_dir.glob('capture-*.json')]
 robot=next(x for x in robots if x.get('kind')=='ROBOTS');robot_body=(capture_dir/robot['rawFile']).read_bytes()
 permissions=[{'kind':'ROBOTS','recordId':'task150:seattle:robots:20261212:lead'+str(l['id']),
 'url':robot['url'],'httpStatus':robot['status'],'observedAt':robot['observedAt'],'rawHash':robot['rawHash'],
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
 item=build_archive_manifest(m,r,original_body=raw,preflight=pf,permission_records=permissions,
 intent_key='task150:seattle-empty-primary:20261212:lead'+str(l['id']))
 sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
 for name,body in [(str(l['id'])+'-archive-manifest.private.json',json.dumps(item,sort_keys=True)),
                   (str(l['id'])+'-archive-command.private.sql',sql)]:
  with os.fdopen(os.open(out/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(body)
 plans.append({'leadId':l['id'],'sourceId':350,'sourceVersion':4,'subjects':r['originalSubjectCount'],
 'contacts':r['originalContactCount'],'scope':'MAPPED_ORIGINAL_FIELDS_ONLY','rawRecords':2,'receipts':1,
 'actor':item['actorKey'],'idempotency':item['intentKey'],'sqlHash':'sha256:'+sha256(sql.encode()).hexdigest()})
(ROOT/'.scratch/discovery-task-150/seattle-primary-cohort-20261212.cloud-plan.json').write_text(json.dumps({'projectRef':d['projectRef'],
 'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','plans':plans,'sourceChanges':0,'newContacts':0,'status':'PREPARED_NOT_EXECUTED'},indent=2)+'\n')
print({'preparedLeads':[p['leadId'] for p in plans],'rawRecords':sum(p['rawRecords'] for p in plans),'receipts':len(plans),'contacts':0})
