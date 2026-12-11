"""Two bounded ordinary GETs, exact archived Chicago records only; no DB write."""
import sys,json,os
from pathlib import Path
from urllib.parse import urlencode
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
from primary_source_rows import parse_source_row,CHICAGO
root=Path('private/discovery-contact-review-20261205');out=root/'chicago-primary-read-20261211'
targets=json.loads((root/'task150-primary-source-backfill-20261209/targets.private.json').read_text())['rows'][0]['targets']
targets=[t for t in targets if t['sourceKey']==CHICAGO]
assert targets and len(targets)<=3
endpoint='https://data.cityofchicago.org/resource/ydr8-5enu.json'
fields=['permit_','street_number','street_direction','street_name','application_start_date','issue_date']
for i in range(1,16):fields += ['contact_'+str(i)+'_type','contact_'+str(i)+'_name']
ids=[t['recordId'] for t in targets]
assert all(isinstance(i,str) and i.isdigit() for i in ids)
url=endpoint+'?'+urlencode({'$select':','.join(fields),'$where':'permit_ in ('+','.join("'"+i+"'" for i in ids)+')','$order':'permit_ ASC','$limit':str(len(ids)+1)})
report={'sourceId':312,'sourceVersion':2,'recordIds':ids,'leadIds':[t['leadId'] for t in targets],'cloudWrites':0,'contactDetails':'NOT_RUN','attachments':'NOT_RUN','publicationStage':'ISSUED_DATASET_NO_PENDING_COVERAGE'}
t=PublicReadTransport(out,request_limit=2)
try:
 t.prepare(endpoint)
 r=t.read(url);t.capture({**r,'url':url,'kind':'EXACT_ARCHIVED_PRIMARY_FIELDS','method':'GET','sourceId':312,'sourceVersion':2})
 if r['status']!=200:raise ValueError('ORIGINAL_FIELDS_HTTP_NOT_200')
 rows=json.loads(r['body'])
 assert isinstance(rows,list) and len(rows)==len(ids) and {x['permit_'] for x in rows}==set(ids)
 parsed=[parse_source_row(CHICAGO,row) for row in rows]
 private=out/'parsed.private.json'
 with os.fdopen(os.open(private,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(parsed,f)
 report.update(outcome='COMPLETE',httpStatus=200,rowCount=len(rows),rawHash=t.manifest[-1]['rawHash'],observedAt=r['observedAt'],subjects=sum(len(x['subjects']) for x in parsed),contactChannels=sum(bool(s['phone'])+bool(s['email']) for x in parsed for s in x['subjects']))
except Exception as e:
 report.update(outcome='STOPPED',errorClass=type(e).__name__)
 import urllib.error
 if isinstance(e,urllib.error.URLError):report['transportCauseType']=type(e.reason).__name__
report['requests']=t.requests
p=Path('.scratch/discovery-task-150/chicago-primary-read-20261211.json')
with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(report,f,indent=2)
print(json.dumps(report))
raise SystemExit(0 if report.get('outcome')=='COMPLETE' else 2)
