"""Replay the exact Austin filing and render an unbound original-only archive."""
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from austin_pr_archive import capture, render_roles, role_plan
from austin_site_review import match_parcel, parcel_source, parcel_url, street_parts
from discovery_archive_packet import _hash, _instant
from discovery_archive_sql import PROJECT_REF, _validate_packet
from review_permit_cohort import TX, TX_EXPANDED, checks_for, parse_original, resolve

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
EVIDENCE = ROOT / '.scratch/discovery-task-150'
registry_bytes = (D / 'registered-current-1221.private.json').read_bytes()
registry = json.loads(registry_bytes)['rows'][0]['registry']
evidence = json.loads((EVIDENCE / 'austin-current-20261221.actual.json').read_bytes())
original_evidence = json.loads((EVIDENCE / 'austin-new-original-20261221.actual.json').read_bytes())
packet_bytes = (D / 'austin-current-20261221/packet.private.json').read_bytes()
assert _hash(registry_bytes) == evidence['registryHash']
assert _hash(packet_bytes) == evidence['privatePacketHash']
packet = json.loads(packet_bytes)
bindings = _validate_packet(packet)
region = packet['region']
source = resolve(registry, region['id'], TX)
assert registry['projectRef'] == PROJECT_REF and region['id'] == 87 and source == packet['source']
preflight_bytes = (D / 'austin-new-1221-before.private.json').read_bytes()
preflight = json.loads(preflight_bytes)['rows'][0]['result']
assert preflight['projectRef'] == PROJECT_REF and preflight['region'] == region['key'] and not preflight['rows']
assert timedelta(0) <= datetime.now(timezone.utc) - _instant(preflight['observedAt']) < timedelta(hours=4)
parent_hashes = set(preflight['sourceParentHashes'])
record_id, = [key for key in bindings if _hash(key.encode())[7:] not in parent_hashes]
parent, *_ = bindings[record_id]
parent_row = parent['rawPayload']
_, _, fields, where = checks_for(TX, [parent_row])[0]
url = source['endpoint'] + '?' + urlencode({'$select': fields, '$where': where, '$limit': 2})
original_dir = D / 'austin-new-original-1221'
original, rows = capture(original_dir, _hash((original_dir / 'manifest.json').read_bytes()), source, 'ORIGINAL_FIELDS', url)
assert original['rawHash'] == original_evidence['originalHash']
row, = rows
assert set(row) <= set(TX_EXPANDED) and row['folderrsn'] == record_id
parsed = parse_original(parent_row, rows)
parcel_dir = D / 'austin-new-parcel-1221'
reference, groups = capture(parcel_dir, _hash((parcel_dir / 'manifest.json').read_bytes()),
                            parcel_source(registry, 87), 'SITE_ONLY', parcel_url(rows))
assert reference['rawHash'] == original_evidence['siteHash']
assert not match_parcel(row, groups)
base, building, unit = street_parts(row['project_name'])
assert building and unit is None
assert sum(group.get('original_address1') == base for group in groups) == 1
assert not any(group.get('original_address1') == row['project_name'] for group in groups)
batch = dict(region=region, original=original, rows=rows, parsed={record_id: parsed})
plan = role_plan(batch, preflight)
entry, = plan['entries']
assert entry['parent'] is None and not entry['channels'] and entry['receiptKey'] is None
assert len(parsed['subjects']) == len(parsed['contacts']) == 2
assert not parsed['confidenceCalculated'] and not parsed['needsExternalLookup']
assert {parsed[key] for key in ('detailsStatus', 'contactsStatus', 'attachmentsStatus')} == {'NOT_RUN'}
sql = render_roles(batch, preflight).replace("set local timezone='UTC';", "set local timezone='UTC';\nset local role service_role;").encode()
out = D / 'austin-new-1221.reviewed.sql'
if out.exists():
    assert out.read_bytes() == sql and out.stat().st_mode & 0o077 == 0
else:
    with os.fdopen(os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(sql)
print(json.dumps(dict(sourceId=source['id'], sourceVersion=source['version'],
    actor=plan['actorKey'], organization=plan['organization'], idempotencyKey=plan['idempotencyKey'],
    sqlHash=_hash(sql), originalHash=original['rawHash'], captureTime=original['observedAt'],
    preflightHash=_hash(preflight_bytes), preflightTime=preflight['observedAt'], before=preflight['counts'],
    plannedRawAppend=1, plannedLeadAppend=0, plannedCandidateAppend=0, roles=2, phoneFields=2,
    exactCompleteAddress=False, siteStatus=parsed['siteStatus'], cloudWrites=0), sort_keys=True))
