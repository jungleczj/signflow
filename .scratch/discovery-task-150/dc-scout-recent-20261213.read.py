"""One public recent-applications API request from exact official bundle path."""
from pathlib import Path
import os,sys,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=D/'dc-scout-assets';m=_json((p/'manifest.json').read_bytes())
entry=next(i for i in m if i.get('kind')=='PUBLISHED_SCOUT_APPLICATION_SCRIPT' and '/2oce887bdna1m.js' in i['url'])
body=(p/entry['rawFile']).read_bytes();assert _hash(body)==entry['rawHash']
assert b'/api/recent-permits?page=${e}&limit=30' in body
url='https://scout.dob.dc.gov/api/recent-permits?page=1&limit=30'
os.umask(0o077);t=PublicReadTransport(D/'dc-scout-recent',request_limit=2)
try:
 t.prepare(url)
 robot=t.manifest[0];policy=(t.directory/robot['rawFile']).read_text()
 if robot['status']==200 and any(line.strip() and not line.lstrip().startswith('#') for line in policy.splitlines()):
  if not re.search(r'(?im)^user-agent\s*:',policy):raise ScanError('UNVERIFIED_POLICY_BODY')
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('RATE_REVIEW')
 r=t.read(url);t.capture(dict(r,url=url,kind='OFFICIAL_RECENT_APPLICATION_PAGE'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body'])
 if not isinstance(data,(dict,list)):raise ScanError('API_SHAPE')
 result=dict(status='RECENT_PAGE_READ',requests=t.requests,rawHash=_hash(r['body']),topFields=list(data) if isinstance(data,dict) else None,
   rowArrays={k:len(v) for k,v in data.items() if isinstance(v,list)} if isinstance(data,dict) else {'rows':len(data)},cloudWrites=0)
 if isinstance(data,dict):
  arrays=[v for v in data.values() if isinstance(v,list)]
  result['recordFields']=list(arrays[0][0]) if arrays and arrays[0] and isinstance(arrays[0][0],dict) else []
  result['publicCounts']={k:v for k,v in data.items() if isinstance(v,(int,bool))}
 print(json.dumps(result))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=i['status'],bytes=i['bytes']) for i in t.manifest],cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
