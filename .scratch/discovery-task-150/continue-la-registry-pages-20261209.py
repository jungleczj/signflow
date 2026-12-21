from pathlib import Path
from urllib.parse import urlsplit,parse_qs,urlencode
import urllib.robotparser,json,sys
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
base=Path('private/discovery-contact-review-20261205/task150-la-business-registry-20261209');old=json.loads((base/'manifest.json').read_text());first=Path('private/discovery-contact-review-20261205/task150-la-business-cohort-20261209');previous=json.loads((first/'manifest.json').read_text());page=previous[-1];batch=json.loads((first/page['rawFile']).read_bytes());assert len(batch)==1000
rows=list(batch);seen={v['location_account'] for v in rows};assert len(seen)==1000 and [r['location_account'] for r in rows]==sorted(seen)
parts=urlsplit(page['url']);args={k:v[0] for k,v in parse_qs(parts.query).items()};predicate=args['$where'];last=rows[-1]['location_account']
t=PublicReadTransport(Path('private/discovery-contact-review-20261205/task150-la-business-pages-20261209'),request_limit=8);t.requests=4;t.origin=parts
rp=urllib.robotparser.RobotFileParser();rp.parse((base/old[0]['rawFile']).read_text().splitlines());t.robots=rp
out={'priorRequests':4,'totalRequestCap':8,'cloudWrites':0,'allPagesComplete':False}
try:
 for page_number in range(2,6):
  query=dict(args);query['$where']='('+predicate+") AND location_account > '"+last.replace("'","''")+"'";url='https://data.lacity.org/resource/6rrh-rzua.json?'+urlencode(query)
  response=t.read(url);t.capture({**response,'url':url,'kind':'REGISTRY_COMMERCIAL_ADDRESS_BATCH','page':page_number,'targetCount':17,'identityDateCutoff':None})
  if response['status']!=200:raise RuntimeError('SOURCE_HTTP_'+str(response['status']))
  batch=json.loads(response['body']);assert isinstance(batch,list) and len(batch)<=1000
  for row in batch:
   key=row['location_account'];assert isinstance(key,str) and key>last and key not in seen
   seen.add(key);last=key;rows.append(row)
  if len(batch)<1000:out.update(outcome='COMPLETE_REGISTRY_BATCH_PENDING_STORE_REVIEW',allPagesComplete=True);break
 else:out.update(outcome='PARTIAL_BUDGET')
except Exception as error:out.update(outcome='STOPPED',reason=str(error) if isinstance(error,RuntimeError) else type(error).__name__)
out.update(requests=t.requests,capturedRecords=len(rows))
if out['allPagesComplete']:
 path=t.directory/'registry-rows.private.json';path.write_text(json.dumps(rows));path.chmod(0o600)
Path('.scratch/discovery-task-150/la-business-pages-20261209.json').write_text(json.dumps(out,indent=2));print(json.dumps(out))
