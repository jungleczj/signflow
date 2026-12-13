"""Official documented ArcGIS Hub public metadata feed; no dataset record reads."""
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from datetime import datetime,timezone,timedelta
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant
from run_discovery import PublicReadTransport,ScanError
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=d/'desmoines-data-root';m=_json((p/'manifest.json').read_bytes())
robot=m[0];raw=(p/robot['rawFile']).read_bytes()
assert robot['status']==200 and _hash(raw)==robot['rawHash']
policy=RobotFileParser();policy.parse(raw.decode().splitlines())
url='https://data.dsm.city/api/feed/dcat-us/1.1.json'
assert policy.can_fetch('SignFlow-public-source-review',url) and policy.crawl_delay('SignFlow-public-source-review')==60
latest=max(_instant(i['observedAt']) for name in ('desmoines-data-alternative','desmoines-data-root','desmoines-data-catalog')
 for i in _json((d/name/'manifest.json').read_bytes()))
assert timedelta(seconds=60)<=datetime.now(timezone.utc)-latest<timedelta(hours=1)
os.umask(0o077);t=PublicReadTransport(d/'desmoines-hub-feed',request_limit=1)
t.origin=urlsplit(url);t.robots=policy;t.capture(dict(robot,body=raw,cacheReused=True))
try:
 r=t.read(url);t.capture(dict(r,url=url,kind='OFFICIAL_HUB_DCAT_METADATA_FEED'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body']);rows=data.get('dataset')
 if not isinstance(rows,list) or len(rows)>2000:raise ScanError('FEED_SCHEMA')
 relevant=[{k:i.get(k) for k in ('identifier','title','modified','license','landingPage','distribution')}
  for i in rows if re.search(r'permit|licen[sc]|business|develop',i.get('title',''),re.I)]
 print(json.dumps(dict(status='HUB_CATALOG_READ',newRequests=t.requests,rawHash=_hash(r['body']),
  datasets=len(rows),relevant=relevant,sourceActivated=False,recordsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,newRequests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
