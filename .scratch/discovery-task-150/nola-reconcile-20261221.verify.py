"""Compare actual weekly candidates to immutable archived rows, without moving the checkpoint."""
from datetime import date
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
import base64
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import build_packet, _hash
from primary_backfill import normalize

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
db = json.loads((D / 'registered-current-1221.private.json').read_bytes())['rows'][0]
run = json.loads((D / 'nola-incremental-1221.private.json').read_bytes())
assert run['mode'] == 'RECONCILE' and run['outcome'] == 'COMPLETE' and run['allPagesComplete']
checkpoint, = db['snapshot']['checkpoints']
assert checkpoint['source_id'] == 335 and checkpoint['revision'] == run['checkpointReference']['revision']
directory, = (D / 'nola-incremental-1221').iterdir()
manifest_hash = _hash((directory / 'manifest.json').read_bytes())
source = next(s for s in db['registry']['sources'] if s['id'] == 335)
packet = build_packet(db['registry'], capture_directory=directory, region_key=run['selectedRegionKey'],
    source_key=source['key'], source_id=source['id'], source_version=source['version'], manifest_hash=manifest_hash,
    since=date.fromisoformat(run['since']), through=date.fromisoformat(run['throughExclusive']), mode='REVIEW')
id_field = source['configuration']['scanRecipe']['idField']
old_scope = json.loads((D / 'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
parents = {i['parent']['source_record_id']: i for i in old_scope['leads'] if i['parentSourceKey'] == source['key']}

def page_rows(data):
    return data if isinstance(data, list) else [item['attributes'] for item in data['features']]

def distance(first, second):
    a, b = (radians(float(row['latitude'])) for row in (first, second))
    delta = radians(float(second['longitude']) - float(first['longitude']))
    return round(6371008 * 2 * asin(sqrt(sin((b-a)/2)**2 + cos(a)*cos(b)*sin(delta/2)**2)))

current = {}
for page in packet['responses'][1:]:
    body = base64.b64decode(page['bodyBase64'], validate=True)
    assert _hash(body) == page['rawHash']
    for row in page_rows(json.loads(body)):
        current[row[id_field]] = row
facts = json.loads((directory / 'candidate-facts.json').read_bytes())
summaries = []
for fact in facts:
    record_id = fact['recordId']
    original = parents[record_id]
    parent = original['parent']
    body = base64.b64decode(parent['raw_payload']['body'], validate=True)
    assert _hash(body) == parent['raw_hash']
    prior, = [row for row in page_rows(json.loads(body)) if row[id_field] == record_id]
    row = current[record_id]
    changed = sorted(k for k in set(row) | set(prior) if row.get(k) != prior.get(k))
    normalized_prior = normalize(prior['address'])
    normalized_current = normalize(row['address'])
    suffix = normalized_current.removeprefix(normalized_prior + ' ') if normalized_current.startswith(normalized_prior + ' ') else ''
    summaries.append(dict(leadId=original['lead']['id'], appliedOn=fact['facts']['appliedOn'],
        parentRecordId=parent['id'], changedFields=changed, rowEquivalent=not changed,
        addressChanged=normalized_prior != normalized_current, addedUnitMarker=bool(re.match(r'^(suite|ste|unit|apt)\b',suffix,re.I)),
        coordinateShiftMeters=distance(prior,row), outcome='PENDING_EXISTING_LEAD_REVIEW' if changed else 'EXACT_PARENT_ROW'))
assert len(summaries) == run['reads'][0]['candidateCount'] == 2
assert sum(not s['rowEquivalent'] for s in summaries) == 1
print(json.dumps(dict(mode=run['mode'], since=run['since'], throughExclusive=run['throughExclusive'],
    sourceId=335, applicationRows=len(current), candidates=summaries, manifestHash=manifest_hash,
    checkpointRevisionUnadvanced=checkpoint['revision'], reason='CURRENT_ROW_CONFLICTS_WITH_IMMUTABLE_PARENT',
    requests=run['requests'], newLeads=0, cloudWrites=0),sort_keys=True))
