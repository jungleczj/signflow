"""Bounded normal public original-field read for already archived NYC application IDs."""
import sys,json,os
from pathlib import Path
from urllib.parse import urlencode
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
base=Path('private/discovery-contact-review-20261205/nyc-new-original-fields-20261211')
endpoint='https://data.cityofnewyork.us/resource/w9ak-ipjd.json'
fields=('job_filing_number','house_no','street_name','borough','bin','block','lot','work_on_floor','apt_condo_no_s','applicant_business_name','applicant_first_name','applicant_last_name','applicant_license','applicant_professional_title','applicants_middle_initial','filing_representative_business_name','filing_representative_first_name','filing_representative_last_name','filing_representative_middle_initial','owner_first_name','owner_last_name','owner_s_business_name','owner_type')
expected={'M01477332-I1','Q01489860-I1'}
query=endpoint+'?'+urlencode({'$select':','.join(fields),'$where':"job_filing_number in ('M01477332-I1','Q01489860-I1')",'$order':'job_filing_number ASC','$limit':'2'})
transport=PublicReadTransport(base,request_limit=2)
report={'sourceId':331,'sourceVersion':3,'regionId':65,'leadIds':[39,40],'method':'GET','contactAbsenceEstablished':False,'detailsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN','cloudWrites':0}
try:
 transport.prepare(endpoint)
 response=transport.read(query)
 transport.capture({**response,'url':query,'kind':'ORIGINAL_FIELDS','method':'GET','sourceId':331,'sourceVersion':3,'recordIds':sorted(expected)})
 if response['status']!=200:raise ValueError('ORIGINAL_FIELDS_HTTP_NOT_200')
 rows=json.loads(response['body'])
 if not isinstance(rows,list) or len(rows)!=2 or {x.get('job_filing_number') for x in rows}!=expected:raise ValueError('ORIGINAL_FIELDS_ID_BINDING')
 report.update(outcome='COMPLETE',httpStatus=200,rowCount=len(rows),originalFields=list(fields),observedAt=response['observedAt'],rawHash=transport.manifest[-1]['rawHash'])
except Exception as e:
 report.update(outcome='STOPPED',reason=type(e).__name__)
report['requests']=transport.requests
out=Path('.scratch/discovery-task-150/nyc-new-original-fields-20261211.read.json')
with os.fdopen(os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(report,f,indent=2)
print(json.dumps({k:v for k,v in report.items() if k not in ('originalFields',)}))
raise SystemExit(0 if report.get('outcome')=='COMPLETE' else 2)
