"""Final read-only schema/ACL/UTF8 evidence; no PostgreSQL execution."""
from datetime import datetime,timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'.scratch/discovery-task-150/checkpoint-schema-review-20261211.final'
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from incremental_search import Scope

paths=['supabase/schemas/176_discovery_scan_checkpoints.sql','scripts/contacts/incremental_search.py',
       'scripts/db/discovery-scan-checkpoints-contract.test.mjs','supabase/schemas/149_discovery_source_contacts.sql']
before={p:'sha256:'+sha256((ROOT/p).read_bytes()).hexdigest()for p in paths}
sql=(ROOT/paths[0]).read_text()
scope_checks=[]
for source,region in [('fixture-source','US:XX:CITY:FIXTURE'),
                      ('fixture-quote"slash\\','US:XX:CITY:FIXTURE'),
                      ('fixture-caf\u00e9','US:XX:CITY:FIXTURE')]:
    expected='{"region_key":'+json.dumps(region,ensure_ascii=False)+',"source_key":'+json.dumps(source,ensure_ascii=False)+',"source_version":2,"stream":"APPLICATIONS"}'
    actual=Scope(source,2,region,'APPLICATIONS').key()
    modeled=sha256(expected.encode()).hexdigest()
    assert actual==modeled
    scope_checks.append({'sourceKey':source,'pythonScopeKey':actual,'modeledSqlFormatHash':modeled,'match':True})
assert Scope('fixture-source',2,'US:XX:CITY:FIXTURE','APPLICATIONS').key()=='0ee9f6c25bb43accf86f39d322a2d19e21b115e74f2c862de2ac24ce73c62a3e'
command=['node','--test','scripts/db/discovery-scan-checkpoints-contract.test.mjs']
run=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
Path(str(BASE)+'.tests.txt').write_text(run.stdout+run.stderr)
after={p:'sha256:'+sha256((ROOT/p).read_bytes()).hexdigest()for p in paths}
fact={'evidenceLabel':'OBSERVED source/Node/Python; INFERRED SQL semantics and ACL applicability',
      'reviewedAt':datetime.now(timezone.utc).isoformat(),'sourceHashes':after,
      'snapshotStableDuringEvidenceRun':before==after,
      'scopeChecks':scope_checks,'asciiFixtureUnchanged':True,
      'structuralTest':{'command':command,'exitCode':run.returncode,'tests':1,
                        'log':str(Path(str(BASE)+'.tests.txt').relative_to(ROOT))},
      'staticReviewConclusion':{'p0Found':False,'p1BlockingCurrentNolaBaselineFound':False,
                               'immutableTableRowLocksRemoved':True,
                               'remainingLockedTablesHaveRepoServiceUpdateAcl':True,
                               'allPrivateHelperExecuteGrantedToServiceRole':True,
                               'zeroCandidateArrayAccepted':True,
                               'missingObservedAtOrReceiptRawDeltaRejects':True,
                               'receiptAppendOnlyAndRequiredAtCommit':True,
                               'candidateOldParentExactRowEqualityRetained':True,
                               'noPublicApiOrTenantCreation':True},
      'residualLimits':['Static review is not database authorization/runtime verification.',
                        'Candidate ID array remains bounded to 50; current 3-candidate baseline is within scope.',
                        'page_context nested extras are not schema-whitelisted; writer must continue safe ID/date-only generation.',
                        'Reader/renderer remains responsible for full source cursor/window/order semantics beyond terminal-row DB guard.'],
      'databaseCalls':0,'networkCalls':0,'gitCalls':0,'sharedFilesEdited':0,'migrationExecuted':False}
Path(str(BASE)+'.json').write_text(json.dumps(fact,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({'schemaHash':after[paths[0]],'structuralTestExit':run.returncode,
                  'scopeUtf8Fixtures':3,'allScopeParity':True,'snapshotStable':before==after,
                  'staticP0Found':False,'staticP1ForCurrentNolaBaselineFound':False,'dbRuntimeVerified':False}))
