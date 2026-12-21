"""Two exact anonymous read endpoints observed in published official JS."""
from pathlib import Path
import json,sys
from urllib.robotparser import RobotFileParser
sys.path.insert(0,str(Path('scripts/contacts').resolve()))
from run_primary_contacts import PublicOriginalTransport
prior=Path('private/discovery-contact-review-20261205/des-moines-normal-20261211')
captures=[json.loads(p.read_text()) for p in prior.glob('capture-*.json')]
policy=next(c for c in captures if c.get('kind')=='ROBOTS' and c.get('status') in (200,404))
base='https://css.dmgov.org/EnerGov_Prod/selfservice/api'
urls=[base+'/tenants/gettenantslist']
root=Path('private/discovery-contact-review-20261205/des-moines-public-tenant-20261211')
transport=PublicOriginalTransport(root,{'id':36,'key':'us-ia-des-moines-css','version':1,
 'configuration':{'primaryContactRecipe':{'requestLimit':2}}},{'url':urls[0]})
transport.robots=RobotFileParser();transport.robots.parse((prior/policy['rawFile']).read_text().splitlines()
 if policy['status']==200 else ['User-agent: *','Disallow:'])
report={'sourceId':36,'cloudWrites':0,'sourceActivated':False,'requests':[],
 'endpointDiscovery':'Published same-origin JS complete search-service section in incomplete bundle capture; no arbitrary API guessing',
 'robotsHttpStatus':policy['status'],'robotsHash':policy['rawHash']}
for url in urls:
 response=transport(url,timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
 row={k:response.get(k) for k in ('url','status','outcome','observedAt','contentType')};report['requests'].append(row)
 if response.get('status')!=200:break
 try:data=json.loads(response['body'])
 except ValueError:row['outcome']='NOT_JSON';break
 row['topLevelKeys']=list(data);row['success']=data.get('Success')
 if isinstance(data.get('Result'),list):
  row['resultCount']=len(data['Result']);row['resultFieldNames']=sorted(set(k for v in data['Result'] if isinstance(v,dict) for k in v))
 if isinstance(data.get('Result'),dict):
  row['resultKeys']=list(data['Result'])
  if url.endswith('criteria'):row['criteria']=data['Result']
  else:row['caseTypes']=[{k:c.get(k) for k in ('CaseTypeName','CategoryObjectName','CategoryObjectId','CaseTypeId')}
   for c in data['Result'].get('CaseTypes',[]) if 'Name' not in c or 'CaseTypeName' in c]
report['transportRequests']=transport.requests
Path('.scratch/discovery-task-150/des-moines-public-tenant-20261211.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
raise SystemExit(0 if len(report['requests'])==1 and all(r.get('success') is True for r in report['requests']) else 2)
