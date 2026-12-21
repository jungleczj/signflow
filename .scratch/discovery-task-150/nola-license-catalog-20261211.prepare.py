"""Local-only NOLA IDENTITY candidate package; existing bounded INSERT pattern."""
import ast
import base64
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.scratch/discovery-task-150'
OLD = ROOT / 'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209'
CURRENT = ROOT / 'private/discovery-contact-review-20261205/task150-nola-license-three-20261211'
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-nola-license-catalog-20261211'
PREFIX = 'nola-license-catalog-20261211'
KEY = 'us-la-new-orleans-occupational-business-licenses'
DATASET = 'hjcd-grvu'
REGION = 'US:LA:CITY:NEW_ORLEANS'
ACTOR = 'system:task150:nola-license-catalog:20261211'
INTENT = 'task150:nola-occupational-license-catalog:20261211:v1'
URL = 'https://data.nola.gov/Economy-and-Workforce/Occupational-Business-Licenses/hjcd-grvu'
ENDPOINT = 'https://data.nola.gov/resource/hjcd-grvu.json'
REGISTRY_PATH = WORK / 'source-config-20261211.json'
REGISTRY = json.loads(REGISTRY_PATH.read_text())['rows'][0]['registry']
assert REGISTRY['projectRef'] == 'cqgahycxekkmjgowwldo'
assert any(r['id'] == 37 and r['key'] == REGION and r['stateCode'] == 'LA' and r['type'] == 'CITY' for r in REGISTRY['regions'])
duplicates = [s for s in REGISTRY['sources'] if s['key'] == KEY or DATASET in json.dumps(s).lower() or s.get('endpoint') == ENDPOINT or s.get('url') == URL]
assert not duplicates, 'EXISTING_DATASET_REVIEW_CURRENT_VERSION_NOT_NEW_SOURCE'
policy = next(s for s in REGISTRY['sources'] if s['id'] == 335)
POLICY_HASH = 'sha256:20710e6564092636ac42c6979a2a63cbe6cc399ec684b3f608cbc74766b6beb1'
assert policy['key'] == 'us-la-new-orleans-submitted-building' and policy['version'] == 1 and policy['configuration']['policyHash'] == POLICY_HASH
policy_path = ROOT / 'private/discovery-contact-review-20261205/task150-nola-policy-20261209/policy-mime-correct.response'
assert 'sha256:' + sha256(policy_path.read_bytes()).hexdigest() == POLICY_HASH
old_manifest = json.loads((OLD / 'requests.json').read_text())
meta = next(x for x in old_manifest if x['label'] == 'nola-business-identity-metadata')
meta_body = (OLD / meta['body_file']).read_bytes()
assert meta['status'] == 200 and len(meta_body) == meta['bytes'] and sha256(meta_body).hexdigest() == meta['sha256']
metadata = json.loads(meta_body)
assert metadata['id'] == DATASET and len(metadata['columns']) == 31 and metadata.get('licenseId') is None
columns = {c['fieldName']: c for c in metadata['columns']}
cached = [c for c in metadata['columns'] if c.get('cachedContents')]
assert cached and any(c.get('cachedContents', {}).get('top') for c in cached)
# Complete column definitions only. Never call this derived projection a raw response.
projection = {'format': 'DERIVED_SCHEMA_PROJECTION', 'datasetId': DATASET,
    'columns': [{k: c[k] for k in ('fieldName', 'name', 'dataTypeName', 'description', 'position') if k in c} for c in metadata['columns']],
    'sourceUrl': meta['url'], 'observedAt': meta['observed_at'], 'originalRawHash': 'sha256:' + meta['sha256'],
    'omittedPersonalCache': True, 'omittedCachedContentsColumnCount': len(cached),
    'originalRetainedPrivateOnly': str((OLD / meta['body_file']).relative_to(ROOT))}
