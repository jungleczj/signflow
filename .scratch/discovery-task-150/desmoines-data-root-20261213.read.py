"""Honor the actual 60s robots interval; reuse its still-fresh immutable capture."""
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from datetime import datetime,timezone,timedelta
from html.parser import HTMLParser
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant
from run_discovery import PublicReadTransport,ScanError
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
origin='https://data.dsm.city';url=origin+'/'
p=d/'desmoines-data-alternative';m=_json((p/'manifest.json').read_bytes());assert len(m)==1
robot=m[0];raw=(p/robot['rawFile']).read_bytes()
assert robot['url']==origin+'/robots.txt' and robot['status']==200 and _hash(raw)==robot['rawHash']
age=datetime.now(timezone.utc)-_instant(robot['observedAt']);assert timedelta(seconds=60)<=age<timedelta(hours=1)
parser=RobotFileParser();parser.parse(raw.decode().splitlines())
assert parser.can_fetch('SignFlow-public-source-review',url) and parser.crawl_delay('SignFlow-public-source-review')==60
assert parser.request_rate('SignFlow-public-source-review') is None
os.umask(0o077);t=PublicReadTransport(d/'desmoines-data-root',request_limit=1)
t.origin=urlsplit(url);t.robots=parser
t.capture(dict(robot,body=raw,cacheReused=True))
try:
 r=t.read_html(url);t.capture(dict(r,url=url,kind='OFFICIAL_DATA_DIRECTORY'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 body=r['body'].decode(errors='replace')
 import re
 links=sorted(set(re.findall(r'''(?:href|src)=["']([^"']+)["']''',body)))
 # Asset query values are not printed.
 print(json.dumps(dict(status='DIRECTORY_READ',newRequests=t.requests,robotCacheAgeSeconds=int(age.total_seconds()),
  bytes=len(r['body']),rawHash=_hash(r['body']),publishedPaths=sorted(set(urlsplit(u).path for u in links)),
  buildingPermitText='building permit' in body.lower(),recordsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,newRequests=t.requests,
  http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
