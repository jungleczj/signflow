"""Read-only checkpoint review evidence; no DB, network, Git or shared edits.

Scope.key executes the real pure Python implementation. SQL JSON bytes below
are an explicitly labeled local model of format/to_json, not a PostgreSQL run.
"""
from datetime import datetime,timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'.scratch/discovery-task-150/checkpoint-schema-review-20261211'
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from incremental_search import Scope


def hashes():
    return {p:'sha256:'+sha256((ROOT/p).read_bytes()).hexdigest() for p in (
        'supabase/schemas/176_discovery_scan_checkpoints.sql',
        'scripts/db/discovery-scan-checkpoints-contract.test.mjs',
        'scripts/contacts/incremental_search.py','supabase/schemas/149_discovery_source_contacts.sql')}


before=hashes()
fixtures=[]
for source_key,region_key in [('fixture-source','US:XX:CITY:FIXTURE'),
                               ('fixture-quote"slash\\','US:XX:CITY:FIXTURE'),
                               ('fixture-caf\u00e9','US:XX:CITY:FIXTURE')]:
    scope=Scope(source_key,2,region_key,'APPLICATIONS')
    modeled_pg=('{'+'"region_key":'+json.dumps(region_key,ensure_ascii=False)+
                ',"source_key":'+json.dumps(source_key,ensure_ascii=False)+
                ',"source_version":2,"stream":"APPLICATIONS"}')
    sql_hash=sha256(modeled_pg.encode()).hexdigest()
    fixtures.append({'sourceKey':source_key,'regionKey':region_key,'pythonScopeKey':scope.key(),
                     'modeledSqlFormatHash':sql_hash,'sameCanonicalBytes':scope.key()==sql_hash})
assert fixtures[0]['sameCanonicalBytes']and fixtures[1]['sameCanonicalBytes']
assert fixtures[2]['sameCanonicalBytes']is False
command=['node','--test','scripts/db/discovery-scan-checkpoints-contract.test.mjs']
run=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,
                   env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
Path(str(BASE)+'.tests.txt').write_text(run.stdout+run.stderr)
after=hashes()
sql=(ROOT/'supabase/schemas/176_discovery_scan_checkpoints.sql').read_text()
def lines(fragment):
    return [i for i,line in enumerate(sql.splitlines(),1)if fragment in line]
proof={'evidenceLabel':'OBSERVED local source/tests; INFERRED SQL behavior, no DB execution',
       'reviewedAt':datetime.now(timezone.utc).isoformat(),'sourceHashes':after,
       'snapshotStableDuringEvidenceRun':before==after,
       'structuralContractTest':{'command':command,'exitCode':run.returncode,'tests':1,
                                 'log':str(Path(str(BASE)+'.tests.txt').relative_to(ROOT))},
       'scopeCanonicalFixtures':fixtures,'postgresSqlActuallyExecuted':False,
       'currentStaticFacts':{
           'explicitNullEndpointRejectionPresent':'s.api_endpoint is null'in sql.lower(),
           'invokerFunction':'security invoker'in sql.lower(),
           'sourceShareLockLines':lines('where id=new.source_id for share'),
           'rawRecordShareLockLines':lines('where id=v_id for share'),
           'candidateParentShareLockLines':lines('for share of l,parent'),
           'candidateFamilyOnlyPredicateLines':lines('original.source_key=s.source_key'),
           'pageLoopLines':lines('foreach v_id in array new.page_record_ids'),
           'deleteGuardLines':lines("tg_op = 'DELETE'"),
           'candidateArrayBoundLines':lines('cardinality(candidate_lead_ids) between 0 and 50'),
           'forceRls':'force row level security'in sql.lower(),
           'noPublicApiFunction':'function api.'not in sql.lower()and'function public.'not in sql.lower()},
       'reviewInferences':{
           'noP0PublicExposureFound':True,
           'immutableTableRowLocksRequireUpdateAclForServiceRole':True,
           'sourceAndRawUpdateAclGrantedInSchema149':False,
           'emptyCandidateArrayIsLegal':True,'emptyPageReferenceArrayIsRejected':True,
           'fullPageSetAndExactCandidateEquivalenceRequireReviewedWriterProof':True,
           'sameIdempotencyDifferentCommandNotRejectedByCurrentTrigger':True,
           'unicodeScopeEncodingDiffersFromPythonDefaultEnsureAscii':True,
           'candidate51RejectedByCurrentDeclaredBound':True},
       'databaseCalls':0,'networkCalls':0,'gitCalls':0,'sharedFilesEdited':0,
       'cloudMigrationReviewedOrExecuted':False}
Path(str(BASE)+'.json').write_text(json.dumps(proof,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({'structuralTestExit':run.returncode,'snapshotStable':before==after,
                  'scopeFixtures':len(fixtures),'asciiParity':True,'unicodeParity':False,
                  'sqlRuntimeExecuted':False,'databaseCalls':0,'sharedFilesEdited':0}))
