"""Registered Louisville source41: published dashboard and records links only."""
from pathlib import Path
import json,sys,os,re
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
class Links(HTMLParser):
 def __init__(self):super().__init__();self.items=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  for k in ('href','src'):
   if tag in ('a','iframe') and a.get(k):self.items.append(a[k])
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=_json((d/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
s=max((s for s in registry['sources'] if s['key']=='us-ky-louisville-application-search'),key=lambda s:s['version'])
assert s['id']==41 and s['version']==1 and any(r['sourceId']==41 and r['purpose']=='DISCOVER' for r in registry['routes'])
os.umask(0o077);t=PublicReadTransport(d/'louisville-current',request_limit=3)
urls=['https://louisvilleky.gov/government/construction-review/construction-review-dashboard',
 'https://louisvilleky.gov/government/construction-review/search-permits']
try:
 t.prepare(urls[0])
 if t.manifest[0]['status'] not in (200,404):raise ScanError('ROBOTS_STATUS')
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 for url in urls:
  r=t.read_html(url);t.capture(dict(r,kind='OFFICIAL_GUIDE',url=url))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  p=Links();p.feed(r['body'].decode(errors='replace'))
  paths=[urljoin(url,x) for x in p.items if any(k in x.lower() for k in ('powerbi','data.louisville','accela','permit','dashboard'))]
  print(json.dumps(dict(url=url,status=r['status'],hash=_hash(r['body']),publishedLinks=paths)))
 print(json.dumps(dict(requests=t.requests,recordsRead=False,contactsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    received=[dict(kind=i['kind'],status=i['status'],bytes=i['bytes']) for i in t.manifest])))
 raise SystemExit(1) from None
