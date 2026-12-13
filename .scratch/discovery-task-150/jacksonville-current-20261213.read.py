"""Registered Jax EPICS source21: bounded anonymous current entry read."""
from datetime import datetime,timezone
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,urljoin
import json,os,re,sys,time
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash,_json
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
URL='https://jaxepics.coj.net/Search/AdvancedSearch/'
class Elements(HTMLParser):
 def __init__(self):super().__init__();self.scripts=[];self.forms=[];self.inputs=[];self.links=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.scripts.append(urljoin(URL,a['src']))
  if tag=='form':
   action=urlsplit(urljoin(URL,a.get('action','')))
   self.forms.append(dict(method=a.get('method','get'),actionPath=action.path))
  if tag in ('input','select','button'):
   self.inputs.append({k:v for k,v in a.items() if k in ('name','id','type') and not v.lower().startswith('__')})
  if tag=='a' and a.get('href'):self.links.append(urljoin(URL,a['href']))
def main():
 os.umask(0o077)
 snapshot=(BASE/'registry-after-catalog.private.json').read_bytes()
 assert _hash(snapshot)=='sha256:addff695df85024913558afe98f8335edb9faf9683f9d1886802fbf1359bc12e'
 reg=_json(snapshot)['rows'][0]['registry']
 source=next(s for s in reg['sources'] if s['id']==21)
 assert reg['projectRef']=='cqgahycxekkmjgowwldo' and source['key']=='us-fl-jacksonville-epics-search'
 assert source['version']==1 and source['url']==URL and source['permission']=='REVIEW_REQUIRED'
 assert source['configurationHash']=='sha256:a2e20fb25850ebc9cd25ec3f8cfc3548259f0786f456963d9c14c8dbe5fb3489'
 t=PublicReadTransport(BASE/'jacksonville-current/entry',request_limit=2)
 try:
  t.prepare(URL);robot=t.manifest[0]
  policy=(t.directory/robot['rawFile']).read_bytes()
  if robot['status']==200 and not re.search(rb'user-agent\s*:',policy,re.I):raise ScanError('ROBOTS_UNVERIFIED')
  delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
  if delay>60 or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('POLICY_RATE_REVIEW')
  if delay:time.sleep(delay)
  r=t.read_html(URL);t.capture(dict(r,url=URL,kind='REGISTERED_ADVANCED_SEARCH',sourceId=21,sourceVersion=1))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  raw=r['body'];text=raw.decode(errors='replace')
  if re.search(r'<title[^>]*>[^<]*(captcha|just a moment|access denied|login|sign in)',text,re.I):raise ScanError('ACCESS_STOP')
  page=Elements();page.feed(text)
  safe_paths=sorted(set(urlsplit(u).path for u in page.scripts if urlsplit(u).hostname=='jaxepics.coj.net'))
  report=dict(status='ENTRY_READ_ONLY',requests=t.requests,httpStatus=200,rawHash=_hash(raw),
    observedAt=r['observedAt'],scriptPaths=safe_paths,forms=page.forms,inputNames=page.inputs,
    sourceId=21,sourceVersion=1,recordCount=None,contactsCount=None,details='NOT_RUN',
    contactsTab='NOT_RUN',attachments='NOT_RUN',cloudWrites=0,recordsRead=False)
 except Exception as e:
  report=dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,
    observedAt=datetime.now(timezone.utc).isoformat(),
    requests=t.requests,sourceId=21,sourceVersion=1,
    http=[dict(kind=r['kind'],status=r['status'],bytes=r['bytes']) for r in t.manifest],
    recordCount=None,contactsCount=None,details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',cloudWrites=0)
 print(json.dumps(report,indent=2))
 if report['status']=='STOPPED':raise SystemExit(1)
if __name__=='__main__':main()
