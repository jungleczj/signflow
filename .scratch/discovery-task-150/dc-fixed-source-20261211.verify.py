"""Offline evidence verification. Does not emit HTTP, DB, Git or UI writes."""
import ast
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import stat
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/dc-fixed-source-20261211'
summary = json.loads(BASE.with_suffix('.json').read_text())
proposal = json.loads(Path(str(BASE) + '.source-proposal.json').read_text())
registry_path = ROOT / summary['registryPath']
assert summary['registryFileHash'] == 'sha256:' + sha256(registry_path.read_bytes()).hexdigest()
registry = json.loads(registry_path.read_text())['rows'][0]['registry']
dc = [r for r in registry['regions'] if ':DC' in r['key']]
assert len(dc) == 1 and dc[0]['id'] == 102 and dc[0]['type'] == 'STATE'
assert {r['sourceId'] for r in registry['routes'] if r['regionId'] == 102} == {114, 115}
directory = ROOT / 'private/discovery-contact-review-20261205/dc-fixed-source-20261211'
assert stat.S_IMODE(directory.stat().st_mode) == 0o700
manifest = directory / 'requests.private.json'
assert stat.S_IMODE(manifest.stat().st_mode) == 0o600
rows = json.loads(manifest.read_text())
assert rows == summary['requests'] and len(rows) == 5
assert [r['kind'] for r in rows] == ['ROBOTS', 'ROBOTS', 'ROBOTS', 'CATALOG', 'METADATA']
assert len({r['url'] for r in rows}) == len(rows)
assert rows[0].get('status') is None and rows[0]['bytes'] == 0
assert rows[0]['transportCauseType'] == 'SSLEOFError' and rows[0]['outcome'] == 'UNAVAILABLE'
assert not any('maps2.dcgis.dc.gov' in r['url'] for r in rows[1:])
assert not any('/query' in r['url'] or '/api/download/' in r['url'] for r in rows)
assert all(r['method'] == 'GET' and r['observedAt'].endswith('+00:00') for r in rows)
for row in rows[1:]:
    assert row['status'] == 200 and row['outcome'] == 'READ'
    path = directory / row['rawFile']
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    data = path.read_bytes()
    assert 'sha256:' + sha256(data).hexdigest() == row['storedHash']
    if not row['redactedHiddenState']:
        assert row['rawHash'] == row['storedHash'] and len(data) == row['bytes']
    else:
        assert row['rawHash'] != row['storedHash'] and len(data) < row['bytes']
class Hidden(HTMLParser):
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        assert not (tag == 'input' and a.get('type', '').lower() == 'hidden' and a.get('value'))
Hidden().feed((directory / 'federal-catalog.response').read_text())
hub = urllib.robotparser.RobotFileParser()
hub.parse((directory / 'hub-robots.response').read_text().splitlines())
assert hub.crawl_delay('SignFlow-public-source-review/1.0') == 60
assert hub.can_fetch('SignFlow-public-source-review/1.0', proposal['sourceUrl'])
assert summary['preHttpStops'][0]['httpRequestEmitted'] is False
federal = urllib.robotparser.RobotFileParser()
federal.parse((directory / 'federal-robots.response').read_text().splitlines())
assert federal.crawl_delay('SignFlow-public-source-review/1.0') == 10
assert all(federal.can_fetch('SignFlow-public-source-review/1.0', r['url']) for r in rows[3:])
metadata = json.loads((directory / 'federal-harvest.response').read_text())
for key, value in summary['officialCatalogMetadata'].items():
    if key != 'distribution':
        assert metadata[key] == value
assert metadata['license'] == 'https://creativecommons.org/licenses/by/4.0'
assert metadata['publisher']['name'] == 'Department of Buildings'
assert metadata['distribution'][0]['accessURL'] == proposal['metadataEndpoint']
assert '7296e6392349498bb6ba6ba3db836644' in metadata['identifier']
schema = summary['officialSchema']
assert schema['fieldCount'] == len(set(schema['fields'])) == 43
assert schema['applicationDateField'] is None and schema['receivedOrFilingDateField'] is None
assert schema['dateFields'] == ['ISSUE_DATE', 'LASTMODIFIEDDATE', 'CREATED_DATE', 'LAST_EDITED_DATE']
assert schema['rawSchemaProofReady'] is False
assert schema['literalRoleValues'] == schema['freeformApplicantPhoneEmailContent'] == 'NOT_RUN'
assert all(summary[k] is None for k in ['recordCount', 'recentApplicationCount', 'storefrontCandidateCount', 'originalContactCount'])
assert all(v == 0 for v in summary['effects'].values())
assert proposal['statusProposal'] == 'DISCOVERED' and proposal['permissionProposal'] == 'REVIEW_REQUIRED'
assert not any(proposal[k] for k in ['activationAllowed', 'executionAllowed', 'earlyLeadReady', 'autoRefresh', 'readyForLeadPublication', 'fullyQualifiedNormalSchemaTermsGate', 'dbMutationPerformed'])
assert proposal['configuration']['scanRecipe'] is None and proposal['configuration']['primaryContactRecipe'] is None
assert proposal['configuration']['fieldMappings'] == []
seconds = round(sum(r['durationSeconds'] for r in rows), 4)
assert summary['budget']['measuredHttpSeconds'] == seconds
assert summary['budget']['mandatoryDelayActuallyWaitedSeconds'] == 20
assert summary['budget']['measuredHttpAndMandatoryDelaySeconds'] == round(seconds + 20, 4) < 60
assert len(rows) <= 12 and summary['budget']['webSearchQueriesUsed'] == 4
paths = [BASE.with_suffix(s) for s in ('.md', '.json', '.read.py', '.verify.py')]
paths.append(Path(str(BASE) + '.source-proposal.json'))
for path in paths:
    text = path.read_text()
    assert text.endswith('\n') and not any(line.rstrip() != line for line in text.splitlines()), path.name
    assert not re.search(r'(?<![\w/])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', text), path.name
    if path.suffix == '.py':
        ast.parse(text)
print(json.dumps({'outcome': 'PASS', 'httpAttempts': 5, 'rawFilesVerified': 4, 'mandatoryCrawlDelays': 20, 'httpAndDelaySeconds': round(seconds + 20, 4), 'recordReads': 0, 'applicationDateField': None, 'sourceActivation': False}))