assert all('cachedContents' not in c for c in projection['columns'])
new_manifest = json.loads((CURRENT / 'requests.private.json').read_text())
robot = next(x for x in new_manifest if x['kind'] == 'ROBOTS')
robot_body = (CURRENT / robot['bodyFile']).read_bytes()
assert robot['status'] == 200 and robot['bodyComplete'] and robot['url'] == 'https://data.nola.gov/robots.txt'
assert len(robot_body) == robot['bytes'] and 'sha256:' + sha256(robot_body).hexdigest() == robot['rawHash']
observed = datetime.fromisoformat(robot['observedAt'])
assert observed.utcoffset().total_seconds() == 0 and observed <= datetime.now(timezone.utc)
parser_path = ROOT / 'scripts/contacts/nola_license_fields.py'
parser_tree = ast.parse(parser_path.read_text())
constants = {}
for node in parser_tree.body:
    if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
        try:
            constants[node.targets[0].id] = ast.literal_eval(node.value)
        except (ValueError, TypeError):
            pass
assert constants.get('DATASET_ID') == DATASET and constants.get('SOURCE_KEY', KEY) == KEY
fixed_requests = [r for r in new_manifest if r['kind'] != 'ROBOTS']
assert {r['kind'] for r in fixed_requests} == {'EXACT_ADDRESS', 'PUBLISHED_STREET_FIELDS'}
params = [parse_qs(urlsplit(r['url']).query) for r in fixed_requests]
selected = params[0]['$select'][0].split(',')
assert len(selected) == 15 and all(p['$select'][0].split(',') == selected for p in params)
assert all(f in columns for f in selected)
assert all(p['$limit'] == ['100'] and p['$order'] == ['businessstartdate DESC,businesslicensenumber ASC'] for p in params)
mappings = [
    ('businessname', 'business_subject_name', 'text', 'Source BUSINESS_SUBJECT name; license holder is not proven current renovation tenant.'),
    ('ownername', 'license_recorded_owner_name', 'text', 'Preserve SOURCE_LICENSE_OWNERNAME_ONLY; never infer property ownership, phone ownership or buyer authority.'),
    ('businesstype', 'business_type', 'text', 'Original business license type, not present renovation scope.'),
    ('businesslicensenumber', 'record_id', 'text', 'Original license record identifier; exact record context required.'),
    ('businessstartdate', 'business_started_on', 'timestamp', 'Original nominal business start date; no timezone invented, no30-day cutoff and never substitute for this renovation application date.'),
    ('address', 'address', 'text', 'Original licensed business location; historical same address does not establish this tenant.'),
    ('streetnumber', 'street_number', 'text', 'Original published business-site street number.'),
    ('streetdirection', 'street_direction', 'text', 'Original published street direction; no guessed alias.'),
    ('streetname', 'street_name', 'text', 'Original published street name; address query scope stays explicit.'),
    ('streetsuffix', 'street_suffix', 'text', 'Original published street suffix; no implicit equivalence.'),
    ('suite', 'unit', 'text', 'Original business suite; unknown or conflict blocks tenant-level association.'),
    ('city', 'city', 'text', 'Original business site city, not mailing address.'),
    ('state', 'state_code', 'text', 'Original business site state.'),
    ('zip', 'postal_code', 'text', 'Original business ZIP string, preserve formatting.'),
    ('phonenumber', 'business_phone', 'text', 'Original public license PHONE candidate for BUSINESS_SUBJECT; ownername does not prove phone attribution. EXTERNAL_MULTISOURCE verification/scoring required, UNKNOWN buyer/reachability/supplier.')]
assert set(f for f, *_ in mappings) == set(selected)
assert columns['businessstartdate']['dataTypeName'] == 'calendar_date'
assert all(columns[f]['dataTypeName'] == 'text' for f, *_ in mappings if f != 'businessstartdate')
recipe = {'version': 1, 'platform': 'SOCRATA', 'method': 'GET', 'endpoint': ENDPOINT, 'select': selected,
    'order': 'businessstartdate DESC,businesslicensenumber ASC', 'rowLimit': 100,
    'queryKindsObserved': ['EXACT_ADDRESS', 'PUBLISHED_STREET_FIELDS'],
    'whereTemplates': { 'EXACT_ADDRESS': "upper(address) = '<escaped exact source address>'", 'PUBLISHED_STREET_FIELDS': "streetnumber = '<bound number>' AND upper(streetname) = '<escaped bound street name>'"},
    'existingProgram': '.scratch/discovery-task-150/nola-license-three-20261211.py',
    'currentRunEvidence': '.scratch/discovery-task-150/nola-license-three-20261211.json',
    'businessHistoryDateCutoff': None, 'partialWhenRowsEqualLimit': True, 'permissionGateRequiredBeforeReuse': True,
    'parser': {'path': 'scripts/contacts/nola_license_fields.py', 'sha256': 'sha256:' + sha256(parser_path.read_bytes()).hexdigest(), 'ruleVersion': constants['RULE_VERSION']},
    'parserDoesNotGrantPublicationOrSkipExternalScore': True, 'automaticExecutionEnabled': False}
