"""Bounded current reads of three existing registered anonymous portal surfaces."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,urljoin
import sys,json,os,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
REG=_json((BASE/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
class Elements(HTMLParser):
 def __init__(self):super().__init__();self.scripts=[];self.links=[];self.forms=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.scripts.append(a['src'])
  if tag=='a' and a.get('href'):self.links.append(a['href'])
  if tag=='form':self.forms.append({k:v for k,v in a.items() if k in ('method','action')})
def run(sid):
 s=next(s for s in REG['sources'] if s['id']==sid)
 assert not any(x['version']>s['version'] and x['key']==s['key'] for x in REG['sources'])
 url=s['url'].split('#')[0];t=PublicReadTransport(BASE/('portal-'+str(sid)),request_limit=2)
 try:
  t.prepare(url)
  if t.manifest[0]['status'] not in (200,404):raise ScanError('ROBOTS_STATUS')
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  r=t.read_html(url);t.capture(dict(r,kind='REGISTERED_PUBLIC_PORTAL',url=url,sourceId=sid))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  if re.search(rb'<title[^>]*>[^<]*(captcha|maintenance|forbidden|access denied|sign in|login|just a moment)',r['body'],re.I):
   raise ScanError('ACCESS_STOP')
  p=Elements();p.feed(r['body'].decode(errors='replace'))
  result=dict(sourceId=sid,status='PUBLIC_SHELL_ONLY',requests=t.requests,forms=p.forms,
    publishedScripts=[urljoin(url,x) for x in p.scripts],
    publishedSearchLinks=[urljoin(url,x) for x in p.links if any(k in x.lower() for k in ('search','permit','public'))])
 except Exception as e:
  result=dict(sourceId=sid,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    received=[dict(kind=x['kind'],status=x['status'],bytes=x['bytes']) for x in t.manifest])
 result.update(recordsRead=False,contactsRead=False,cloudWrites=0)
 return result
if __name__=='__main__':
 os.umask(0o077)
 with ThreadPoolExecutor(max_workers=2) as pool:
  for r in pool.map(run,[36,19,109]):print(json.dumps(r))
