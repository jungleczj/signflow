"""One official metadata-directory GET, honoring cached 60s robots policy."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from html.parser import HTMLParser
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash,_instant
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
old=BASE/'opendata-entry';robot=_json((old/'manifest.json').read_bytes())[0];raw=(old/robot['rawFile']).read_bytes()
prior=BASE/'opendata-sitemap';m=_json((prior/'manifest.json').read_bytes());sitemap=m[-1]
xml=(prior/sitemap['rawFile']).read_bytes();url='https://opendata.minneapolismn.gov/datasets'
assert robot['status']==200 and _hash(raw)==robot['rawHash']
assert sitemap['status']==200 and _hash(xml)==sitemap['rawHash'] and ('<loc>'+url+'</loc>').encode() in xml
now=datetime.now(timezone.utc)
assert timedelta(seconds=60)<=now-_instant(sitemap['observedAt'])<timedelta(hours=1)
assert now-_instant(robot['observedAt'])<timedelta(hours=1)
policy=RobotFileParser();policy.parse(raw.decode().splitlines())
assert policy.crawl_delay('SignFlow-public-source-review')==60 and not policy.request_rate('SignFlow-public-source-review')
assert policy.can_fetch('SignFlow-public-source-review',url)
os.umask(0o077);t=PublicReadTransport(BASE/'opendata-datasets',request_limit=1)
t.origin=urlsplit(url);t.robots=policy
t.capture(dict(robot,body=raw,kind='CACHED_ROBOTS_REFERENCE',httpRequestIssued=False))
try:
 r=t.read_html(url);t.capture(dict(r,url=url,kind='OFFICIAL_DATASET_DIRECTORY',sourceId=54))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 text=r['body'].decode(errors='replace')
 print(json.dumps(dict(status='METADATA_DIRECTORY_ONLY',requests=t.requests,hash=_hash(r['body']),
  containsCCSPermits='CCS_Permits' in text or 'CCS Permits' in text,bytes=len(r['body']),
  publishedPermitsURLs=re.findall(r'https://[^"<> ]*?(?:CCS_Permits|ccs-permits)[^"<> ]*',text),
  recordCount=None,contactCount=None,cityOpportunityCount=None,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',requests=t.requests,reason=str(e) if isinstance(e,ScanError) else type(e).__name__)))
 raise SystemExit(1) from None
