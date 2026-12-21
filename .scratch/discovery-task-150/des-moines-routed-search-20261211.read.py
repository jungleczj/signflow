"""One bounded anonymous read-only Search POST used by the published CSS UI."""
from pathlib import Path
import json,sys,ssl,socket,ipaddress,urllib.request,urllib.error
from datetime import datetime,timezone
from hashlib import sha256
sys.path.insert(0,str(Path('scripts/contacts').resolve()))
from run_primary_contacts import NoRedirect

BASE=Path('private/discovery-contact-review-20261205/des-moines-routed-search-20261211')
BASE.mkdir(mode=0o700,exist_ok=False)
prior=Path('private/discovery-contact-review-20261205/des-moines-criteria-20261211')
captures=[json.loads(p.read_text()) for p in prior.glob('capture-*.json')]
meta=next(c for c in captures if c.get('url','').endswith('/energov/search/criteria') and c.get('status')==200)
data=json.loads((prior/meta['rawFile']).read_bytes());assert data['Success'] is True
query=data['Result'];query.update(SearchModule=2,FilterModule=2,PageNumber=1,PageSize=50,
 SortBy='PermitNumber.keyword',SortAscending=True,ExactMatch=True)
query['PermitCriteria'].update(ApplyDateFrom='2026-11-12',ApplyDateTo='2026-12-11',
 PageNumber=1,PageSize=50,SortBy='PermitNumber.keyword',SortAscending=True)
url=meta['url'].removesuffix('criteria')+'search'
assert url=='https://css.dmgov.org/EnerGov_Prod/selfservice/api/energov/search/search'
report={'sourceId':36,'sourceVersion':1,'url':url,'method':'POST_READ_ONLY_SEARCH',
 'window':{'since':'2026-11-12','throughInclusive':'2026-12-11','field':'ApplyDate'},
 'page':1,'pageSize':50,'cloudWrites':0,'sourceActivated':False,'contactsPublished':0}
def save(name,value):
 import os
 with os.fdopen(os.open(BASE/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(value)
routing_root=Path('private/discovery-contact-review-20261205/des-moines-public-tenant-20261211')
routing_meta=next(json.loads(f.read_text()) for f in routing_root.glob('capture-*.json') if json.loads(f.read_text()).get('status')==200)
routing=json.loads((routing_root/routing_meta['rawFile']).read_bytes())
assert routing['Success'] is True and len(routing['Result'])==1
tenant=routing['Result'][0]
assert tenant['FriendlyTenantName']=='Des Moines Civic Access'
assert tenant['TenantID'] is not None
headers={'Content-Type':'application/json','Accept':'application/json','User-Agent':'SignFlow-public-source-review/1.0',
 'tenantId':str(tenant['TenantID']),'tenantName':str(tenant['TenantName']),'Tyler-Tenant-Culture':'en-US'}
if tenant.get('TenantUrl'):headers['Tyler-TenantUrl']=str(tenant['TenantUrl'])
report['routingProofHash']=routing_meta['rawHash'];report['routing']='Exact public Des Moines jurisdiction from published bootstrap; no auth/cookie/credential'
body=json.dumps(query,separators=(',',':')).encode();save('query.private.json',body)
report['queryHash']='sha256:'+sha256(body).hexdigest()
try:
 addresses=socket.getaddrinfo('css.dmgov.org',443,type=socket.SOCK_STREAM)
 if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):raise OSError('NONPUBLIC_DNS')
 opener=urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
  urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
 req=urllib.request.Request(url,data=body,headers=headers,method='POST')
 try:response=opener.open(req,timeout=15)
 except urllib.error.HTTPError as error:response=error
 with response:
  raw=response.read(1_000_001);report.update(httpStatus=response.code,contentType=response.headers.get('Content-Type'),
   observedAt=datetime.now(timezone.utc).isoformat(),bytes=len(raw),complete=len(raw)<=1_000_000)
 save('response.private.json',raw);report['rawHash']='sha256:'+sha256(raw).hexdigest()
 if report['httpStatus']!=200 or not report['complete']:report['outcome']='STOPPED_HTTP_OR_BODY_LIMIT'
 else:
  result=json.loads(raw);report['responseKeys']=list(result);report['success']=result.get('Success')
  rows=result.get('Result');report['resultType']=type(rows).__name__
  report['pagination']={k:result.get(k) for k in ('TotalFound','PageCount','CurrentPage','PageSize') if k in result}
  if isinstance(rows,list):
   report['rowCount']=len(rows);report['rowFieldNames']=sorted(set(k for r in rows if isinstance(r,dict) for k in r))
  elif isinstance(rows,dict):report['resultKeys']=list(rows)
  report['outcome']='SEARCH_RESPONSE_CAPTURED' if result.get('Success') is True else 'SEARCH_REJECTED'
  if result.get('Success') is False:
   message=str(result.get('ErrorMessage') or '')
   report['accessRestrictionObserved']=any(x in message.lower() for x in ['unauthorized','not authorized','access denied','login','permission'])
except (OSError,ValueError) as error:
 report.update(outcome='UNAVAILABLE',errorClass=type(error).__name__)
save('manifest.private.json',json.dumps(report,indent=2).encode())
Path('.scratch/discovery-task-150/des-moines-routed-search-20261211.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
raise SystemExit(0 if report.get('success') is True else 2)
