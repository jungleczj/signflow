"""One actual recent permit -> exact public permit-task route from official JS."""
from pathlib import Path
from urllib.parse import urlencode
import os,sys,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=D/'dc-scout-recent';m=_json((p/'manifest.json').read_bytes());r=m[-1];raw=(p/r['rawFile']).read_bytes()
assert r['status']==200 and _hash(raw)==r['rawHash']
page=_json(raw);selected=next(i for i in page['permits'] if i['status']=='Review in Process')
number=selected['permitNumber'];assert re.fullmatch('[A-Za-z0-9-]{1,40}',number)
p=D/'dc-scout-assets';m=_json((p/'manifest.json').read_bytes());entry=next(i for i in m if '2oce887bdna1m.js' in i['url'])
body=(p/entry['rawFile']).read_bytes();assert _hash(body)==entry['rawHash'] and b'/api/permit-tasks?permit=${encodeURIComponent(e)}' in body
url='https://scout.dob.dc.gov/api/permit-tasks?'+urlencode({'permit':number})
os.umask(0o077);t=PublicReadTransport(D/'dc-scout-detail',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('RATE_REVIEW')
 r=t.read(url);t.capture(dict(r,url=url,kind='EXACT_PUBLIC_PERMIT_TASK_DETAIL',parentPageHash=_hash(raw),recordIdHash=_hash(number.encode())))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body']);arrays={k:len(v) for k,v in data.items() if isinstance(v,list)} if isinstance(data,dict) else {}
 print(json.dumps(dict(status='DETAIL_READ',requests=t.requests,rawHash=_hash(r['body']),parentPageHash=_hash(raw),
   topFields=list(data) if isinstance(data,dict) else None,rowArrays=arrays,
   recordFields={k:list(v[0]) if v and isinstance(v[0],dict) else [] for k,v in data.items() if isinstance(v,list)}
     if isinstance(data,dict) else None,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
