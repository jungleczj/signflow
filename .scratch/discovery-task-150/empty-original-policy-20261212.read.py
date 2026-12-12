"""Read only the exact already-registered policy URL, no redirect or original retry."""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_primary_contacts import PublicOriginalTransport
from primary_structured_runner import primary_row_request
base=ROOT/'private/discovery-contact-review-20261205/fixed-contact-pipeline-20261212'
m=json.loads((base/'live-db-manifest.private.json').read_text());b=m['binding']
s=next(s for s in m['registry']['sources'] if s['id']==b['sourceId'])
b={**b,'url':primary_row_request(s,b)}
t=PublicOriginalTransport(base/'policy-review-run',s,b)
r=t(s['permissionUrl'],timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
t.save('policy-summary.private.json',json.dumps({k:v for k,v in r.items() if k!='body'}).encode())
print(json.dumps({'requests':t.requests,'httpStatus':r.get('status'),'outcome':r.get('outcome'),
 'bytes':len(r.get('body',b'')),'stops':t.stops,'failures':t.failures,'cloudWrites':0}))
