"""Replay the stored Chicago append-version command against the actual DB snapshot."""
from copy import deepcopy
from pathlib import Path
import argparse
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_existing_receipt import receipt_from_existing_original
from primary_structured_runner import run_primary_rows
from discovery_archive_packet import _hash

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output-receipt', type=Path,
    help='Create a private, exclusive receipt for the existing runner --receipt argument.')
args = parser.parse_args()
plan = json.loads((D / 'parent-site-plan-1220/plan.private.json').read_bytes())
index, entry = next((i, e) for i, e in enumerate(plan['entries']) if e['leadId'] == 11)
manifest = entry['manifest']
binding = manifest['binding']
source = next(s for s in manifest['registry']['sources'] if s['id'] == binding['sourceId'])
capture = D / 'parent-site-actual-1220' / f'entry-{index+1:04d}'
result = json.loads((capture / 'result.private.json').read_bytes())
command, = result['archiveCommands']
body = (capture / command['captureReceipt']['rawFile']).read_bytes()
assert _hash(body) == command['rawHash']
existing = json.loads((D / 'parent-site-existing-after-1220.private.json').read_bytes())['rows'][0]['snapshot']
archived, = [item for item in existing['originals'] if item['leadId'] == 11]
scope = json.loads((D / 'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
lead = next(item['lead'] for item in scope['leads'] if item['lead']['id'] == 11)
parent = binding['originalSiteProof']['parent']
snapshot = dict(projectRef=existing['projectRef'], organization=existing['organization'],
    observedAt=existing['observedAt'], source=dict(source, latest=True), parent=parent,
    lead=dict(id=lead['id'], key=lead['lead_key'], regionKey=binding['regionKey'], parentRecordId=parent['id'],
        parentRecordHash=parent['raw_hash'], parentSourceRecordId=parent['source_record_id'],
        address=lead['address'], unit=lead['unit']), originals=[archived['record']], receipts=archived['receipts'])
old = json.loads((D.parent / 'chicago-primary-archive-20261211/manifest.private.json').read_bytes())
old_readback = json.loads((ROOT / '.scratch/discovery-task-150/chicago-primary-20261211.after-first.json').read_bytes())
history = dict(manifest=old, archiveSource=old_readback['rows'][0]['scope']['archiveSource'])
receipt = receipt_from_existing_original(manifest, result, original_body=body, snapshot=snapshot, archive_history=history)
assert receipt['archiveCommitted'] and receipt['fingerprint'] == result['fingerprint']
response = {k: command['record'][k] for k in ('url', 'status', 'observedAt', 'contentType')}
response['body'] = body
replayed = run_primary_rows(source, binding, transport=lambda *a, **k: response,
    capture=lambda envelope: command['captureReceipt'], receipt=receipt)
assert replayed['outcome'] == 'UNCHANGED_ARCHIVED' and not replayed['archiveCommands']
for mutate in (
    lambda h, s: h['manifest'].update(actorKey='system:changed'),
    lambda h, s: h['manifest']['source'].update(configurationHash='sha256:' + 'a' * 64),
    lambda h, s: h['archiveSource'].update(actorKey='system:changed'),
    lambda h, s: h['archiveSource'].update(configurationHash='sha256:' + 'c' * 64),
    lambda m, s: s['receipts'][0].update(notes='PRIMARY_ARCHIVE_V1:sha256:' + 'b' * 64),
    lambda m, s: s['originals'][0]['raw_payload']['primaryExtraction']['structuredRow']['capturedSource'].update(version=99),
):
    changed, altered_db = deepcopy(history), deepcopy(snapshot)
    mutate(changed, altered_db)
    try:
        receipt_from_existing_original(manifest, result, original_body=body, snapshot=altered_db, archive_history=changed)
    except ValueError:
        continue
    raise AssertionError('HISTORICAL_PROOF_TAMPER_ACCEPTED')
if args.output_receipt is not None:
    assert args.output_receipt.parent.stat().st_mode & 0o077 == 0
    with os.fdopen(os.open(args.output_receipt, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        json.dump(receipt, handle, sort_keys=True)
print(json.dumps(dict(outcome=replayed['outcome'], storedRawRecordId=receipt['storedRawRecordId'],
    storedCaptureSourceId=312, currentSourceId=source['id'], originalSubjects=replayed['originalSubjectCount'],
    originalContacts=replayed['originalContactCount'], archiveCommands=0, tamperCasesRejected=6,
    snapshotDate=existing['observedAt'], networkRequests=0, cloudWrites=0), sort_keys=True))
