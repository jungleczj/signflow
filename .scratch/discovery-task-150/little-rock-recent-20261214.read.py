"""Read five latest map rows using field/schema and paging capabilities just read."""
from pathlib import Path
from urllib.parse import urlencode
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
P=D/'little-rock-current-layer';r=json.loads((P/'manifest.json').read_text())[-1];b=(P/r['rawFile']).read_bytes()
assert r['status']==200 and _hash(b)==r['rawHash']
x=json.loads(b);fields=['OBJECTID','PermitNumber','AppDate','PermitIssueDate','LastModifiedDate','PermitStatus','ProjectDesc','WorkClass','PermitType','BldUseDesc']
assert set(fields).issubset({f['name'] for f in x['fields']}) and x['advancedQueryCapabilities']['supportsOrderBy']
url='https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0/query?'+urlencode(dict(where='1=1',outFields=','.join(fields),orderByFields='OBJECTID DESC',resultRecordCount=5,returnGeometry='false',f='json'))
os.umask(0o077);t=PublicReadTransport(D/'little-rock-recent',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
 r=t.read(url);t.capture(dict(r,url=url,kind='LATEST_FIVE_ROWS_SCHEMA_PROBE',schemaRawHash=_hash(b)))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=json.loads(r['body']);rows=[i['attributes'] for i in data.get('features',[])]
 print(json.dumps(dict(status='READ',requests=t.requests,rows=len(rows),errorPresent='error' in data,more=data.get('exceededTransferLimit'),rawHash=_hash(r['body']),
  dates=[{k:i.get(k) for k in ('AppDate','PermitIssueDate','LastModifiedDate')} for i in rows],
  types=[{k:i.get(k) for k in ('PermitType','WorkClass','BldUseDesc')} for i in rows],cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
