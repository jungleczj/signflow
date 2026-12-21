"""Independent official metadata alternatives, no business/contact values."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlencode
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def run(name,requests):
 t=PublicReadTransport(D/name,request_limit=len(requests)+1)
 try:
  t.prepare(requests[0][1])
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  results=[]
  for kind,url in requests:
   r=t.read(url);t.capture(dict(r,url=url,kind=kind))
   if r['status']!=200:raise ScanError('HTTP_STOP')
   data=_json(r['body'])
   if data.get('error') or data.get('success') is False:raise ScanError('API_ERROR')
   if name=='vegas-services':
    value=dict(services=data.get('services',[]),folders=data.get('folders',[]))
   else:
    result=data.get('result')
    if not isinstance(result,dict) or not isinstance(result.get('results'),list):raise ScanError('CATALOG_SHAPE')
    value=dict(count=result.get('count'),datasets=[{k:v for k,v in item.items() if k in ('id','name','title','metadata_modified','license_title','url')} for item in result['results']])
   results.append(dict(kind=kind,rawHash=_hash(r['body']),metadata=value))
  output=dict(name=name,status='METADATA_READ',requests=t.requests,results=results,businessRecordsRead=False,contactsRead=False,cloudWrites=0)
 except Exception as e:
  output=dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes'],kind=r['kind']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)
 return output
if __name__=='__main__':
 os.umask(0o077)
 jobs=[('vegas-services',[
  ('OFFICIAL_SERVICE_DIRECTORY','https://mapdata.lasvegasnevada.gov/clvgis/rest/services?f=pjson'),
  ('OFFICIAL_DEVELOPMENT_SERVICES','https://mapdata.lasvegasnevada.gov/clvgis/rest/services/DevelopmentServices?f=pjson')]),
  ('milwaukee-data',[('OFFICIAL_PERMIT_CATALOG','https://data.milwaukee.gov/api/3/action/package_search?'+urlencode(dict(q='permit',rows=100)))])]
 with ThreadPoolExecutor(max_workers=2) as pool:
  for x in pool.map(lambda args:run(*args),jobs):print(json.dumps(x))
