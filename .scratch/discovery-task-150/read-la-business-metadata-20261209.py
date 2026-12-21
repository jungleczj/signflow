from pathlib import Path
import sys,json
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
p=Path('private/discovery-contact-review-20261205/task150-la-business-registry-20261209')
t=PublicReadTransport(p,request_limit=3);url='https://data.lacity.org/resource/6rrh-rzua.json';out={'source':'LA_OFFICIAL_BUSINESS_REGISTRY','cloudWrites':0}
try:
 t.prepare(url);m='https://data.lacity.org/api/views/6rrh-rzua.json';r=t.read(m);t.capture({**r,'url':m,'kind':'SOURCE_METADATA'})
 if r['status']!=200:raise RuntimeError('METADATA_HTTP_'+str(r['status']))
 data=json.loads(r['body']);names=[c['fieldName'] for c in data['columns']]
 assert set(['location_account','business_name','dba_name','street_address','city','zip_code','location_start_date','primary_naics'])<=set(names)
 out.update(status=200,licenseId=data.get('licenseId'),rowsUpdatedAt=data.get('rowsUpdatedAt'),columnNames=names)
 sample=url+'?$select=street_address,city,zip_code&$limit=5';r=t.read(sample);t.capture({**r,'url':sample,'kind':'ADDRESS_FORMAT_CONTROL'})
 if r['status']!=200:raise RuntimeError('ADDRESS_CONTROL_HTTP_'+str(r['status']))
 rows=json.loads(r['body']);assert isinstance(rows,list) and len(rows)<=5
 out.update(addressControlRows=len(rows),leadingZeroHouseObserved=any(str(v.get('street_address','')).startswith('0') for v in rows))
except Exception as e:out.update(outcome='STOPPED',reason=str(e) if isinstance(e,RuntimeError) else type(e).__name__)
out['requests']=t.requests
Path('.scratch/discovery-task-150/la-business-metadata-20261209.json').write_text(json.dumps(out,indent=2));print(json.dumps(out))
