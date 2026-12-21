"""Synthetic-only local checkpoint proof; no SQL/database/network/Git action."""
from datetime import datetime,timezone
from hashlib import sha256
import inspect,json,os
from pathlib import Path
import subprocess,sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/checkpoint-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_checkpoint import build_checkpoint_plan,render_checkpoint_sql
import test_discovery_archive_packet as fixture

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()

checks=[]
for name,pattern in [('targeted','test_discovery_checkpoint.py'),('contacts','test_*.py')]:
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    result=subprocess.run(command,cwd=root,capture_output=True,text=True,
                          env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    path=Path(str(base)+'.'+name+'.txt');path.write_text(result.stdout+result.stderr)
    checks.append({'check':name,'command':command,'exitCode':result.returncode,'log':str(path.relative_to(root))})
    if result.returncode:raise SystemExit('Verification failure; inspect saved safe log')

helper=fixture.ArchivePacketTest();helper.setUp()
try:
    helper.capture();packet=helper.build();s=packet['source'];r=packet['region'];raw=canonical(packet)
    preflight={'projectRef':'cqgahycxekkmjgowwldo',
      'source':{'id':s['id'],'key':s['key'],'version':s['version'],'status':s['status'],'permission':s['permission'],
                'permissionUrl':'https://data.example.gov/policy','configurationHash':'sha256:'+'0'*64,'latest':True},
      'region':{'id':r['id'],'key':r['key']},'previousCheckpoint':None,
      'candidateBindings':[{'applicationRecordId':'1','leadId':101,'parentRecordId':201}]}
    args=dict(packet_bytes=raw,expected_packet_hash=digest(raw),preflight=preflight,
              actor_key='system:checkpoint-fixture',idempotency_key='task150:checkpoint:fixture:v1')
    plan=build_checkpoint_plan(**args);sql=render_checkpoint_sql(**args)
    assert sql==render_checkpoint_sql(**args)
    proof_sql=Path(str(base)+'.synthetic.sql')
    proof_sql.write_text('-- SYNTHETIC CONTRACT PROOF ONLY; DO NOT EXECUTE AGAINST A REAL DATABASE.\n'+sql)
    page_payload=plan['pages'][0]['payload']
    assert all(k not in page_payload for k in ('observedAt','packetHash','idempotencyKey','actorKey','commandHash'))
    sample={'scopeKey':plan['scopeKey'],'dataPages':len(plan['pages']),'candidateBindings':len(plan['candidates']),
            'completedThrough':plan['completedThrough'],'windowThrough':plan['windowThrough'],
            'lastFullScan':plan['lastFullScan'],'expectedRevision':plan['expectedRevision'],
            'stablePageId':plan['pages'][0]['recordId'],'stablePagePayloadHash':digest(canonical(page_payload)),
            'commandHash':plan['commandHash'],'sqlHash':digest(sql.encode()),'sqlBytes':len(sql.encode())}
finally:helper.doCleanups()

sources=[]
for name in ('discovery_checkpoint.py','test_discovery_checkpoint.py'):
    path=root/'scripts/contacts'/name;content=path.read_text();compile(content,str(path),'exec')
    assert content.endswith('\n') and all(x.rstrip()==x for x in content.splitlines())
    sources.append({'path':str(path.relative_to(root)),'sha256':digest(path.read_bytes())})
proof={'evidenceLabel':'OUR DESIGN / synthetic-only checkpoint renderer; OBSERVED local tests',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'signature':str(inspect.signature(render_checkpoint_sql)),
       'checks':checks,'sourceHashes':sources,'syntaxAndWhitespaceExitCode':0,'syntheticSample':sample,
       'limits':{'packetBytes':8000000,'dataPages':60,'candidates':50},
       'safety':['Packet passes shared exact-byte/source-recipe reviewer validation.',
                 'All candidate bindings exact once; existing parent body row JSONB equivalence and lead application/qualification/planned-use checked before page insert.',
                 'Page payload is stable across observation/intent/global-window/page-index, canonical body key; occurrence page_context and receipt.pageContexts preserve each scan.',
                 'Watermark uses latest actual DATA response UTC, never tomorrow date-only window boundary.',
                 'Previous scope/revision/command hash CAS; monotonic point; immutable receipt lookup replays historical commands before current-point CAS without INSERT/UPDATE.',
                 'Only private.discovery_records DATA pages, private.discovery_scan_checkpoints and immutable private.discovery_scan_receipts may be written.',
                 'New source version has a new Scope key; old logical-source parents may be reused only when exact unchanged rows match.'],
       'knownRuntimeBoundary':'No PostgreSQL syntax/execution or actual checkpoint persistence verified by this subtask; root owns schema176 and current preflight, execution, replay and denied-binding proofs.',
       'actualPacketsUsed':0,'cloudWrites':0,'networkRequests':0,'gitWrites':0,'leadContactTenantSourceWrites':0}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'checks':[{'check':x['check'],'exitCode':x['exitCode']} for x in checks],
                  'syntheticDataPages':sample['dataPages'],'syntheticCandidates':sample['candidateBindings'],'cloudWrites':0}))
