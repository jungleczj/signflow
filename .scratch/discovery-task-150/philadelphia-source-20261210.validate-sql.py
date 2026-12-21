"""Offline generated-SQL values, original bodies and exact scope, no SQL exec."""
import ast
import base64
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-philadelphia-20261210'
plan = json.loads((BASE / 'philadelphia-source-20261210.catalog-plan.json').read_text())
assert plan['status'] == 'PREPARED_NOT_EXECUTED'
path = ROOT / plan['sqlPath']
sql = path.read_text()
assert 'sha256:' + sha256(sql.encode()).hexdigest() == plan['sqlSha256'] and len(sql.encode()) == plan['sqlBytes']
assert sql.rstrip().endswith('commit;') and "set local statement_timeout='30s';" in sql and "set local lock_timeout='5s';" in sql
assert not re.search(r'\b(?:update|delete|alter|drop|truncate|grant|revoke|create|reset)\b', '\n'.join(line for line in sql.splitlines() if not line.startswith('--')), re.I)
inserts = []
for line in sql.splitlines():
    match = re.match(r'insert into private\.discovery_([a-z_]+)\(([^)]+)\) values \(', line)
    if not match:
        continue
    cols = match[2].split(',')
    values = line[match.end():].rsplit(') on conflict', 1)[0]
    tokens, current, quoted, depth, index = [], [], False, 0, 0
    while index < len(values):
        char = values[index]
        if char == "'":
            if quoted and index + 1 < len(values) and values[index + 1] == "'":
                current.extend([char, char]); index += 2; continue
            quoted = not quoted
        elif not quoted and char == '(':
            depth += 1
        elif not quoted and char == ')':
            depth -= 1
        if char == ',' and not quoted and depth == 0:
            tokens.append(''.join(current)); current = []
        else:
            current.append(char)
        index += 1
    tokens.append(''.join(current))
    assert not quoted and depth == 0 and len(tokens) == len(cols)
    inserts.append((match[1], dict(zip(cols, tokens))))


def value(text):
    if text == 'null':
        return None
    if text in ('true', 'false'):
        return text == 'true'
    if text.endswith('::jsonb'):
        return json.loads(text[:-7][1:-1].replace("''", "'"))
    if text.startswith("'"):
        return text[1:-1].replace("''", "'")
    return int(text)


counts = {table: sum(t == table for t, _ in inserts) for table in plan['counts']}
assert counts == plan['counts'] == {'source_catalog': 1, 'region_source_routes': 1, 'field_mappings': 15, 'records': 4}
assert set(t for t, _ in inserts) == set(counts)
source = next(row for table, row in inserts if table == 'source_catalog')
assert value(source['source_key']) == 'us-pa-philadelphia-issued-permits-carto'
assert value(source['source_kind']) == 'ISSUED_PERMIT' and value(source['status']) == 'DISCOVERED'
assert value(source['permission_status']) == 'REVIEW_REQUIRED' and value(source['early_lead_ready']) is False
assert value(source['channel_key']) is None
config = value(source['configuration'])
assert config['autoRefresh'] is False and config['applicationDateField'] is None
assert config['permissionReviewPending'] is True and config['newContactPlatform'] is False
assert config['datasetIdentity'] == 'phl.carto.com:permits' and config['mirrorNotIndependentEvidence'] is True
assert config['fullDynamicLicenseArticle'] == 'NOT_READ_DYNAMIC_KNACK_CATALOG_SHELL_ONLY'
assert config['phoneFields'] == config['emailFields'] == []
assert 'scanRecipe' not in config
manifest = json.loads((PRIVATE / 'requests.private.json').read_text())
by_hash = {r['rawHash']: r for r in manifest}
sample = next(r for r in manifest if r['name'] == 'carto-sample')
assert sample['rawHash'] not in sql
allowed_capture_names = set()
mapped_fields = []
for table, row in inserts:
    assert value(row['actor_key']) == plan['actor'] == 'system:task150:philadelphia-catalog:20261211'
    if table == 'region_source_routes':
        assert value(row['region_id']) == 77 and value(row['purpose']) == 'CONTACT'
    if table == 'field_mappings':
        mapped_fields.append(value(row['source_field']))
        assert value(row['canonical_field']) != 'application_date'
    if table != 'records':
        continue
    payload = value(row['raw_payload'])
    body = base64.b64decode(payload['body'], validate=True)
    digest = 'sha256:' + sha256(body).hexdigest()
    assert digest == value(row['raw_hash'])
    original = by_hash[digest]
    assert original['name'] in ('carto-robots', 'catalog', 'carto-schema', 'carto-aggregate')
    allowed_capture_names.add(original['name'])
    assert body == (PRIVATE / original['rawFile']).read_bytes() and len(body) == payload['bytes']
    assert value(row['source_url']) == original['url'] and value(row['observed_at']) == original['observedAt']
    assert value(row['permission_status']) == 'PUBLIC_READ' and payload['captureOnly'] is True
    assert payload['sourcePermissionReviewRequired'] is True and payload['sourcePermissionStatus'] == 'REVIEW_REQUIRED'
    assert payload['datasetActivationAuthorized'] is False and payload['httpStatus'] == 200
assert sorted(mapped_fields) == sorted(plan['mappingFields'])
assert allowed_capture_names == {'carto-robots', 'catalog', 'carto-schema', 'carto-aggregate'}
assert stat.S_IMODE(PRIVATE.stat().st_mode) == 0o700
for private_name in ('catalog-reviewed-import.local.sql', 'catalog-preflight.readonly.sql', 'catalog-readback.readonly.sql', 'catalog-plan.private.json'):
    assert stat.S_IMODE((PRIVATE / private_name).stat().st_mode) == 0o600
for suffix in ('prepare.py', 'validate-sql.py', 'verify.py', 'read.py'):
    ast.parse((BASE / ('philadelphia-source-20261210.' + suffix)).read_text())
for readonly in (plan['preflightPath'], plan['readbackPath']):
    text = (ROOT / readonly).read_text()
    assert text.lstrip().startswith('-- READ ONLY') and 'insert into' not in text.lower()
    assert "raw_payload->>'body' as" not in text.lower()
assert 'PHILADELPHIA_DUPLICATE_DATASET_REVIEW_EXISTING_SOURCE' in sql and 'PHILADELPHIA_SOURCE_REPLAY_DRIFT' in sql
result = {'status': 'PASS', 'validation': 'OFFLINE_GENERATED_VALUES_AND_RAW_HASH_ONLY_NO_SERVER_PARSE_OR_EXECUTION',
    'insertCounts': counts, 'allFourBodiesMatchOriginals': True, 'personalSampleExcluded': True,
    'sourceReviewRequiredAndRawCaptureOnlySeparated': True, 'currentCloudPrecheckStillRequired': True,
    'privateDirectoryMode': '0700', 'privateSqlMode': '0600', 'sqlSha256': plan['sqlSha256'],
    'sqlBytes': plan['sqlBytes'], 'networkRequests': 0, 'cloudReads': 0, 'cloudWrites': 0, 'gitOperations': 0}
target = BASE / 'philadelphia-source-20261210.sql-validation.json'
if target.exists():
    assert json.loads(target.read_text()) == result
else:
    target.write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result))
