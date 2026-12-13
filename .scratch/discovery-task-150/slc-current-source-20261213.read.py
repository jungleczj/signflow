"""One current public metadata health check; previous failures were transport only."""
from pathlib import Path
import json,sys,os,re,time
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
out=d/'slc-current-source'
url='https://maps.slc.gov/server/rest/services/Accela/Accela_Permits_v2/MapServer/1?f=pjson'
os.umask(0o077)
t=PublicReadTransport(out,request_limit=2)
try:
 t.prepare(url)
 raw=(out/t.manifest[0]['rawFile']).read_bytes()
 if t.manifest[0]['status']==200 and not re.search(rb'User-agent\s*:',raw,re.I):raise ScanError('ROBOTS_UNVERIFIED')
 delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
 if delay>30 or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('POLICY_REVIEW')
 if delay:time.sleep(delay)
 response=t.read(url);t.capture(dict(response,url=url,kind='SOURCE_METADATA'))
 if response['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(response['body'])
 if 'error' in data:raise ScanError('API_ERROR')
 print(json.dumps(dict(name=data.get('name'),capabilities=data.get('capabilities'),copyright=data.get('copyrightText'),
     fields=[{k:f[k] for k in ('name','type','alias')} for f in data.get('fields',[])],
     countLimit=data.get('maxRecordCount'),hash=_hash(response['body']),requests=t.requests),indent=2))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
