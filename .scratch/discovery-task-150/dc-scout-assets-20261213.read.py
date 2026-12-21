"""Only public same-origin application bundles explicitly referenced by Scout."""
from pathlib import Path
from urllib.parse import urljoin,urlsplit
from html.parser import HTMLParser
import os,sys,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=D/'dc-scout-current';m=_json((p/'manifest.json').read_bytes());row=m[-1];raw=(p/row['rawFile']).read_bytes()
assert row['status']==200 and _hash(raw)==row['rawHash']
class Scripts(HTMLParser):
 def __init__(self):super().__init__();self.urls=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src','').startswith('/_next/static/chunks/'):
   self.urls.append(urljoin(row['url'],a['src']))
s=Scripts();s.feed(raw.decode());urls=s.urls[-3:];assert len(urls)==3
os.umask(0o077);t=PublicReadTransport(D/'dc-scout-assets',request_limit=4)
try:
 t.prepare(row['url'])
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('RATE_REVIEW')
 for url in urls:
  r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_SCOUT_APPLICATION_SCRIPT'))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  text=r['body'].decode(errors='replace')
  paths=sorted(set(re.findall(r'''["'`]((?:https://[^"'`\s]+|/api/)[^"'`\s]{0,250})["'`]''',text)))
  print(json.dumps(dict(path=urlsplit(url).path,rawHash=_hash(r['body']),bytes=len(r['body']),
    publishedAPIPaths=[x for x in paths if 'api' in x.lower() or 'permit' in x.lower()],
    containsRecentPermits='Recent Permits' in text,fetchCalls=text.count('fetch('),cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