configuration = {'reviewIntent': INTENT, 'ruleVersion': 'fixed-source-candidate-registration-v1',
    'discoveredRegionKey': REGION, 'discoveredLeadKey': None, 'channelCategory': 'OFFICIAL_BUSINESS_LICENSE_IDENTITY_AND_CONTACT_SUPPLEMENT',
    'discoveredVia': 'Official City occupational-license metadata and bounded saved exact address/street-field reads; no network in this preparation.',
    'entryUrl': URL, 'accessMethod': 'Anonymous official SODA GET; existing fixed queries gated for research only',
    'providerPlatform': 'SOCRATA', 'datasetId': DATASET, 'originalPublisher': 'City of New Orleans',
    'datasetIdentity': 'data.nola.gov:hjcd-grvu', 'independenceKey': 'CITY_OF_NEW_ORLEANS_OFFICIAL_LICENSE',
    'newContactPlatform': False, 'mirrorNotIndependentEvidence': True,
    'permissionReviewStatus': 'REVIEW_REQUIRED', 'permissionReviewPending': True, 'metadataLicenseId': None,
    'rawCapturePermissionScope': 'Existing official public robots receipt only; City Policy135 reference supports research capture, not dataset reuse/activation/contact publication or outreach consent.',
    'policyReference': {'sourceId': 335, 'sourceVersion': 1, 'sourceKey': policy['key'], 'url': policy['permissionUrl'], 'originalRawHash': POLICY_HASH, 'duplicatePolicyRawArchived': False},
    'metadataSchema': projection, 'metadataOriginalRawArchivedInThisPackage': False,
    'researchOnlyRecipe': recipe, 'sourceDateSemantics': 'SOURCE_BUSINESS_START_NOMINAL_DAY_NOT_RENOVATION_APPLICATION_DATE',
    'noBusinessHistory30DayCutoff': True, 'businessStartNeverRefreshesRenovation': True,
    'verificationMethodForSupplementedContacts': 'EXTERNAL_MULTISOURCE', 'primaryPermitExemptionApplies': False,
    'externalMultiSourceAndVersionedScoreRequired': True, 'externalVerificationStatus': 'NOT_RUN',
    'currentRenovationTenant': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
    'whatsappStatus': 'NOT_RUN', 'linkedinStatus': 'NOT_RUN', 'autoRefresh': False,
    'readyForLeadPublication': False, 'sourceSnapshotActor': ACTOR}


def q(value):
    if value is None:
        return 'null'
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, ensure_ascii=False, separators=(',', ':'))) + '::jsonb'


sid = '(select id from private.discovery_source_catalog where source_key=' + q(KEY) + ' and source_version=1)'


def literals(data):
    return {k: j(v) if isinstance(v, dict) else q(v) for k, v in data.items()}


def insert(table, data, conflict):
    values = literals(data)
    if 'source_id' in values:
        values['source_id'] = sid
    return 'insert into private.discovery_' + table + '(' + ','.join(values) + ') values (' + ','.join(values.values()) + ') on conflict(' + conflict + ') do nothing;'


def require(condition, code):
    return 'do $$ begin if not (' + condition + ") then raise exception '" + code + "'; end if; end; $$;"


def unchanged(table, data, code):
    conditions = ' and '.join(k + ' is not distinct from ' + v for k, v in literals(data).items() if k != 'source_id')
    if 'source_id' in data:
        conditions = 'source_id=' + sid + ' and ' + conditions
    return require('exists(select 1 from private.discovery_' + table + ' where ' + conditions + ')', code)


