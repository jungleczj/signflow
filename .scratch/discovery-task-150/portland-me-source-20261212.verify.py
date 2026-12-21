"""Offline evidence integrity checks; no source requests or shared-state writes."""
import ast
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/portland-me-source-20261212'
summary = json.loads(BASE.with_suffix('.json').read_text())
proposal = json.loads(Path(str(BASE) + '.source-proposal.json').read_text())
registry_path = ROOT / summary['registryPath']
assert summary['registryFileHash'] == 'sha256:' + sha256(registry_path.read_bytes()).hexdigest()
registry = json.loads(registry_path.read_text())['rows'][0]['registry']
sources = [s for s in registry['sources'] if s['key'] == summary['source']['key']]
latest = max(sources, key=lambda s: s['version'])
assert latest['id'] == 45 and latest['version'] == 1
assert all(latest[k] == v for k, v in summary['source'].items())
assert summary['region'] in registry['regions'] and summary['region']['id'] == 39
assert summary['route'] in registry['routes'] and summary['route']['sourceId'] == 45
directory = ROOT / 'private/discovery-contact-review-20261205/portland-me-source-20261212'
assert stat.S_IMODE(directory.stat().st_mode) == 0o700
manifest = directory / 'requests.private.json'
assert stat.S_IMODE(manifest.stat().st_mode) == 0o600
rows = json.loads(manifest.read_text())
assert rows == summary['requests'] and len(rows) == 2
assert [r['url'] for r in rows] == [
    'https://css.portlandmaine.gov/robots.txt',
    'https://selfservice.portlandmaine.gov/robots.txt',
]
for row in rows:
    assert row['method'] == 'GET' and row['kind'] == 'ROBOTS'
    assert row['observedAt'].endswith('+00:00')
    assert row.get('status') is None and row['bytes'] == 0
    assert row['outcome'] == 'UNAVAILABLE' and row['blocked'] is True
    assert row['reason'] == 'TRANSPORT_UNAVAILABLE'
    assert (row['errorType'], row['transportCauseType'], row['safeTransportCause']) == ('URLError', 'SSLEOFError', 'TLS_EOF')
    assert not any(k in row for k in ('rawFile', 'rawHash', 'storedHash'))
assert len(list(directory.iterdir())) == 1
assert summary['budget']['normalHttpUsed'] == 2 <= summary['budget']['maxNormalHttp'] == 10
assert summary['budget']['measuredHttpSeconds'] == round(sum(r['durationSeconds'] for r in rows), 4) == 10.3503
assert summary['budget']['normalHttpResponses'] == summary['budget']['searchPostUsed'] == 0
assert summary['budget']['normalRequestsAfterOriginStop'] == 0
assert all(v is None for v in summary['counts'].values())
assert all(v == 'NOT_RUN_ROBOTS_TRANSPORT_UNAVAILABLE' for v in summary['sourceSurfaces'].values())
assert all(v == 0 for v in summary['effects'].values())
assert summary['minimalRecipe'] is None and summary['usableApplicationPathAccepted'] is False
assert proposal['existingSourceId'] == 45 and proposal['existingVersion'] == 1
assert proposal['proposedVersion'] is None and proposal['fieldMappings'] == []
assert proposal['scanRecipe'] is None and proposal['primaryContactRecipe'] is None
assert not any(proposal[k] for k in ('sourceChanged', 'liveQueryReady', 'readyForCatalogArchive', 'activationAllowed'))
paths = [BASE.with_suffix(s) for s in ('.md', '.json', '.read.py', '.verify.py')]
paths.append(Path(str(BASE) + '.source-proposal.json'))
for path in paths:
    content = path.read_text()
    assert content.endswith('\n')
    assert not any(line.rstrip() != line for line in content.splitlines()), path.name
    assert not re.search(r'(?<![\w/])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', content), path.name
    if path.suffix == '.py':
        ast.parse(content)
print(json.dumps({'outcome': 'PASS', 'sourceId': 45, 'sourceVersion': 1, 'requestsVerified': 2,
                  'httpResponses': 0, 'rawContentHashInvented': False, 'recordReads': 0,
                  'unknownCountsRemainNull': True, 'sourceChanged': False, 'cloudWrites': 0}))
