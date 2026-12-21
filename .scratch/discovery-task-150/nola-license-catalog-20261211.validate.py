"""Offline NOLA candidate SQL value/privacy/scope audit; never executes SQL."""
import ast
import base64
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
PREFIX = 'nola-license-catalog-20261211'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-nola-license-catalog-20261211'
plan = json.loads((BASE / (PREFIX + '.json')).read_text())
path = ROOT / plan['sqlPath']
sql = path.read_text()
assert plan['status'] == 'PREPARED_NOT_EXECUTED' and 'sha256:' + sha256(sql.encode()).hexdigest() == plan['sqlSha256']
assert len(sql.encode()) == plan['sqlBytes'] and sql.rstrip().endswith('commit;')
assert not re.search(r'\b(?:update|delete|alter|drop|truncate|grant|revoke|create|reset)\b', '\n'.join(line for line in sql.splitlines() if not line.startswith('--')), re.I)
inserts = []
for line in sql.splitlines():
    match = re.match(r'insert into private\.discovery_([a-z_]+)\(([^)]+)\) values \(', line)
    if not match:
        continue
    cols = match[2].split(',')
    text = line[match.end():].rsplit(') on conflict', 1)[0]
    tokens, current, quoted, depth, index = [], [], False, 0, 0
    while index < len(text):
        char = text[index]
        if char == "'":
            if quoted and index + 1 < len(text) and text[index + 1] == "'":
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
assert counts == plan['counts'] == {'source_catalog': 1, 'region_source_routes': 1, 'field_mappings': 15, 'records': 1}
assert set(t for t, _ in inserts) == set(counts)
source = next(row for table, row in inserts if table == 'source_catalog')
assert value(source['source_key']) == 'us-la-new-orleans-occupational-business-licenses'
assert value(source['source_kind']) == 'IDENTITY' and value(source['status']) == 'DISCOVERED'
assert value(source['permission_status']) == 'REVIEW_REQUIRED' and value(source['early_lead_ready']) is False
assert value(source['channel_key']) is None
config = value(source['configuration'])
assert config['autoRefresh'] is False and config['permissionReviewPending'] is True and config['metadataLicenseId'] is None
assert config['verificationMethodForSupplementedContacts'] == 'EXTERNAL_MULTISOURCE'
assert config['primaryPermitExemptionApplies'] is False and config['externalMultiSourceAndVersionedScoreRequired'] is True
assert config['externalVerificationStatus'] == 'NOT_RUN' and config['currentRenovationTenant'] == 'UNKNOWN'
assert config['noBusinessHistory30DayCutoff'] is True and config['businessStartNeverRefreshesRenovation'] is True
projection = config['metadataSchema']
assert projection['format'] == 'DERIVED_SCHEMA_PROJECTION' and len(projection['columns']) == 31
assert config['metadataOriginalRawArchivedInThisPackage'] is False
old = ROOT / 'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209'
metadata_body = (old / '02-nola-business-identity-metadata.body').read_bytes()
metadata = json.loads(metadata_body)
assert 'sha256:' + sha256(metadata_body).hexdigest() == projection['originalRawHash']
assert base64.b64encode(metadata_body).decode() not in sql
assert projection['columns'] == [{k: c[k] for k in ('fieldName', 'name', 'dataTypeName', 'description', 'position') if k in c} for c in metadata['columns']]
assert all('cachedContents' not in c for c in projection['columns'])
assert projection['omittedPersonalCache'] is True and projection['omittedCachedContentsColumnCount'] == 22
assert config['policyReference']['sourceId'] == 335 and config['policyReference']['sourceVersion'] == 1
assert config['policyReference']['duplicatePolicyRawArchived'] is False
assert config['policyReference']['originalRawHash'] == 'sha256:20710e6564092636ac42c6979a2a63cbe6cc399ec684b3f608cbc74766b6beb1'
mapped_fields = []
for table, row in inserts:
    assert value(row['actor_key']) == plan['actor']
    if table == 'region_source_routes':
        assert value(row['region_id']) == 37 and value(row['purpose']) == 'CONTACT'
    if table == 'field_mappings':
        mapped_fields.append(value(row['source_field']))
        assert value(row['canonical_field']) != 'application_date'
    if table != 'records':
        continue
    payload = value(row['raw_payload'])
    body = base64.b64decode(payload['body'], validate=True)
    assert payload['kind'] == 'ROBOTS' and value(row['source_url']) == 'https://data.nola.gov/robots.txt'
    assert body == (ROOT / 'private/discovery-contact-review-20261205/task150-nola-license-three-20261211/068c7e8be20b86ec47b432cc8ed37f94c32254f66e4f527aa5140190fb1b08c2.response').read_bytes()
    assert 'sha256:' + sha256(body).hexdigest() == value(row['raw_hash']) and len(body) == payload['bytes']
    assert value(row['permission_status']) == 'PUBLIC_READ' and payload['captureOnly'] is True
    assert payload['sourcePermissionReviewRequired'] is True and payload['sourcePermissionStatus'] == 'REVIEW_REQUIRED'
    assert payload['datasetActivationAuthorized'] is False and payload['httpStatus'] == 200
assert sorted(mapped_fields) == sorted(plan['mappingFields'])
assert stat.S_IMODE(PRIVATE.stat().st_mode) == 0o700
for item in PRIVATE.iterdir():
    if item.is_file():
        assert stat.S_IMODE(item.stat().st_mode) == 0o600
for suffix in ('prepare.py', 'validate.py'):
    ast.parse((BASE / (PREFIX + '.' + suffix)).read_text())
for readonly in (plan['preflightPath'], plan['readbackPath']):
    text = (ROOT / readonly).read_text()
    assert text.lstrip().startswith('-- READ ONLY') and 'insert into' not in text.lower()
    assert "raw_payload->>'body' as" not in text.lower()
result = {'status': 'PASS', 'validation': 'OFFLINE_GENERATED_SQL_VALUES_AND_PRIVACY_SCOPE_NOT_SERVER_EXECUTION',
    'counts': counts, 'completeSchemaProjectionColumns': 31, 'metadataPersonalCacheColumnsExcluded': 22,
    'originalRobotsBodyVerified': True, 'metadataNotMisrepresentedAsOriginalBytes': True,
    'licenseRowsExcluded': True, 'policy335ReferencedNotDuplicated': True,
    'externalMultisourceAndScoreGateRequired': True, 'sqlSha256': plan['sqlSha256'], 'sqlBytes': plan['sqlBytes'],
    'privatePermissions': '0700/0600', 'networkRequests': 0, 'databaseReads': 0, 'databaseWrites': 0, 'gitOperations': 0}
target = BASE / (PREFIX + '.validation.json')
if target.exists():
    existing = json.loads(target.read_text())
    if existing != result:
        assert existing['sqlSha256'] == 'sha256:07b7bba84e89267b2493ebf9200376902e9e7abf10bd573717db6012f9d5ea67'
        target.write_text(json.dumps(result, indent=2) + '\n')
else:
    target.write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result))
