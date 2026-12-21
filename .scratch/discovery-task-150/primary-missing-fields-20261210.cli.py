"""Controlled local CLI check; fixtures and receipt are synthetic, no live writes."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_backfill import process_primary_document
from test_primary_backfill import BODY, job


email = b'<tr><td>Contact Email</td><td>fixture-builder@example.invalid</td></tr>'
phone = b'<tr><td>Contact Phone Number</td><td>2125550140</td></tr>'
bodies = [BODY, BODY.replace(phone, email), BODY.replace(b'</table>', email+b'</table>'),
          BODY, BODY+b'<a href="/Documents/permit.pdf">Attachment</a>', BODY]
with TemporaryDirectory(prefix='primary-missing-fields-') as directory:
    runroot = Path(directory)
    jobs = []
    for index, body in enumerate(bodies, 1):
        rawfile = str(index)+'.html'
        (runroot / rawfile).write_bytes(body)
        item = job(leadId=index, rawFile=rawfile, rawHash='sha256:'+sha256(body).hexdigest())
        if index == 4:
            item['surfaces'] = {**item['surfaces'], 'CONTACTS':'NOT_RUN'}
        jobs.append(item)
    archived = process_primary_document(jobs[-1], bodies[-1])
    manifest = runroot / 'manifest.json'
    manifest.write_text(json.dumps({'jobs':jobs, 'committedReceipts':{
        '6':{'fingerprint':archived['fingerprint'], 'archiveCommitted':True}}}))
    output = runroot / 'result.json'
    executed = subprocess.run([sys.executable, str(ROOT / 'scripts/contacts/primary_backfill.py'),
        '--manifest', str(manifest), '--output', str(output)], capture_output=True, text=True,
        env={**os.environ, 'PYTHONDONTWRITEBYTECODE':'1'})
    assert executed.returncode == 0, executed.stderr
    summary = json.loads(executed.stdout)
    assert summary == {'jobs':6, 'directContactRows':6, 'externalLookupRequired':3,
                       'unchangedCommitted':1, 'cloudWrites':0}, summary
    results = json.loads(output.read_text())['results']
    expected = [(['email'], True), (['phone'], True), ([], False),
                ([], False), ([], False), (['email'], True)]
    for result, (missing, needs) in zip(results, expected):
        assert result['missingFields'] == missing and result['needsExternalLookup'] == needs
    assert output.stat().st_mode & 0o777 == 0o600
    record = {'status':'PASS', 'kind':'CONTROLLED_LOCAL_CLI_FIXTURES_NOT_LIVE_ARCHIVE',
        'command':'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/primary-missing-fields-20261210.cli.py',
        'exitCode':executed.returncode, 'summary':summary, 'outputMode':'0600',
        'networkRequests':0, 'cloudWrites':0, 'syntheticReceiptUsedForControl':True,
        'results':[{key:r[key] for key in ('leadId','outcome','surfaceStatus','missingFields','needsExternalLookup')} for r in results]}
    Path(__file__).with_suffix('.json').write_text(json.dumps(record, indent=2)+'\n')
    print(json.dumps({'status':record['status'], **summary}))
