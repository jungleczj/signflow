"""Only six newly proven exact-record original reads, grouped by public origin."""
from pathlib import Path
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_primary_contacts import run_manifest
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
plan=json.loads((D/'parent-site-plan-1220/plan.private.json').read_bytes())
assert plan['counts']['READY_MANIFEST']==10
groups=defaultdict(list)
for i,e in enumerate(plan['entries']):
 if e['action']=='READY_MANIFEST' and e['manifest']['binding'].get('originalSiteProof'):
  groups[urlsplit(e['manifest']['binding']['url']).netloc].append((i,e))
assert sum(map(len,groups.values()))==6
os.umask(0o077);out=D/'parent-site-actual-1220';out.mkdir(mode=0o700,exist_ok=False)
def run(entries):
 result=[];stopped=False
 for i,e in entries:
  b=e['manifest']['binding'];base=dict(index=i+1,leadId=b['leadId'],sourceId=b['sourceId'],cloudWrites=0)
  if stopped:result.append(dict(base,outcome='NOT_RUN',reason='PRIOR_ORIGIN_UNAVAILABLE'));continue
  try:
   r=run_manifest(e['manifest'],out/f'entry-{i+1:04d}')
   result.append(dict(base,outcome=r['outcome'],requests=r['transportRequests'],subjects=r.get('originalSubjectCount'),
    contacts=r.get('originalContactCount'),surfaceStatus=r.get('surfaceStatus'),archiveCommands=len(r['archiveCommands']),
    archiveCommitted=r['archiveCommitted'],failures=r['transportFailures'],stops=r['transportStops']))
   stopped=bool(r['transportFailures'] or r['transportStops'] or r['outcome'] in ('NOT_ALLOWED','UNAVAILABLE'))
  except (ValueError,KeyError,TypeError,OSError) as error:
   result.append(dict(base,outcome='UNAVAILABLE',errorClass=type(error).__name__));stopped=True
 return result
with ThreadPoolExecutor(max_workers=2) as pool:results=[r for g in pool.map(run,groups.values()) for r in g]
print(json.dumps(dict(results=results,plannedOriginalReads=6,cloudWrites=0,sourceActivated=False,allCitiesComplete=False),sort_keys=True))
