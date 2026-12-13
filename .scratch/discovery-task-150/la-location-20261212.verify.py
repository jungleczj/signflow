"""Offline proof of private LA capture and metadata-gated incremental selection."""
import collections
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _json, _hash
from la_location_lookup import lookup, scope, targets
from los_angeles_business_registry import review_registry_candidates


base = ROOT / 'private/discovery-contact-review-20261205'
directory = base / 'la-location-20261212'
evidence = ROOT / '.scratch/discovery-task-150'
read = _json((evidence / 'la-location-20261212.read.json').read_bytes())
replay = _json((evidence / 'la-location-20261212.replay.json').read_bytes())
assert replay == dict(read, status='REPLAY_MATCH', httpRequests=0)
assert directory.stat().st_mode & 0o777 == 0o700
assert all(not p.is_symlink() and p.stat().st_mode & 0o777 == 0o600 for p in directory.iterdir())
raw = (directory / 'result.private.json').read_bytes()
assert _hash(raw) == read['resultHash']
result = _json(raw)
manifest = _json((directory / 'manifest.json').read_bytes())
assert all(page['status'] == 200 for page in manifest)
meta = manifest[1]
meta_body = (directory / meta['rawFile']).read_bytes()
pages = [_json((directory / item['rawFile']).read_bytes()) for item in manifest[2:]]
rows = [r for page in pages for r in page]
assert len(rows) == 1187 == sum(len(v['rows']) for v in result['cache'].values())
assert len(rows) == len({r['location_account'] for r in rows})
as_of = datetime.fromisoformat(meta['observedAt']).date()
updated = datetime.fromtimestamp(read['rowsUpdatedAt'], timezone.utc)
items = targets(base / 'incremental-refresh-20261212', read['packetHash'], read['registryHash'])
assert len(items) == len(result['attempts']) == 17
for att, target in zip(result['attempts'], items):
    assert target == att['target']
    checked = review_registry_candidates(target, rows, as_of)
    assert att['outcome'] == checked['outcome']
    assert not att['canBind'] and att['currentTenant'] == 'UNKNOWN' and att['contactCount'] == 0
    for group in ('candidates', 'rejectedCandidates'):
        assert [{k: v for k, v in c.items() if k != 'sourceEvidence'} for c in att[group]] == checked[group]

old = (base / 'task150-la-identity-targets-v2-20261209.json').read_bytes()
assert _hash(old) == 'sha256:5b83717f750434bac50759d6818f39e212c710bfca25479f05842feb3c6f0dff'
old_ids = {r['permitNumber'] for r in _json(old)['rows'][0]['identity_targets']['targets']}
overlap = {scope(item) for item in items if item['recordId'] in old_ids}
assert len(overlap) == 10
calls = []


def metadata_only(kind, url):
    calls.append(kind)
    assert kind == 'SOURCE_METADATA' and url == meta['url']
    return meta_body, meta


repeat = lookup(items, metadata_only, prior=result)
assert calls == ['SOURCE_METADATA'] and repeat['requestedScopes'] == 0 and repeat['reusedScopes'] == 17
assert repeat['attempts'] == [dict(a, reused=True) for a in result['attempts']]

# Planning check only; never synthesize historical HTTP responses.
partial = dict(result, cache={k: result['cache'][k] for k in overlap})


class PlannedQuery(Exception):
    pass


def plan(kind, url):
    if kind == 'SOURCE_METADATA':
        return metadata_only(kind, url)
    predicate = parse_qs(urlsplit(url).query)['$where'][0]
    assert set(predicate.split(' OR ')) == set(result['cache']) - overlap
    raise PlannedQuery


try:
    lookup(items, plan, prior=partial)
    raise AssertionError('Missing delta')
except PlannedQuery:
    pass
primary_metadata = next(r for r in _json((base / 'task150-additional-city-review-20261207/la/requests.json').read_bytes())
                        if r['name'] == 'source-metadata')
body = Path(primary_metadata['rawPath']).read_bytes()
assert _hash(body) == primary_metadata['rawHash'] == 'sha256:9dcdc318fc04470fa9a1e470d212783e4344281581c3e7449b9e39cd7877620e'
fields = [c['fieldName'] for c in _json(body)['columns']]
assert not any(any(word in field for word in ('contact', 'phone', 'email', 'owner', 'applicant', 'url', 'attachment')) for field in fields)
rejections = collections.Counter()
for attempt in result['attempts']:
    rejections.update(attempt['rejectionCounts'])
print(json.dumps({'status': 'OFFLINE_MATCH', 'code': 'la_location_lookup.py', 'permitRawReplay': len(items),
                  'overlapWithDec9': len(overlap), 'newToDec9Cohort': len(items) - len(overlap),
                  'sourceMetadataColumns': len(fields), 'permitPrimaryMetadataHash': primary_metadata['rawHash'],
                  'registryRowsUpdatedAtUTC': updated.isoformat(), 'applicationsAfterUpdateDay':
                      sum(t['appliedOn'] > updated.date().isoformat() for t in items),
                  'exactButRegistrationPredates': sum('REGISTRATION_PREDATES_APPLICATION' in c['cautions']
                      for a in result['attempts'] for c in a['candidates'] if c['locationMatch'] == 'EXACT'),
                  'registryRejections': rejections, 'sameVersionScopeReadsOfflinePlan': repeat['requestedScopes'],
                  'changedTargetsOnlyOfflinePlan': len(items) - len(overlap), 'httpRequests': 0, 'cloudWrites': 0}, indent=2))
