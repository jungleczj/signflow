"""Official data directory alternative after the registered CSS search failed."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
URL='https://data.dsm.city/'
class Links(HTMLParser):
 def __init__(self):super().__init__();self.links=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('a','iframe') and (a.get('href') or a.get('src')):
   self.links.append(urljoin(URL,a.get('href') or a.get('src')))
os.umask(0o077)
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/desmoines-data-alternative'
t=PublicReadTransport(d,request_limit=2)
try:
 t.prepare(URL)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_html(URL);t.capture(dict(r,url=URL,kind='OFFICIAL_PUBLIC_DATA_DIRECTORY'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 body=r['body'].decode(errors='replace');p=Links();p.feed(body)
 # Public dataset/portal URLs, with no query values or form fields printed.
 links=sorted(set(urlsplit(u).scheme+'://'+urlsplit(u).netloc+urlsplit(u).path for u in p.links
    if urlsplit(u).scheme=='https' and any(x in u.lower() for x in ('permit','arcgis','data','tableau'))))
 print(json.dumps(dict(status='DIRECTORY_READ',requests=t.requests,rawHash=_hash(r['body']),
    links=links,containsBuildingPermitText='building permit' in body.lower(),recordsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
