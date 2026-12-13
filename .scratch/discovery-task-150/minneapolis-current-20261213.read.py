"""Read registered Minneapolis public guides; no data/people or shared writes."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
import sys,json,os,re
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
PRIVATE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
REGISTRY=_json((PRIVATE/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
SOURCE=next(s for s in REGISTRY['sources'] if s['id']==54)
assert SOURCE['key']=='us-mn-minneapolis-permit-property-research' and SOURCE['version']==1
assert any(r['sourceId']==54 and r['regionId']==47 and r['purpose']=='DIRECTORY' for r in REGISTRY['routes'])
BASE=PRIVATE/'minneapolis-current'
class Links(HTMLParser):
 def __init__(self):super().__init__();self.items=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('a','iframe','script'):
   path=a.get('href') or a.get('src')
   if path:self.items.append((tag,path))
def read(target):
 name,url=target;t=PublicReadTransport(BASE/name,request_limit=2)
 try:
  t.prepare(url)
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('RATE_REVIEW')
  response=t.read_html(url);t.capture(dict(response,url=url,kind='OFFICIAL_PUBLIC_ENTRY',sourceId=54))
  if response['status']!=200:raise ScanError('HTTP_STOP')
  text=response['body'].decode(errors='replace')
  if re.search(r'<title[^>]*>[^<]*(captcha|forbidden|access denied|just a moment|login)',text,re.I):
   raise ScanError('ACCESS_STOP')
  parser=Links();parser.feed(text)
  paths=[dict(tag=tag,url=urljoin(url,path)) for tag,path in parser.items
    if any(k in path.lower() for k in ['permit','property','arcgis','opendata','dataset','mapit','document','policy'])]
  return dict(name=name,status='PUBLIC_ENTRY_ONLY',requests=t.requests,
   responseHash=_hash(response['body']),publishedLinks=paths,recordCount=None,contactCount=None,
   cityOpportunityCount=None,cloudWrites=0)
 except Exception as e:
  return dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   responses=[dict(kind=p['kind'],status=p['status'],bytes=p['bytes']) for p in t.manifest],
   recordCount=None,contactCount=None,cityOpportunityCount=None,cloudWrites=0)
if __name__=='__main__':
 os.umask(0o077)
 targets=[('property-guide',SOURCE['url']),('opendata-entry','https://opendata.minneapolismn.gov/')]
 with ThreadPoolExecutor(max_workers=2) as pool:
  for result in pool.map(read,targets):print(json.dumps(result))
