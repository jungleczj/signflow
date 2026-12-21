"""Offline Boise evidence check; no network, DB or shared-state mutation."""
import ast
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/boise-fixed-source-20261212'
OUT = ROOT / 'private/discovery-contact-review-20261205/boise-fixed-source-20261212'
s = json.loads(BASE.with_suffix('.json').read_text())
proposal = json.loads(Path(str(BASE) + '.source-proposal.json').read_text())
registry_path = ROOT / s['registryPath']
assert s['registryHash'] == 'sha256:' + sha256(registry_path.read_bytes()).hexdigest()
registry = json.loads(registry_path.read_text())['rows'][0]['registry']
latest = max((x for x in registry['sources'] if x['key'] == s['source']['key']), key=lambda x: x['version'])
assert latest['id'] == 29 and latest['version'] == 1
assert all(latest[k] == v for k, v in s['source'].items())
assert s['region'] in registry['regions'] and s['route'] in registry['routes']
assert stat.S_IMODE(OUT.stat().st_mode) == 0o700
for path in OUT.iterdir():
    assert path.is_file() and stat.S_IMODE(path.stat().st_mode) == 0o600
rows = json.loads((OUT / 'requests.private.json').read_text())
assert rows == s['requests'] and [r['status'] for r in rows] == [302, 301, 200]
assert [r['url'] for r in rows] == [
    'https://permits.cityofboise.org/robots.txt',
    'https://permits.cityofboise.org/CitizenAccess',
    'https://permits.cityofboise.org/citizenaccess/Default.aspx',
]
assert len({r['url'] for r in rows}) == 3
assert rows[1]['publishedLocation'] == rows[2]['url']
assert all(r['method'] == 'GET' and r['observedAt'].endswith('+00:00') for r in rows)
assert all(r.get('rootAuthorizedPublicPolicyNavigation') and r['recordReadAuthorized'] is False for r in rows[1:])
for row in rows:
    raw = (OUT / row['storedFile']).read_bytes()
    assert 'sha256:' + sha256(raw).hexdigest() == row['storedHash']
    assert len(raw) == row['storedBytes'] <= row['bytes'] <= 2_000_000
    if row['redactedHiddenState']:
        assert row['rawHash'] != row['storedHash'] and row['rawProofReady'] is False
    else:
        assert row['rawHash'] == row['storedHash'] and row['rawProofReady'] is True
class Inspect(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.text = []
        self.skip = 0
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('script', 'style'):
            self.skip += 1
        if tag == 'input' and a.get('type', '').lower() == 'hidden' and a.get('value'):
            self.hidden += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)
    def handle_data(self, text):
        if not self.skip:
            self.text.append(text)
p = Inspect()
p.feed((OUT / rows[2]['storedFile']).read_text())
assert p.hidden == 0
assert re.search(r'view\s+limited\s+information\s+without\s+an\s+account', ' '.join(p.text), re.I)
assert rows[2]['redactedHiddenState'] is True
assert s['rawBoundary']['entryRawProofReady'] is False
assert s['rawBoundary']['applicationProofReady'] is False
assert s['localRejectedAttempt']['httpRequestEmitted'] is False
assert s['budget']['actualNormalGets'] == 3 <= s['budget']['normalRequestLimit'] == 8
assert s['budget']['readOnlySearchPosts'] == s['budget']['recordRequests'] == 0
assert all(v is None for v in s['counts'].values())
assert s['dateContract']['actualReceivedAppliedField'] is None
assert all(v == 0 for v in s['effects'].values())
assert s['source']['permission'] == 'REVIEW_REQUIRED' and s['sourceActivated'] is False
assert proposal['proposedSourceVersion'] is None and proposal['fieldMappings'] == []
assert all(proposal[k] is None for k in ('scanRecipe', 'accelaPublicSearchRecipe', 'primaryContactRecipe'))
assert not proposal['executionAllowed'] and not proposal['activationAllowed']
for suffix in ('.md', '.json', '.read.py', '.verify.py', '.source-proposal.json'):
    path = Path(str(BASE) + suffix)
    content = path.read_text()
    assert content.endswith('\n') and not any(x.rstrip() != x for x in content.splitlines())
    assert not re.search(r'(?<![\w/])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', content)
    if path.suffix == '.py':
        ast.parse(content)
print(json.dumps({'outcome': 'PASS', 'sourceId': 29, 'normalGets': 3,
                  'statuses': [302, 301, 200], 'recordReads': 0,
                  'entryRawProofReady': False, 'storedHiddenValues': 0,
                  'sourcePermissionUnchanged': True, 'dbGitSharedWrites': 0}))
