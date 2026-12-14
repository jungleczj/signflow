"""Follow official source54 plan-review / ProjectDox guides, never denied data."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
import json,sys,os,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
P=D/'minneapolis-current';capture=P/'property-guide'
m=_json((capture/'manifest.json').read_bytes());parent=m[-1];raw=(capture/parent['rawFile']).read_bytes()
assert _hash(raw)==parent['rawHash'] and parent['sourceId']==54
class Links(HTMLParser):
 def __init__(self):super().__init__();self.urls=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='a' and a.get('href'):self.urls.append(a['href'])
p=Links();p.feed(raw.decode())
paths=['/business-services/licenses-permits-inspections/construction-permits/building-safety/plan-review/',
 '/business-services/licenses-permits-inspections/construction-permits/projectdox/']
assert all(path in p.urls for path in paths)
urls=[urljoin(parent['url'],path) for path in paths]
os.umask(0o077);t=PublicReadTransport(D/'minneapolis-current-20261214/guides',request_limit=3)
try:
 t.prepare(urls[0])
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('RATE_REVIEW_REQUIRED')
 for url in urls:
  r=t.read_html(url);t.capture(dict(r,url=url,kind='PUBLIC_APPLICATION_GUIDE',sourceId=54))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  text=r['body'].decode(errors='replace')
  if re.search(r'<title[^>]*>[^<]*(captcha|forbidden|access denied|just a moment)',text,re.I):raise ScanError('ACCESS_STOP')
  links=Links();links.feed(text)
  selected=[urljoin(url,x) for x in links.urls if any(k in x.lower() for k in ('projectdox','eplan','plan-review','portal','application'))]
  print(json.dumps(dict(url=url,status=200,hash=_hash(r['body']),publishedLinks=selected,
     recordCount=None,contactsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
