"""Follow the explicit registered redirect and inspect date-field quality."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit,urlencode
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_application_fields import Document
from discovery_archive_packet import _json,_hash
from run_discovery import PublicReadTransport,ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def run(name,url,kind):
 t=PublicReadTransport(D/name,request_limit=2)
 try:
  t.prepare(url)
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  r=t.read(url) if kind=='DATE_VALUES' else t.read_html(url);t.capture(dict(r,url=url,kind=kind))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  result=dict(name=name,status='READ',requests=t.requests,rawHash=_hash(r['body']))
  if kind=='DATE_VALUES':
   data=_json(r['body'])
   if data.get('error') or not isinstance(data.get('features'),list):raise ScanError('QUERY_ERROR')
   result.update(rows=[i['attributes'] for i in data['features']],exceededTransferLimit=data.get('exceededTransferLimit'))
  else:
   root=Document(r['body']).root
   result.update(publishedLinks=[n.attrs.get('href') or n.attrs.get('src') for n in root.walk()
     if n.tag in ('iframe','script') and n.attrs.get('src') or n.tag=='a' and any(x in n.attrs.get('href','').lower() for x in ('permit','status','open','data','application'))])
  result.update(contactsRead=False,cloudWrites=0)
 except Exception as e:
  result=dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    http=[dict(status=i['status'],bytes=i['bytes']) for i in t.manifest],cityOpportunityCount=None,cloudWrites=0)
 return result
if __name__=='__main__':
 os.umask(0o077)
 p=D/'vegas-current';m=_json((p/'manifest.json').read_bytes());entry=m[-1];raw=(p/entry['rawFile']).read_bytes()
 assert entry['status']==301 and _hash(raw)==entry['rawHash']
 root=Document(raw).root;redirect=next(n.attrs['href'] for n in root.walk() if n.tag=='a' and n.text()=='here')
 assert redirect=='https://www.lasvegasnevada.gov/Business/Permits-Licenses/Building-Permits/Permit-Application-Status'
 base='https://mapdata.lasvegasnevada.gov/clvgis/rest/services/DevelopmentServices/BuildingPermits/MapServer/0/query'
 params=dict(f='json',where='ENTERED_DT IS NOT NULL',outFields='ENTERED_DT,ISSUE_DT,ENTERED_YR,ISSUE_YR,APTYPE,WORKTYPE,STATUS',
    returnGeometry='false',orderByFields='OBJECTID DESC',resultRecordCount=3)
 with ThreadPoolExecutor(max_workers=2) as pool:
  for r in pool.map(lambda a:run(*a),[('vegas-official-status',redirect,'OFFICIAL_CURRENT_STATUS_PAGE'),
    ('vegas-date-quality',base+'?'+urlencode(params),'DATE_VALUES')]):print(json.dumps(r))
