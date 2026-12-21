"""Read two published same-origin application assets. No API requests or writes."""
from pathlib import Path
import json,re,sys
from urllib.parse import urljoin
from urllib.robotparser import RobotFileParser
sys.path.insert(0,str(Path('scripts/contacts').resolve()))
from run_primary_contacts import PublicOriginalTransport

prior=Path('private/discovery-contact-review-20261205/des-moines-normal-20261211')
captures=[json.loads(p.read_text()) for p in prior.glob('capture-*.json')]
menu=next(c for c in captures if c.get('kind')=='ORIGINAL_HTTP_RESPONSE' and c.get('status')==200)
policy=next(c for c in captures if c.get('kind')=='ROBOTS' and c.get('status') in (200,404))
html=(prior/menu['rawFile']).read_text()
links=re.findall(r'<script[^>]+src=[\"\']([^\"\']+)',html,re.I)
urls=[urljoin(menu['url'],link) for link in links
      if '/selfservice/selfservice/core?' in link or '/selfservice/app/energov?' in link]
assert len(urls)==2
root=Path('private/discovery-contact-review-20261205/des-moines-assets-20261211')
transport=PublicOriginalTransport(root,{'id':36,'key':'us-ia-des-moines-css','version':1,
 'configuration':{'primaryContactRecipe':{'requestLimit':2}}},{'url':menu['url']})
transport.robots=RobotFileParser();transport.robots.parse((prior/policy['rawFile']).read_text().splitlines()
 if policy['status']==200 else ['User-agent: *','Disallow:'])
report={'sourceId':36,'sourceVersion':1,'permissionCapture':{'url':policy['url'],'rawHash':policy['rawHash'],
 'observedAt':policy['observedAt'],'httpStatus':policy['status']},'requests':[],'cloudWrites':0,'sourceActivated':False}
for url in urls:
 response=transport(url,timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
 report['requests'].append({k:response.get(k) for k in ('url','status','outcome','observedAt','contentType')})
 if response.get('status')!=200:break
 report['requests'][-1]['bytes']=len(response['body'])
report['transportRequests']=transport.requests
Path('.scratch/discovery-task-150/des-moines-assets-20261211.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
raise SystemExit(0 if len(report['requests'])==2 and all(r.get('status')==200 for r in report['requests']) else 2)
