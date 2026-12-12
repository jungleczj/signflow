"""Bounded existing-registry six-origin refresh, using the existing incremental CLI.

No SQL, cloud writes, activation or outbound. stdout is safe source/count metadata.
Actual CLI output and source values are confined to private files.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,os,subprocess,sys
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[2]
base=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
plans=json.loads((base/'plans.private.json').read_text())
registry=json.loads((base/'registry.private.json').read_text())['rows'][0]['registry']
sources={s['id']:s for s in registry['sources']}
assert len(plans)==6 and sum(p['requestLimit'] for p in plans)==64
assert len({urlsplit(sources[p['selectedSourceId']]['endpoint']).netloc for p in plans})==6
out=base/'runs';out.mkdir(mode=0o700,exist_ok=False)
def run(plan):
 sid=plan['selectedSourceId'];report=out/(str(sid)+'-report.private.json')
 command=[sys.executable,str(ROOT/'scripts/contacts/run_incremental_discovery.py'),
 '--registry',str(base/'registry.private.json'),'--checkpoint-snapshot',str(base/'checkpoints.private.json'),
 '--source-key',plan['selectedSourceKey'],'--region',plan['selectedRegionKey'],
 '--raw-directory',str(out/(str(sid)+'-raw')),'--report',str(report),'--review']
 with os.fdopen(os.open(out/(str(sid)+'-stdout.private.json'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stdout,\
      os.fdopen(os.open(out/(str(sid)+'-stderr.private.log'),os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stderr:
  try:process=subprocess.run(command,stdout=stdout,stderr=stderr,timeout=180);code=process.returncode
  except subprocess.TimeoutExpired:code=124
 if report.exists():
  r=json.loads(report.read_text());reads=r.get('reads',[])
  safe={k:r.get(k) for k in ('selectedSourceId','selectedSourceKey','selectedRegionKey','mode','since','throughExclusive','outcome','reason','requests','allPagesComplete')}
  safe.update(exitCode=code,recordCount=sum(x.get('recordCount',0) for x in reads),candidateCount=sum(x.get('candidateCount',0) for x in reads))
 else:safe={'selectedSourceId':sid,'outcome':'STOPPED','reason':'NO_COMPLETE_RUN_REPORT','exitCode':code}
 print(json.dumps(safe),flush=True);return safe
with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(run,plans))
summary={'label':'OBSERVED_ACTUAL_EXISTING_CLI','origins':6,'concurrency':2,'requestUpperBound':64,
 'results':results,'cloudWrites':0,'checkpointsAdvanced':0,'contactsPublished':0}
with os.fdopen(os.open(base/'run-safe-summary.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(summary,f,indent=2)