source = {'source_key': KEY, 'source_version': 1, 'source_kind': 'IDENTITY', 'channel_key': None,
    'provider_platform': 'SOCRATA', 'name': 'New Orleans Occupational Business Licenses - fixed identity supplement',
    'source_url': URL, 'api_endpoint': ENDPOINT, 'access_method': 'ANONYMOUS_HTTPS_GET; bounded research only',
    'publication_stage': 'BUSINESS_LICENSE_HISTORY_NOT_CURRENT_RENOVATION_APPLICATION',
    'update_frequency': 'UNVERIFIED', 'verification': 'SAMPLE_READ', 'status': 'DISCOVERED', 'permission_status': 'REVIEW_REQUIRED',
    'permission_url': policy['permissionUrl'], 'sample_readable': True, 'early_lead_ready': False,
    'limitations': 'Historical license identity and public phone are external supplement candidates, not this renovation tenant or original permit. Dataset licenseId absent. Multi-source confidence/score and classification/permission gates not complete; no activation or outreach.',
    'configuration': configuration, 'checked_at': robot['observedAt'], 'actor_key': ACTOR}
route = {'region_id': 37, 'source_id': None, 'purpose': 'CONTACT', 'priority': 20,
    'coverage_scope': 'New Orleans occupational-license historical identity/phone supplement only; current renovation tenant and external multi-source verification unproven.', 'actor_key': ACTOR}
payload = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': base64.b64encode(robot_body).decode(), 'bytes': len(robot_body),
    'httpStatus': 200, 'method': 'GET', 'kind': 'ROBOTS', 'reviewIntent': INTENT, 'sourcePermissionStatus': 'REVIEW_REQUIRED',
    'captureOnly': True, 'sourcePermissionReviewRequired': True, 'datasetActivationAuthorized': False,
    'permissionBasis': configuration['rawCapturePermissionScope']}
raw = {'source_id': None, 'source_record_id': 'CATALOG:ROBOTS:hjcd-grvu:20261211', 'source_url': robot['url'],
    'observed_at': robot['observedAt'], 'raw_hash': robot['rawHash'], 'permission_status': 'PUBLIC_READ', 'permission_url': policy['permissionUrl'],
    'source_status': 'PUBLIC_RESEARCH_RESPONSE_SOURCE_REUSE_REVIEW_REQUIRED', 'raw_payload': payload, 'actor_key': ACTOR}
duplicate_where = "(source_url=" + q(URL) + ' or api_endpoint=' + q(ENDPOINT) + " or lower(coalesce(source_url,'')) like '%hjcd-grvu%' or lower(coalesce(api_endpoint,'')) like '%hjcd-grvu%' or lower(configuration::text) like '%hjcd-grvu%')"
sql = ['-- PREPARED ONLY. Root verifies unique project cqgahycxekkmjgowwldo and exact hash before execution.',
    '-- Only1robots original response. Metadata31columns is an explicit DERIVED_SCHEMA_PROJECTION, never original bytes; personal cachedContents and license rows excluded.',
    '-- Source DISCOVERED/REVIEW_REQUIRED, autoRefreshfalse, earlyLeadReadyfalse. PUBLIC_READ raw is capture-only, no broader source permission or outreach.',
    'begin;', "set local statement_timeout='30s';", "set local lock_timeout='5s';", 'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));',
    require("exists(select 1 from private.discovery_regions where id=37 and region_key=" + q(REGION) + " and state_code='LA' and region_type='CITY')", 'NOLA_LICENSE_REGION_SCOPE_CHANGED'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key=' + q(KEY) + ' and (source_version<>1 or actor_key<>' + q(ACTOR) + " or configuration->>'reviewIntent' is distinct from " + q(INTENT) + '))', 'NOLA_LICENSE_SOURCE_INTENT_CONFLICT'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key<>' + q(KEY) + ' and ' + duplicate_where + ')', 'NOLA_LICENSE_DUPLICATE_DATASET_REVIEW_EXISTING_VERSION'),
    require("exists(select 1 from private.discovery_source_catalog where id=335 and source_key='us-la-new-orleans-submitted-building' and source_version=1 and configuration->>'policyHash'=" + q(POLICY_HASH) + ')', 'NOLA_LICENSE_POLICY_REFERENCE_CHANGED'),
    insert('source_catalog', source, 'source_key,source_version'), unchanged('source_catalog', source, 'NOLA_LICENSE_SOURCE_REPLAY_DRIFT'),
    insert('region_source_routes', route, 'region_id,source_id,purpose'), unchanged('region_source_routes', route, 'NOLA_LICENSE_ROUTE_REPLAY_DRIFT')]
