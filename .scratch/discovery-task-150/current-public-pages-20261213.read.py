"""Read only explicitly allowed HTML and an already published GIS directory."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin,urlsplit
import sys,os,json,re,time
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
from primary_application_fields import Document
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def run(name,url,kind):
 t=PublicReadTransport(D/name,request_limit=2)
 try:
  t.prepare(url)
  delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
  if delay>60 or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  if delay:time.sleep(delay)
  r=t.read_html(url) if kind=='PUBLIC_HTML_CATALOG' else t.read(url)
  t.capture(dict(r,url=url,kind=kind))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  result=dict(name=name,status='PUBLIC_METADATA_READ',requests=t.requests,rawHash=_hash(r['body']))
  if kind=='PUBLIC_HTML_CATALOG':
   root=Document(r['body']).root
   result['datasets']=[dict(title=n.text(),path=urljoin(url,n.attrs['href'])) for n in root.walk()
    if n.tag=='a' and re.fullmatch('/dataset/[a-z0-9_-]+',n.attrs.get('href',''))]
  else:
   data=_json(r['body'])
   if data.get('error'):raise ScanError('GIS_ERROR')
   result.update(services=data.get('services',[]),folders=data.get('folders',[]))
  result.update(businessRecordsRead=False,contactsRead=False,cloudWrites=0)
 except Exception as e:
  result=dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)
 return result
if __name__=='__main__':
 os.umask(0o077)
 jobs=[('milwaukee-public-catalog-rateaware','https://data.milwaukee.gov/dataset?q=permit','PUBLIC_HTML_CATALOG')]
 with ThreadPoolExecutor(max_workers=2) as pool:
  for r in pool.map(lambda args:run(*args),jobs):print(json.dumps(r))
