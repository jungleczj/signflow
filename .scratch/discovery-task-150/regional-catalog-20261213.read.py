"""First bounded check of the public Socrata catalog. Private metadata only."""
import json,sys,os,re
from pathlib import Path
from urllib.parse import urlencode
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport, ScanError
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=json.loads((d/'registry-1213.private.json').read_bytes())['rows'][0]['registry']
domain='data.honolulu.gov'
endpoint='https://api.us.socrata.com/api/catalog/v1'
url=endpoint+'?'+urlencode(dict(domains=domain,search_context=domain,q='permit',only='datasets',limit=100))
out=d/'catalog-first'
os.umask(0o077)
t=PublicReadTransport(out,request_limit=2)
try:
 t.prepare(endpoint)
 robot=(out/t.manifest[0]['rawFile']).read_bytes()
 if t.manifest[0]['status']==200 and not re.search(rb'User-agent\s*:',robot,re.I):
  raise ScanError('ROBOTS_POLICY_UNVERIFIED')
 if (t.robots.crawl_delay('SignFlow-public-source-review') or 0)>1:
  raise ScanError('CRAWL_DELAY_REVIEW')
 response=t.read(url)
 t.capture({**response,'kind':'PUBLIC_CATALOG','url':url,'domain':domain})
 if response['status']!=200:raise ScanError('CATALOG_HTTP_STOP')
 result=json.loads(response['body'])
 print(json.dumps(dict(status=response['status'],topLevelKeys=list(result),results=len(result.get('results',[])),
   resultSetSize=result.get('resultSetSize'),requests=t.requests)))
 for item in result.get('results',[]):
  resource=item['resource'];metadata=item['metadata']
  print(json.dumps(dict(name=resource['name'],id=resource['id'],domain=metadata['domain'],
    provenance=resource.get('provenance'),type=resource['type'],
    dates=[f for f in resource.get('columns_field_name',[]) if re.search('appl|submi|receiv|filed',f,re.I)],
    roles=[f for f in resource.get('columns_field_name',[]) if re.search('owner|applic|contact|phone|email|contract',f,re.I)])))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