for field, canonical, datatype, semantics in mappings:
    mapped = {'source_id': None, 'source_field': field, 'canonical_field': canonical, 'data_type': datatype, 'semantics': semantics, 'actor_key': ACTOR}
    sql.extend([insert('field_mappings', mapped, 'source_id,source_field'), unchanged('field_mappings', mapped, 'NOLA_LICENSE_MAPPING_REPLAY_DRIFT')])
sql.extend([insert('records', raw, 'source_id,source_record_id,raw_hash'), unchanged('records', raw, 'NOLA_LICENSE_RAW_REPLAY_DRIFT')])
sql.append(require("exists(select 1 from private.discovery_records where source_id=" + sid + " and source_record_id=" + q(raw['source_record_id']) + " and raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex') and octet_length(decode(raw_payload->>'body','base64'))=" + q(len(robot_body)) + ')', 'NOLA_LICENSE_RAW_BODY_HASH_INVALID'))
counts = {'source_catalog': 1, 'region_source_routes': 1, 'field_mappings': len(mappings), 'records': 1}
for table, count in counts.items():
    scope = 'source_key=' + q(KEY) if table == 'source_catalog' else 'source_id=' + sid
    sql.append(require('(select count(*) from private.discovery_' + table + ' where ' + scope + ')=' + str(count), 'NOLA_LICENSE_EXACT_COUNT_' + table.upper()))
for table in ('leads', 'contact_candidates', 'contact_evidence', 'contact_searches'):
    sql.append(require('not exists(select 1 from private.discovery_' + table + ' where actor_key=' + q(ACTOR) + ')', 'NOLA_LICENSE_UNAUTHORIZED_' + table.upper()))
sql.append('commit;')
content = '\n'.join(sql) + '\n'
OUT.mkdir(mode=0o700, exist_ok=True)


def save(name, value):
    path = OUT / name
    if path.exists():
        assert path.read_text() == value, 'EXISTING_PACKAGE_DIFFERS_REVIEW_REQUIRED:' + name
    else:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            handle.write(value)
    return path


