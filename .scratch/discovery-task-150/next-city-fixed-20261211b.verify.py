"""Offline integrity and honest-coverage checks; no network or database calls."""
import ast
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/next-city-fixed-20261211b'
summary = json.loads(BASE.with_suffix('.json').read_text())
registry_path = ROOT / summary['registryPath']
assert summary['registryFileHash'] == 'sha256:' + sha256(registry_path.read_bytes()).hexdigest()
registry = json.loads(registry_path.read_text())['rows'][0]['registry']
sources = {s['id']: s for s in registry['sources']}
directory = ROOT / 'private/discovery-contact-review-20261205/next-city-fixed-20261211b'
assert stat.S_IMODE(directory.stat().st_mode) == 0o700
manifest = directory / 'requests.private.json'
assert stat.S_IMODE(manifest.stat().st_mode) == 0o600
rows = json.loads(manifest.read_text())
assert len(rows) == 3
assert len({r['url'] for r in rows}) == len(rows)
assert [r['kind'] for r in rows] == ['ROBOTS'] * 3
assert all(r['method'] == 'GET' and r['observedAt'].endswith('+00:00') for r in rows)
assert [r.get('status') for r in rows] == [None, None, 200]
assert all(r['outcome'] == 'UNAVAILABLE' and r['blocked'] is True for r in rows)
assert all(r['bytes'] == 0 and 'rawHash' not in r and 'rawFile' not in r for r in rows[:2])
assert rows[2]['reason'] == 'ROBOTS_HTML_NOT_POLICY'
assert rows[2]['bytes'] == 2145 and rows[2]['redactedHiddenState'] is False
for r in rows:
    if 'rawFile' not in r:
        continue
    path = directory / r['rawFile']
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    body = path.read_bytes()
    assert len(body) == r['bytes']
    assert 'sha256:' + sha256(body).hexdigest() == r['storedHash']
    assert r['storedHash'] == r['rawHash']
    assert b'City of Phoenix - Maintenance' in body
    assert not re.search(rb'<input[^>]*type=["\']hidden["\'][^>]*value=["\'][^"\']+', body, re.I)
assert [r['sourceId'] for r in summary['results']] == [38, 289, 6]
for result, row in zip(summary['results'], rows):
    source = sources[result['sourceId']]
    assert (result['sourceKey'], result['sourceVersion'], result['sourceUrl']) == (source['key'], source['version'], source['url'])
    assert result['request'] == row
    assert result['networkExecutionPermission'] == 'require_escalated'
    assert all(result[k] is None for k in ('recordCount', 'candidateCount', 'originalContactCount', 'attachmentsCount'))
    assert all(x == 'NOT_RUN' for x in result['gaps'].values())
    assert result['activationAllowed'] is False
assert all(r['transportCause'] == 'CAUSE_NOT_RECORDED' for r in summary['results'][:2])
assert summary['budget']['ordinaryHttpUsed'] == len(rows) <= 12
assert summary['budget']['measuredHttpSeconds'] == round(sum(r['durationSeconds'] for r in rows), 4) < 60
assert summary['budget']['allNetworkToolCallsConservatively'] == len(rows) + len(summary['webNavigation']) <= 12
assert all(value == 0 for value in summary['effects'].values())
assert summary['newUsableCityEstablished'] is False and summary['readyDbProposal'] is None
paths = [BASE.with_suffix(s) for s in ('.md', '.json', '.read.py', '.verify.py')]
for path in paths:
    content = path.read_text()
    assert not any(line.rstrip() != line for line in content.splitlines()), path.name
    assert content.endswith('\n'), path.name
    assert not re.search(r'(?<![\w/])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', content), path.name
    if path.suffix == '.py':
        ast.parse(content)
print(json.dumps({'outcome': 'PASS', 'httpAttempts': len(rows), 'httpSeconds': summary['budget']['measuredHttpSeconds'], 'rawFilesVerified': 1, 'sourceVersionsVerified': 3, 'recordReads': 0, 'cloudWrites': 0}))
