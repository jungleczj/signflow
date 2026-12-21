"""Local-only renderer checks; public proof contains counts/hashes, never rows."""
from datetime import datetime, timezone
from hashlib import sha256
import inspect
import json
import os
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/discovery-archive-sql-20261210'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_sql import build_archive_plan,render_discovery_archive_sql

checks=[]
for name,pattern in [('targeted','test_discovery_archive_sql.py'),('contacts','test_*.py')]:
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    result=subprocess.run(command,cwd=root,capture_output=True,text=True,
                          env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    path=Path(str(base)+'.'+name+'.txt');path.write_text(result.stdout+result.stderr)
    checks.append({'check':name,'command':command,'exitCode':result.returncode,'log':str(path.relative_to(root))})
    if result.returncode:raise SystemExit('Test failure; inspect saved log')

sources=[]
for name in ('discovery_archive_sql.py','test_discovery_archive_sql.py'):
    p=root/'scripts/contacts'/name;text=p.read_text()
    compile(text,str(p),'exec')
    assert text.endswith('\n') and all(line.rstrip()==line for line in text.splitlines())
    sources.append({'path':str(p.relative_to(root)),'sha256':'sha256:'+sha256(p.read_bytes()).hexdigest()})

packet=root/'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
preflight=root/'.scratch/discovery-task-150/nola-common-archive-scope-20261210.json'
scope=json.loads(preflight.read_text())['rows'][0]['scope']
args=dict(packet_bytes=packet.read_bytes(),expected_packet_hash='sha256:'+sha256(packet.read_bytes()).hexdigest(),
          preflight=scope,actor_key='system:task150-common-archive',
          idempotency_key='task150:nola-common-scan-archive:20261210:v1')
plan=build_archive_plan(**args); sql=render_discovery_archive_sql(**args)
assert len(plan['items'])==3 and not plan['deferred']
assert all('body' in x['rawPayload'] and 'bodyBase64' not in x['rawPayload'] for x in plan['items'])
assert sql==render_discovery_archive_sql(**args)
private_sql=packet.with_name('archive-review-20261211.private.sql')
if private_sql.exists():
    assert private_sql.read_bytes()==sql.encode(),'Existing private SQL differs; never overwrite review artifact'
else:
    with os.fdopen(os.open(private_sql,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
        handle.write(sql.encode())
assert private_sql.stat().st_mode&0o777==0o600
proof={'evidenceLabel':'OBSERVED / local-only packet validation and deterministic SQL rendering',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'signature':str(inspect.signature(render_discovery_archive_sql)),
       'sourceHashes':sources,'checks':checks,'syntaxAndWhitespaceExitCode':0,
       'privatePacket':str(packet.relative_to(root)),'packetHash':args['expected_packet_hash'],
       'preflight':str(preflight.relative_to(root)),'preflightHash':'sha256:'+sha256(preflight.read_bytes()).hexdigest(),
       'preflightCheckedAt':scope['checkedAt'],'preflightCounts':scope['counts'],
       'privateSql':str(private_sql.relative_to(root)),'privateSqlMode':'0600',
       'sqlHash':'sha256:'+sha256(sql.encode()).hexdigest(),'sqlBytes':len(sql.encode()),
       'sourceId':plan['source']['id'],'sourceVersion':plan['source']['version'],'regionId':plan['region']['id'],
       'selectedCandidates':len(plan['items']),'deferred':len(plan['deferred']),
       'mappedCoordinatePairs':sum(x['latitude'] is not None for x in plan['items']),
       'canonicalRawBodyKey':True,'stableLogicalLeadKey':'sha256([source.key,region.key,recordId])',
       'cas':['project ref preflight','source id/key/version/status/current permission/url/latest',
              'PostgreSQL configuration::text hash and JSONB equality','region id/key/name/state',
              'DISCOVER route','full source field mappings','immutable existing raw and lead equality'],
       'limitations':['SQL not executed or parsed by a PostgreSQL runtime in this subtask; cloud apply/readback belongs to root.',
                      'Repeat SQL is deterministic and guarded for zero insert delta, but zero-delta runtime proof is pending actual execution.',
                      'New observations of an existing source record are explicitly deferred; incremental refresh/reparenting is not implemented.',
                      'Only selected candidate records are archived; the whole response body is retained privately per selected row.',
                      'No source activation, contact/tenant/Auth write, persistent receipt/checkpoint or public publication command.'],
       'cloudWrites':0,'networkRequests':0,'gitWrites':0,'contactOrRecordValuesInPublicOutput':False}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'checks':[{'check':x['check'],'exitCode':x['exitCode']} for x in checks],
                  'selectedCandidates':3,'sqlBytes':len(sql.encode()),'sqlHash':proof['sqlHash'],
                  'privateSql':str(private_sql.relative_to(root)),'cloudWrites':0}))
