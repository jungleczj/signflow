"""Run only ready current DB manifests; serial per origin, no cloud archive."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from collections import defaultdict
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_primary_contacts import run_manifest
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
P=D/'primary-batch-plan-1214';plan=json.loads((P/'plan.private.json').read_bytes())
assert plan['inputTargets']==48 and plan['counts']['READY_MANIFEST']==4
groups=defaultdict(list)
for index,entry in enumerate(plan['entries']):
 if entry['action']=='READY_MANIFEST':
  p=P/f'manifest-{index+1:04d}.private.json';m=json.loads(p.read_bytes())
  assert m==entry['manifest'];groups[urlsplit(m['binding']['url']).netloc].append((index,m))
os.umask(0o077);out=D/'primary-batch-actual-1214';out.mkdir(mode=0o700,exist_ok=False)
def read(items):
 results=[];stopped=False
 for index,m in items:
  base=dict(index=index+1,leadId=m['binding']['leadId'],sourceId=m['binding']['sourceId'],cloudWrites=0)
  if stopped:results.append(dict(base,outcome='NOT_RUN',reason='PRIOR_ORIGIN_FAILURE'));continue
  try:
   r=run_manifest(m,out/f'entry-{index+1:04d}')
   safe=dict(base,outcome=r['outcome'],requests=r['transportRequests'],archiveCommands=len(r['archiveCommands']),
    originalSubjects=r.get('originalSubjectCount'),originalContacts=r.get('originalContactCount'),
    surfaceStatus=r.get('surfaceStatus'),archiveCommitted=r['archiveCommitted'],
    transportFailures=r['transportFailures'],transportStops=r['transportStops'])
   stopped=bool(r['transportFailures'] or r['transportStops'] or r['outcome'] in ('UNAVAILABLE','NOT_ALLOWED'))
   results.append(safe)
  except Exception as e:
   results.append(dict(base,outcome='UNAVAILABLE',errorClass=type(e).__name__));stopped=True
 return results
with ThreadPoolExecutor(max_workers=2) as executor:results=[r for group in executor.map(read,groups.values()) for r in group]
summary=dict(inputTargets=48,executedManifests=sum(r.get('requests',0)>0 for r in results),results=results,
 cloudWrites=0,allCitiesComplete=False,generatedManifestIsNotArchivedContact=True)
print(json.dumps(summary,sort_keys=True))
