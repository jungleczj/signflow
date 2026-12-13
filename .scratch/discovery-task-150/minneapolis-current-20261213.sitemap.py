"""One allowed sitemap GET after 60 seconds, reusing pinned current robots."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash,_instant
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
p=BASE/'opendata-entry';m=_json((p/'manifest.json').read_bytes());robot=m[0];body=(p/robot['rawFile']).read_bytes()
assert len(m)==1 and robot['kind']=='ROBOTS' and robot['status']==200
assert _hash(body)==robot['rawHash'] and robot['url']=='https://opendata.minneapolismn.gov/robots.txt'
age=datetime.now(timezone.utc)-_instant(robot['observedAt'])
assert timedelta(seconds=60)<=age<timedelta(hours=1)
policy=RobotFileParser();policy.parse(body.decode().splitlines())
assert policy.crawl_delay('SignFlow-public-source-review')==60 and not policy.request_rate('SignFlow-public-source-review')
url='https://opendata.minneapolismn.gov/sitemap.xml'
assert 'Sitemap: '+url in body.decode() and policy.can_fetch('SignFlow-public-source-review',url)
os.umask(0o077);t=PublicReadTransport(BASE/'opendata-sitemap',request_limit=1)
t.origin=urlsplit(url);t.robots=policy
t.capture(dict(robot,body=body,kind='CACHED_ROBOTS_REFERENCE',cacheAgeSeconds=age.total_seconds(),httpRequestIssued=False))
try:
 r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_SITEMAP',sourceId=54))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 text=r['body'].decode(errors='replace')
 links=re.findall(r'<loc>\s*([^<]+)\s*</loc>',text)
 print(json.dumps(dict(status='SITEMAP_ONLY',requests=t.requests,rawHash=_hash(r['body']),
  listed=len(links),datasetLinks=[u for u in links if any(s in u.lower() for s in ('ccs','permit','dataset','sitemap'))],
  robotsCacheSeconds=age.total_seconds(),recordCount=None,contactCount=None,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',requests=t.requests,reason=str(e) if isinstance(e,ScanError) else type(e).__name__)))
 raise SystemExit(1) from None
