"""Synthetic-only incremental CLI proof; no real network/DB/Git calls."""
from datetime import datetime,timezone
from hashlib import sha256
import inspect,json,os
from pathlib import Path
import subprocess,sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/incremental-runtime-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from run_incremental_discovery import plan_incremental_discovery,run_incremental_discovery

checks=[]
for name,pattern in [('targeted','test_run_incremental_discovery.py'),('contacts','test_*.py')]:
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    result=subprocess.run(command,cwd=root,capture_output=True,text=True,
                          env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    log=Path(str(base)+'.'+name+'.txt');log.write_text(result.stdout+result.stderr)
    checks.append({'check':name,'command':command,'exitCode':result.returncode,'log':str(log.relative_to(root))})
    if result.returncode:raise SystemExit('Test failure; inspect safe log')

cli_command=[sys.executable,'-S','scripts/contacts/run_incremental_discovery.py','--help']
cli=subprocess.run(cli_command,cwd=root,capture_output=True,text=True)
assert cli.returncode==0
checks.append({'check':'standard-library-cli','command':cli_command,'exitCode':cli.returncode})
sources=[]
for name in ('run_incremental_discovery.py','test_run_incremental_discovery.py'):
    path=root/'scripts/contacts'/name;content=path.read_text();compile(content,str(path),'exec')
    assert content.endswith('\n') and all(x.rstrip()==x for x in content.splitlines())
    sources.append({'path':str(path.relative_to(root)),'sha256':'sha256:'+sha256(path.read_bytes()).hexdigest()})
proof={'evidenceLabel':'OBSERVED / synthetic real-transport boundary tests; no external network',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),
       'planSignature':str(inspect.signature(plan_incremental_discovery)),
       'runSignature':str(inspect.signature(run_incremental_discovery)),
       'checks':checks,'sourceHashes':sources,'syntaxAndWhitespaceExitCode':0,
       'integrationEvidence':['Recent durable checkpoint drives actual scanner URL application date [2026-12-04,2026-12-11).',
                              'Weekly last_full_scan selects thirty-day [2026-11-11,2026-12-11) source request.',
                              'Saved daily recipe completes seven real mocked-HTTP day URLs with robots+7 requests, original maxPages60/requestLimit64 unchanged.',
                              'Zero candidates still save immutable [] response and candidate-facts.json []; full original registry replays packet successfully.',
                              'Old source-version checkpoint is validated then ignored for the new Scope; baseline selected.',
                              'Only selected logical-source routes are used in an in-memory view; original registry remains byte-equivalent as data.',
                              'Malformed/non-durable/future/wrong-project/denied/paused/unrouted/unqualified/budget-bad inputs reject before HTTP.',
                              '403 and partial page budget preserve STOPPED/PARTIAL outcomes and never claim archive/watermark advancement.'],
       'checkpointSnapshotContract':{'projectRef':'cqgahycxekkmjgowwldo','capturedAt':'aware UTC',
         'checkpoints':'array of full snake-case DB rows with durable_committed:true from reviewed committed readback',
         'wrappers':['direct object','rows[0].snapshot'],'futureRows':'rejected','olderVersionRows':'not used for current scope'},
       'limitations':['No source revision field: daily seven-day overlap plus weekly thirty-day reconciliation, not a complete change feed.',
                      'Registry exports lacking PostgreSQL configurationHash bind the existing immutable source id/version/Scope; final DB CAS must still verify current PG configuration hash.',
                      'durable_committed is reviewed snapshot provenance metadata, not a new database column or cryptographic assertion.',
                      'Actual production NOLA incremental read and durable checkpoint advancement remain root-owned follow-up.'],
       'realNetworkRequests':0,'cloudWrites':0,'gitWrites':0,'checkpointsAdvanced':0,'archiveCommitted':False,'sourcesActivated':0}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'checks':[{'check':x['check'],'exitCode':x['exitCode']} for x in checks],
                  'realNetworkRequests':0,'cloudWrites':0,'checkpointsAdvanced':0}))
