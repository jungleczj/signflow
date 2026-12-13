"""Read only same-origin JavaScript bundles explicitly linked by public source36."""
from pathlib import Path
from urllib.parse import urlsplit,urljoin
from html.parser import HTMLParser
import os,sys,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
origin='https://css.dmgov.org';entry=origin+'/EnerGov_Prod/SelfService'
manifest=_json((d/'portal-36/manifest.json').read_bytes())
page=manifest[-1];raw=(d/'portal-36'/page['rawFile']).read_bytes()
assert page['url']==entry and page['status']==200 and _hash(raw)==page['rawHash']
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.urls=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.urls.append(urljoin(entry+'/',a['src']))
parser=Scripts();parser.feed(raw.decode())
paths=['/EnerGov_Prod/selfservice/selfservice/core','/EnerGov_Prod/selfservice/app/modules','/EnerGov_Prod/selfservice/app/energov']
urls=[next(u for u in parser.urls if urlsplit(u).path==p) for p in paths]
assert all(urlsplit(u).scheme+'://'+urlsplit(u).netloc==origin for u in urls)
prior=_json((d/'desmoines-assets/manifest.json').read_bytes())
assert len(prior)==2 and prior[-1]['url']==urls[0] and prior[-1]['status']==200
assert _hash((d/'desmoines-assets'/prior[-1]['rawFile']).read_bytes())==prior[-1]['rawHash']
os.umask(0o077);t=PublicReadTransport(d/'desmoines-assets-continued',request_limit=3)
try:
 t.prepare(entry)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 for url in urls[1:]:
  r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_JAVASCRIPT_BUNDLE',sourceId=36))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  text=r['body'].decode(errors='replace')
  print(json.dumps(dict(path=urlsplit(url).path,status=r['status'],bytes=len(r['body']),rawHash=_hash(r['body']),
    searchDefinitions=len(re.findall('search',text,re.I)))))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
