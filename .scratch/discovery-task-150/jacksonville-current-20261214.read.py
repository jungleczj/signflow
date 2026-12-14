"""Current-day bounded health check of registered Jax EPICS source21.

No contacts, DB, proxy/DNS override, login or access-control workaround. A shell
does not prove a record query. Later explicit same-origin assets may be reviewed
only after this robots/entry gate passes; total current package budget is 20.
"""
from datetime import datetime,timezone,timedelta
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit,urljoin
import json,os,re,sys,time
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash,_json,_instant
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
CAPTURE=BASE/'jacksonville-current-20261214/entry'
URL='https://jaxepics.coj.net/Search/AdvancedSearch/'
class Elements(HTMLParser):
 def __init__(self):super().__init__();self.scripts=[];self.fields=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.scripts.append(urljoin(URL,a['src']))
  if tag in ('input','select','button'):
   self.fields.append({k:v for k,v in a.items() if k in ('name','id','type') and not v.lower().startswith('__')})
def main():
 os.umask(0o077)
 raw=(BASE/'registered-registry-1213.private.json').read_bytes()
 assert _hash(raw)=='sha256:d7b93950f82dd04f18205aa817c45d73474234551693a2e5586e9e363418ae67'
 reg=_json(raw)['rows'][0]['registry'];now=datetime.now(timezone.utc)
 assert reg['projectRef']=='cqgahycxekkmjgowwldo' and timedelta(0)<=now-_instant(reg['capturedAt'])<timedelta(hours=24)
 source=next(s for s in reg['sources'] if s['id']==21)
 assert source['key']=='us-fl-jacksonville-epics-search' and source['version']==1 and source['url']==URL
 assert source['configurationHash']=='sha256:a2e20fb25850ebc9cd25ec3f8cfc3548259f0786f456963d9c14c8dbe5fb3489'
 assert source['permission']=='REVIEW_REQUIRED' and any(r['sourceId']==21 and r['regionId']==19 for r in reg['routes'])
 prior=_json((ROOT/'.scratch/discovery-task-150/jacksonville-current-20261213.entry.json').read_bytes())
 assert prior['reason']=='gaierror' and prior['requests']==0 and prior['http']==[]
 t=PublicReadTransport(CAPTURE,request_limit=2);started=now.isoformat()
 try:
  t.prepare(URL);policy=t.manifest[0]
  body=(t.directory/policy['rawFile']).read_bytes()
  if policy['status']==200 and not re.search(rb'user-agent\s*:',body,re.I):raise ScanError('ROBOTS_UNVERIFIED')
  delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
  if delay>60 or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('POLICY_RATE_REVIEW')
  if delay:time.sleep(delay)
  r=t.read_html(URL);t.capture(dict(r,url=URL,kind='REGISTERED_ADVANCED_SEARCH',sourceId=21,sourceVersion=1))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  text=r['body'].decode(errors='replace')
  if re.search(r'<title[^>]*>[^<]*(captcha|just a moment|access denied|login|sign in)',text,re.I):raise ScanError('ACCESS_STOP')
  e=Elements();e.feed(text)
  result=dict(status='ENTRY_ONLY_NOT_RECORD_COVERAGE',sourceId=21,sourceVersion=1,requests=t.requests,
    scriptPaths=sorted(set(urlsplit(u).path for u in e.scripts if urlsplit(u).hostname=='jaxepics.coj.net')),
    fieldNames=e.fields,entryHash=_hash(r['body']))
 except Exception as error:
  result=dict(status='STOPPED',reason=str(error) if isinstance(error,ScanError) else type(error).__name__,
    sourceId=21,sourceVersion=1,requests=t.requests)
 result.update(startedAt=started,endedAt=datetime.now(timezone.utc).isoformat(),
   http=[dict(kind=r['kind'],status=r['status'],bytes=r['bytes'],rawHash=r['rawHash']) for r in t.manifest],
   applicationDateSemantics='NOT_VERIFIED',window=dict(since=(now-timedelta(days=29)).date().isoformat(),
    throughExclusive=(now+timedelta(days=1)).date().isoformat(),queried=False),
   recordCount=None,contactCount=None,details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',
   cloudWrites=0,sourceActivated=False,watermarkAdvanced=False)
 print(json.dumps(result,indent=2))
 if result['status']=='STOPPED':raise SystemExit(1)
if __name__=='__main__':main()