sqlpath = save('catalog-reviewed-import-v2.local.sql', content)
save('derived-schema-projection.private.json', json.dumps(projection, indent=2) + '\n')
preflight = """-- READ ONLY metadata; no license rows, names, cachedContents, phone or raw body.
select jsonb_build_object('region',(select jsonb_build_object('id',id,'key',region_key,'stateCode',state_code,'type',region_type) from private.discovery_regions where id=37),
'candidates',(select jsonb_agg(jsonb_build_object('id',id,'key',source_key,'version',source_version,'kind',source_kind,'url',source_url,'endpoint',api_endpoint,'status',status,'permission',permission_status,'intent',configuration->>'reviewIntent') order by source_key,source_version) from private.discovery_source_catalog where source_key=""" + q(KEY) + ' or ' + duplicate_where + "),'policySource',(select jsonb_build_object('id',id,'key',source_key,'version',source_version,'policyHash',configuration->>'policyHash') from private.discovery_source_catalog where id=335)) as preflight;\n"
save('catalog-preflight.readonly.sql', preflight)
readback = """-- READ ONLY flags/counts/hash validity only; never emits raw or contact values.
select jsonb_build_object('source',jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,'status',s.status,'permission',s.permission_status,'earlyLeadReady',s.early_lead_ready,'autoRefresh',s.configuration->'autoRefresh','externalMethod',s.configuration->>'verificationMethodForSupplementedContacts','schemaFormat',s.configuration->'metadataSchema'->>'format','schemaColumnCount',jsonb_array_length(s.configuration->'metadataSchema'->'columns'),'intent',s.configuration->>'reviewIntent'),
'routes',(select count(*) from private.discovery_region_source_routes x where x.source_id=s.id and x.region_id=37 and x.purpose='CONTACT'),
'mappings',(select count(*) from private.discovery_field_mappings x where x.source_id=s.id),
'rawRecords',(select jsonb_agg(jsonb_build_object('key',r.source_record_id,'hash',r.raw_hash,'httpStatus',r.raw_payload->>'httpStatus','captureOnly',r.raw_payload->'captureOnly','sourcePermissionReviewRequired',r.raw_payload->'sourcePermissionReviewRequired','hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex'))) from private.discovery_records r where r.source_id=s.id)) as result
from private.discovery_source_catalog s where s.source_key=""" + q(KEY) + ' and s.source_version=1;\n'
save('catalog-readback.readonly.sql', readback)
plan = {'status': 'PREPARED_NOT_EXECUTED', 'packageRevision': 2, 'projectRef': REGISTRY['projectRef'], 'sourceKey': KEY, 'sourceVersion': 1,
    'sourceKind': 'IDENTITY', 'regionId': 37, 'regionKey': REGION, 'routePurpose': 'CONTACT', 'actor': ACTOR, 'idempotencyKey': INTENT,
    'organization': 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE', 'counts': counts,
    'registryCapturedAt': REGISTRY['capturedAt'], 'sourceSnapshotVersions': len(REGISTRY['sources']), 'duplicateMatchesInSnapshot': 0, 'currentCloudState': 'NOT_QUERIED_ROOT_MINIMAL_PREFLIGHT_REQUIRED',
    'sourceLifecycle': 'DISCOVERED', 'sourcePermission': 'REVIEW_REQUIRED', 'autoRefresh': False, 'earlyLeadReady': False,
    'datasetLicenseId': None, 'policyReference': configuration['policyReference'],
    'schema': {'classification': 'DERIVED_SCHEMA_PROJECTION', 'columnCount': 31, 'originalUrl': meta['url'], 'originalObservedAt': meta['observed_at'], 'originalRawHash': 'sha256:' + meta['sha256'], 'metadataRawArchivedHere': False, 'omittedCachedContentsColumnCount': len(cached)},
    'mappingFields': [m[0] for m in mappings], 'parserAndQueries': recipe,
    'rawRecords': [{k: raw[k] for k in ('source_record_id', 'source_url', 'observed_at', 'raw_hash')}],
    'rawPermission': 'PUBLIC_READ', 'rawCaptureOnly': True, 'sourcePermissionReviewRequired': True,
    'personalLicenseRowsAndMetadataCachedValuesExcludedFromSql': True,
    'verificationMethodForSupplementedContacts': 'EXTERNAL_MULTISOURCE', 'externalScoreAndMultiSourceRequired': True, 'originalPermitExemptionApplies': False,
    'currentRenovationTenant': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
    'sqlPath': str(sqlpath.relative_to(ROOT)), 'sqlSha256': 'sha256:' + sha256(content.encode()).hexdigest(), 'sqlBytes': len(content.encode()),
    'preflightPath': str((OUT / 'catalog-preflight.readonly.sql').relative_to(ROOT)), 'readbackPath': str((OUT / 'catalog-readback.readonly.sql').relative_to(ROOT)),
    'snapshotHash': 'sha256:' + sha256(REGISTRY_PATH.read_bytes()).hexdigest(),
    'networkRequests': 0, 'databaseReads': 0, 'databaseWrites': 0, 'gitOperations': 0, 'schemaChanges': 0, 'existingSource335Writes': 0, 'contactsPublished': 0, 'sourcesActivated': 0,
    'validation': 'OFFLINE_ONLY_NO_SQL_SERVER_PARSE_OR_EXECUTION'}
save('catalog-plan-v2.private.json', json.dumps(plan, indent=2) + '\n')
target = WORK / (PREFIX + '.json')
if target.exists():
    existing = json.loads(target.read_text())
    if existing != plan:
        assert existing['status'] == 'PREPARED_NOT_EXECUTED' and existing['sqlPath'].endswith('/catalog-reviewed-import.local.sql')
        target.write_text(json.dumps(plan, indent=2) + '\n')
else:
    target.write_text(json.dumps(plan, indent=2) + '\n')
print(json.dumps({'status': plan['status'], 'counts': counts, 'schemaColumns': 31, 'metadataRawArchived': False, 'sqlSha256': plan['sqlSha256'], 'sqlBytes': plan['sqlBytes'], 'networkRequests': 0, 'databaseWrites': 0}))
