"""Bind existing Seattle research leads to the common DB recipe CLI; no DB writes."""
from pathlib import Path
from copy import deepcopy
import json,os,subprocess,sys
ROOT=Path(__file__).resolve().parents[2]
b=ROOT/'private/discovery-contact-review-20261205/fixed-contact-pipeline-20261212'
d=json.loads((b/'all-seattle-preflight.private.json').read_text())['rows'][0]['metadata']
assert d['projectRef']=='cqgahycxekkmjgowwldo'
s=max((s for s in d['sources'] if s['key']=='WA-SEATTLE-BUILDING-PERMITS'),key=lambda x:x['version'])
assert s['id']==350 and s['version']==4
out=b/'cohort';out.mkdir(mode=0o700,exist_ok=False);rows=[]
for l in sorted(d['leads'],key=lambda l:l['id']):
 if l['id']==14:continue  # Actual archive receipt and fresh CLI already verified separately.
 assert l['regionKey']=='US:WA:CITY:SEATTLE' and l['rawSourceKey']==s['key']
 manifest={'projectRef':d['projectRef'],'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
 'registry':{k:deepcopy(d[k]) for k in ('sources','regions','routes')},
 'binding':{'sourceId':s['id'],'sourceVersion':s['version'],'leadId':l['id'],'leadKey':l['key'],'regionKey':l['regionKey'],
 'renovationRecordId':l['renovationRecordId'],'parentRecord':{'id':l['renovationRecordId'],'recordId':l['sourceRecordId']},
 'recordNeedle':l['sourceRecordId'],'addressNeedle':l['address'],'unitNeedle':l['unit'],
 'actorKey':'system:task150-seattle-primary-20261212'}}
 p=out/(str(l['id'])+'-manifest.private.json')
 with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(manifest,f,sort_keys=True)
 with os.fdopen(os.open(out/(str(l['id'])+'-summary.private.json'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stdout,\
      os.fdopen(os.open(out/(str(l['id'])+'-stderr.private.log'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stderr:
  r=subprocess.run([sys.executable,str(ROOT/'scripts/contacts/run_primary_contacts.py'),'--manifest',str(p),
   '--raw-directory',str(out/(str(l['id'])+'-run'))],stdout=stdout,stderr=stderr,timeout=60)
 result_path=out/(str(l['id'])+'-run/result.private.json')
 if result_path.exists():
  result=json.loads(result_path.read_text());rows.append({'leadId':l['id'],'exit':r.returncode,'outcome':result['outcome'],
   'requests':result['transportRequests'],'subjects':result['originalSubjectCount'],'contacts':result['originalContactCount'],
   'surfaces':result['surfaces']})
 else:rows.append({'leadId':l['id'],'exit':r.returncode,'outcome':'FAILED_BEFORE_RESULT'})
print(json.dumps({'mode':'ACTUAL_COMMON_CLI','results':rows,'cloudWrites':0}))
