"""Safe local proof; no record/contact values, SQL, network or Git actions."""
from datetime import date, datetime, timezone
from hashlib import sha256
import inspect
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
base = root / '.scratch/discovery-task-150/discovery-archive-packet-20261210'
sys.path.insert(0, str(root/'scripts/contacts'))
from discovery_archive_packet import build_packet
from fixed_source_scan import ScanError

checks = []
for label, pattern in [('targeted', 'test_discovery_archive_packet.py'), ('contacts', 'test_*.py')]:
    command = [sys.executable, '-m', 'unittest', 'discover', '-s', 'scripts/contacts', '-p', pattern]
    result = subprocess.run(command, cwd=root, capture_output=True, text=True,
                            env={**__import__('os').environ, 'PYTHONDONTWRITEBYTECODE': '1'})
    log = Path(str(base)+f'.{label}.txt'); log.write_text(result.stdout+result.stderr)
    checks.append({'check': label, 'command': command, 'exitCode': result.returncode,
                   'log': str(log.relative_to(root))})
    if result.returncode:
        raise SystemExit('Verification failed; inspect saved safe test log')

sources=[]
for name in ('discovery_archive_packet.py', 'test_discovery_archive_packet.py'):
    path = root/'scripts/contacts'/name; content=path.read_text()
    compile(content, str(path), 'exec')
    assert content.endswith('\n') and all(line.rstrip()==line for line in content.splitlines())
    sources.append({'path':str(path.relative_to(root)), 'sha256':sha256(path.read_bytes()).hexdigest()})

snapshot=root/'.scratch/discovery-task-150/source-config-final-20261210.json'
registry=json.loads(snapshot.read_text())['rows'][0]['registry']
replays=[]
for name in ('task150-nola-db-repeat-20261209', 'task150-city-readiness-20261210'):
    paths=list((root/'private/discovery-contact-review-20261205'/name).glob('*/manifest.json'))
    assert len(paths)==1
    manifest=paths[0]; entries=json.loads(manifest.read_text()); final=entries[-1]
    inputs=dict(capture_directory=manifest.parent, region_key=final['regionKey'], source_key=final['sourceKey'],
                source_id=335, source_version=final['sourceVersion'],
                manifest_hash='sha256:'+sha256(manifest.read_bytes()).hexdigest(),
                since=date.fromisoformat(final['since']), through=date.fromisoformat(final['through']), mode='REVIEW')
    item={'input':name,'manifestHash':inputs['manifest_hash'],'sourceId':335,
          'sourceVersion':final['sourceVersion'],'since':final['since'],'throughExclusive':final['through'],
          'candidateFactsPresent':manifest.with_name('candidate-facts.json').exists(), 'packetWritten':False}
    try:
        packet=build_packet(registry, **inputs)
        item.update(outcome='VALIDATED_PRIVATE_PACKET', status=packet['status'],
                    records=len(packet['records']),candidates=len(packet['candidates']),
                    allPagesComplete=packet['scan']['allPagesComplete'],
                    packetCanonicalHash='sha256:'+sha256(json.dumps(packet,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()).hexdigest())
    except ScanError as error:
        item.update(outcome='REJECTED', reason=str(error))
    replays.append(item)
assert replays[0]['records']==56 and replays[0]['candidates']==4
assert replays[1]['reason']=='PACKET_CAPTURE_FILE_REQUIRED'
proof={'evidenceLabel':'OBSERVED / local deterministic replay and tests; OUR DESIGN packet contract',
       'verifiedAt':datetime.now(timezone.utc).isoformat(), 'signature':str(inspect.signature(build_packet)),
       'snapshot':str(snapshot.relative_to(root)),'snapshotHash':'sha256:'+sha256(snapshot.read_bytes()).hexdigest(),
       'checks':checks,'syntaxAndWhitespaceExitCode':0,'sourceHashes':sources,'realCaptureReplays':replays,
       'limitations':['No SQL/archive execution, source activation, checkpoint or publication.',
                      'Caller-pinned reviewed manifest digest authenticates the local observation metadata; capture files are not source-signed.',
                      'HTML_TABLE rejected because original HTML-to-row extraction is not proven by this packet contract.',
                      'Austin project labels are preserved, site address remains null/SITE_NOT_PROVEN.',
                      'New NOLA3 readiness capture has no original candidate-facts.json and is rejected.'],
       'cloudWrites':0,'networkRequests':0,'gitWrites':0,'sourcesActivated':0,'checkpointsAdvanced':0,
       'contactOrRecordValuesInPublicOutput':False}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'checks':[{'check':x['check'],'exitCode':x['exitCode']} for x in checks],
                  'realReplays':[{'input':x['input'],'outcome':x['outcome']} for x in replays], 'cloudWrites':0}))
