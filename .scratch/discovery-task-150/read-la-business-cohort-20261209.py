from pathlib import Path
from urllib.parse import urlsplit,urlencode
import urllib.robotparser,json,re,sys,hashlib
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
prior=Path('private/discovery-contact-review-20261205/task150-la-business-registry-20261209');saved=json.loads((prior/'manifest.json').read_text());assert len(saved)==2 and all(r['status']==200 for r in saved)
meta=json.loads((prior/saved[-1]['rawFile']).read_bytes());fields=['location_account','business_name','dba_name','street_address','city','zip_code','naics','primary_naics_description','location_start_date','location_end_date']
assert set(fields)<=set(c['fieldName'] for c in meta['columns']) and meta['licenseId']=='CC0_10'
url='https://data.lacity.org/resource/6rrh-rzua.json';t=PublicReadTransport(Path('private/discovery-contact-review-20261205/task150-la-business-cohort-20261209'),request_limit=8);t.requests=2;t.origin=urlsplit(url)
rp=urllib.robotparser.RobotFileParser();rp.parse((prior/saved[0]['rawFile']).read_text().splitlines());assert rp.can_fetch('SignFlow-public-source-review',url);t.robots=rp
out={'priorRequests':2,'totalRequestCap':8,'metadataControlCorrected':'actual field is naics, not primary_naics; no metadata retry','cloudWrites':0}
try:
 sample=url+'?'+urlencode({'$select':'street_address,city,zip_code','$limit':5});r=t.read(sample);t.capture({**r,'url':sample,'kind':'ADDRESS_FORMAT_CONTROL'})
 if r['status']!=200:raise RuntimeError('SOURCE_HTTP_'+str(r['status']))
 control=json.loads(r['body']);assert isinstance(control,list) and len(control)<=5
 targets=json.loads(Path('private/discovery-contact-review-20261205/task150-la-identity-targets-v2-20261209.json').read_text())['rows'][0]['identity_targets']['targets'];assert len(targets)==17
 clauses=[]
 for target in targets:
  house=re.match(r'^\s*(\d+)\s+',target['address']);postcode=re.fullmatch(r'(\d{5})(?:-\d{4})?',target['postalCode']);assert house and postcode
  clauses.append("(street_address like '%"+str(int(house[1]))+" %' AND starts_with(zip_code,'"+postcode[1]+"'))")
 query=url+'?'+urlencode({'$select':','.join(fields),'$where':' OR '.join(sorted(set(clauses))),'$order':'location_account asc','$limit':1000});r=t.read(query);t.capture({**r,'url':query,'kind':'REGISTRY_COMMERCIAL_ADDRESS_BATCH','targetCount':17,'identityDateCutoff':None})
 if r['status']!=200:raise RuntimeError('SOURCE_HTTP_'+str(r['status']))
 rows=json.loads(r['body']);assert isinstance(rows,list) and len(rows)<1000
 ids=[r['location_account'] for r in rows];assert len(ids)==len(set(ids)) and ids==sorted(ids)
 out.update(outcome='COMPLETE_REGISTRY_BATCH_PENDING_STORE_REVIEW',recordCount=len(rows),targetCount=len(targets),requests=t.requests,licenseId=meta['licenseId'],sourceRowsUpdatedAt=meta.get('rowsUpdatedAt'),rawHash=t.manifest[-1]['rawHash'],phonesInSelectedFields=False,emailsInSelectedFields=False)
except Exception as e:out.update(outcome='STOPPED',reason=str(e) if isinstance(e,RuntimeError) else type(e).__name__,requests=t.requests)
Path('.scratch/discovery-task-150/la-business-cohort-20261209.json').write_text(json.dumps(out,indent=2));print(json.dumps(out))
