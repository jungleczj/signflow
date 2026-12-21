"""Prepare only: existing catalogue INSERT pattern, no DB/network/Git access."""
import base64
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.scratch/discovery-task-150'
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-philadelphia-20261210'
KEY = 'us-pa-philadelphia-issued-permits-carto'
REGION = 'US:PA:CITY:PHILADELPHIA'
ACTOR = 'system:task150:philadelphia-catalog:20261211'
INTENT = 'task150:philadelphia-issued-permits-carto:20261211:v1'
CATALOG = 'https://opendataphilly.org/datasets/licenses-and-inspections-building-and-zoning-permits/'
ENDPOINT = 'https://phl.carto.com/api/v2/sql'
REGISTRY_PATH = WORK / 'source-config-final-20261210.json'
REGISTRY = json.loads(REGISTRY_PATH.read_text())['rows'][0]['registry']
assert REGISTRY['projectRef'] == 'cqgahycxekkmjgowwldo'
regions = [r for r in REGISTRY['regions'] if r['key'] == REGION]
assert len(regions) == 1 and regions[0]['id'] == 77 and regions[0]['stateCode'] == 'PA' and regions[0]['type'] == 'CITY'
eclipse = sorted([s for s in REGISTRY['sources'] if s['key'] == 'PA-PHILADELPHIA-ECLIPSE'], key=lambda x: x['version'])
assert [(s['id'], s['version']) for s in eclipse] == [(86, 1), (286, 2)]


def is_duplicate(source):
    if source['key'] == KEY or source.get('url') == CATALOG:
        return True
    for value in (source.get('url'), source.get('endpoint')):
        if value and urlsplit(value).hostname == 'phl.carto.com':
            return True
    configuration = json.dumps(source.get('configuration') or {}, sort_keys=True).lower()
    return 'phl.carto.com' in configuration or 'us-pa-philadelphia-issued-permits-carto' in configuration


assert not any(is_duplicate(s) for s in REGISTRY['sources']), 'LOCAL_DUPLICATE_REVIEW_EXISTING_VERSION_NOT_NEW_SOURCE'
manifest = json.loads((OUT / 'requests.private.json').read_text())
chosen = [next(r for r in manifest if r['name'] == name) for name in ('carto-robots', 'catalog', 'carto-schema', 'carto-aggregate')]
captures = []
for entry in chosen:
    assert entry['status'] == 200 and entry['outcome'] == 'READ' and not entry['terminal']
    path = OUT / entry['rawFile']
    body = path.read_bytes()
    assert len(body) == entry['bytes'] and 'sha256:' + sha256(body).hexdigest() == entry['rawHash']
    observed = datetime.fromisoformat(entry['observedAt'])
    assert observed.utcoffset().total_seconds() == 0 and observed <= datetime.now(timezone.utc)
    assert urlsplit(entry['url']).hostname in ('phl.carto.com', 'opendataphilly.org')
    captures.append((entry, body))
schema = json.loads(captures[2][1])
aggregate = json.loads(captures[3][1])['rows'][0]
assert len(schema['fields']) == 48 and schema['rows'] == []
assert aggregate['records'] == 1040 and aggregate['contractor_rows'] == 904 and aggregate['property_owner_rows'] == 958
assert all('application' not in field.lower() and 'phone' not in field.lower() and 'email' not in field.lower() for field in schema['fields'])
mappings = [
    ('permitnumber', 'record_id', 'text', 'Original permit number; not a pending application or qualified lead claim.'),
    ('cartodb_id', 'source_row_id', 'integer', 'Original Carto stable row identifier; exact-record disambiguation only.'),
    ('permitissuedate', 'issued_date', 'timestamp', 'Source timestamptz issue date; never map to application_date or refresh renovation application age.'),
    ('status', 'record_status', 'text', 'Original permit status; mixed lifecycle export, pending coverage not established.'),
    ('permittype', 'permit_type', 'text', 'Original permit type, not a storefront qualification.'),
    ('commercialorresidential', 'commercial_or_residential', 'text', 'Original class; Commercial alone does not establish a storefront tenant.'),
    ('typeofwork', 'work_type', 'text', 'Original work type; original scope required for qualification.'),
    ('approvedscopeofwork', 'description', 'text', 'Original approved scope text, not procurement authority or no-supplier evidence.'),
    ('address', 'address', 'text', 'Original project-site address; not the contractor contact address.'),
    ('unit_type', 'unit_type', 'text', 'Original site unit type; missing values remain unknown.'),
    ('unit_num', 'unit', 'text', 'Original site unit number; not guessed from address or party name.'),
    ('applicanttype', 'applicant_type', 'text', 'Source applicant role/type only, not applicant name, tenant identity or buying authority.'),
    ('contractorname', 'contractor_company_name', 'text', 'Source-recorded contractor name/company, preserve exact CONTRACTOR role; no confidence score or buyer promotion.'),
    ('opa_owner', 'property_owner_name', 'text', 'OPA-labelled property-owner context; not automatically original permit applicant, current tenant or procurement authority.'),
    ('posse_jobid', 'source_job_id', 'text', 'Original POSSE job identity; no synthesized detail URL or cross-record address-only join.'),
]
assert all(field in schema['fields'] for field, *_ in mappings)
assert all(schema['fields'][field]['type'] == ('date' if kind == 'timestamp' else 'number' if kind == 'integer' else 'string') for field, _, kind, _ in mappings)
evidence = [{k: e[k] for k in ('kind', 'url', 'observedAt', 'rawHash', 'status', 'bytes')} for e, _ in captures]
configuration = {
    'reviewIntent': INTENT, 'ruleVersion': 'fixed-source-candidate-registration-v1',
    'discoveredRegionKey': REGION, 'discoveredLeadKey': None,
    'discoveredVia': 'Official OpenDataPhilly published raw export href; bounded normal robots/schema/aggregate GET. Existing restricted origins not retried.',
    'channelCategory': 'OFFICIAL_PERMIT_ROLE_SUPPLEMENT', 'entryUrl': CATALOG,
    'accessMethod': 'ANONYMOUS_HTTPS_GET; existing published Carto SQL API/table, metadata/aggregate research only',
    'providerPlatform': 'CARTO_SQL_API', 'originalPublisher': 'City of Philadelphia, Department of Licenses and Inspections',
    'datasetId': 'permits', 'datasetIdentity': 'phl.carto.com:permits',
    'independenceKey': 'CITY-OF-PHILADELPHIA:LI:PERMITS', 'mirrorNotIndependentEvidence': True,
    'independentDistributionChannelFromEclipse': True, 'newContactPlatform': False,
    'permissionReviewStatus': 'REVIEW_REQUIRED', 'permissionReviewPending': True,
    'permissionEvidenceUrl': CATALOG, 'declaredLicenseLabel': 'City of Philadelphia License',
    'fullDynamicLicenseArticle': 'NOT_READ_DYNAMIC_KNACK_CATALOG_SHELL_ONLY',
    'permissionConditions': ['Official catalog publishes API/download links with retained City rights, as-is/no-warranty and user-responsibility terms.', 'No CC0/public-domain, broad data reuse, contact publication, activation or outreach authorization established.'],
    'publicationEvidence': evidence, 'observedSchemaFields': list(schema['fields']),
    'applicationDateField': None, 'sourceDateSemantics': 'SOURCE_PERMIT_ISSUE_TIMESTAMP_NOT_APPLICATION_DATE',
    'noIssuedOrUpdatedDateFreshnessSubstitution': True, 'earlyDiscoverySuitability': 'NO_APPLICATION_DATE_IN_FULL_CURRENT_SCHEMA',
    'roleFields': {'contractorname': 'CONTRACTOR', 'opa_owner': 'OPA_PROPERTY_OWNER'},
    'applicantTypeField': 'applicanttype', 'applicantNameField': None, 'phoneFields': [], 'emailFields': [],
    'originalDetailStatus': 'NOT_RUN', 'contactsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
    'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
    'autoRefresh': False, 'readyForLeadPublication': False, 'sourceSnapshotActor': ACTOR,
    'aggregateScope': {'dateField': 'permitissuedate', 'sinceInclusive': '2026-11-11', 'throughExclusive': '2026-12-11', 'commercialFilter': 'Commercial', **aggregate},
    'rawCapturePermissionScope': 'Public research capture of Carto robots, official catalog/inline terms, zero-row complete schema and aggregate only. No personal sample archived here; no dataset reuse, source activation, contact publication or outreach authorization.',
}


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


source = {'source_key': KEY, 'source_version': 1, 'source_kind': 'ISSUED_PERMIT', 'channel_key': None,
    'provider_platform': 'CARTO_SQL_API', 'name': 'Philadelphia L&I public permit records - Carto role supplement',
    'source_url': CATALOG, 'api_endpoint': ENDPOINT, 'access_method': 'ANONYMOUS_HTTPS_GET; bounded research capture only',
    'publication_stage': 'PUBLIC_PERMIT_ISSUE_AND_DENIAL_DATES_NO_APPLICATION_DATE',
    'update_frequency': 'DAILY_CATALOG_CLAIM_NOT_APPLICATION_COVERAGE', 'verification': 'SAMPLE_READ',
    'status': 'DISCOVERED', 'permission_status': 'REVIEW_REQUIRED', 'permission_url': CATALOG,
    'sample_readable': True, 'early_lead_ready': False,
    'limitations': 'No application/received date or phone/email columns in current48-field schema. Only role supplement; original detail/Contacts/attachments unrun. Full dynamic license article not read; reuse permission remains under review.',
    'configuration': configuration, 'checked_at': captures[-1][0]['observedAt'], 'actor_key': ACTOR}
route = {'region_id': 77, 'source_id': None, 'purpose': 'CONTACT', 'priority': 20,
    'coverage_scope': 'Philadelphia public permit-record role supplement only; no pending/application-date coverage, contact-channel or procurement qualification.', 'actor_key': ACTOR}
duplicate_where = '(source_url=' + q(CATALOG) + " or lower(coalesce(source_url,'')) like '%phl.carto.com%' or lower(coalesce(api_endpoint,'')) like '%phl.carto.com%' or lower(configuration::text) like '%phl.carto.com%')"
sql = ['-- PREPARED ONLY. Root must verify unique project ref cqgahycxekkmjgowwldo and exact hash before execution.',
    '-- Source DISCOVERED/REVIEW_REQUIRED; PUBLIC_READ raw captures do not grant source reuse, activation, contact publication or outreach permission.',
    '-- No personal sample, contact values, Auth/tenant/lead writes or schema changes are present.',
    'begin;', "set local statement_timeout='30s';", "set local lock_timeout='5s';",
    'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));',
    require("exists(select 1 from private.discovery_regions where id=77 and region_key=" + q(REGION) + " and state_code='PA' and region_type='CITY')", 'PHILADELPHIA_REGION_SCOPE_CHANGED'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key=' + q(KEY) + ' and (source_version<>1 or actor_key<>' + q(ACTOR) + " or configuration->>'reviewIntent' is distinct from " + q(INTENT) + '))', 'PHILADELPHIA_SOURCE_INTENT_CONFLICT'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key<>' + q(KEY) + ' and ' + duplicate_where + ')', 'PHILADELPHIA_DUPLICATE_DATASET_REVIEW_EXISTING_SOURCE'),
    require("exists(select 1 from private.discovery_source_catalog where id=286 and source_key='PA-PHILADELPHIA-ECLIPSE' and source_version=2) and not exists(select 1 from private.discovery_source_catalog where source_key='PA-PHILADELPHIA-ECLIPSE' and source_version>2)", 'PHILADELPHIA_ECLIPSE_SNAPSHOT_CHANGED'),
    insert('source_catalog', source, 'source_key,source_version'), unchanged('source_catalog', source, 'PHILADELPHIA_SOURCE_REPLAY_DRIFT'),
    insert('region_source_routes', route, 'region_id,source_id,purpose'), unchanged('region_source_routes', route, 'PHILADELPHIA_ROUTE_REPLAY_DRIFT')]
for field, canonical, datatype, semantics in mappings:
    mapped = {'source_id': None, 'source_field': field, 'canonical_field': canonical, 'data_type': datatype, 'semantics': semantics, 'actor_key': ACTOR}
    sql.extend([insert('field_mappings', mapped, 'source_id,source_field'), unchanged('field_mappings', mapped, 'PHILADELPHIA_MAPPING_REPLAY_DRIFT')])
records = []
for entry, body in captures:
    record_key = 'CATALOG:' + entry['kind'] + ':phl-permits:20261211'
    payload = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': base64.b64encode(body).decode(),
        'bytes': len(body), 'httpStatus': 200, 'method': 'GET', 'kind': entry['kind'],
        'reviewIntent': INTENT, 'sourcePermissionStatus': 'REVIEW_REQUIRED',
        'datasetActivationAuthorized': False, 'captureOnly': True, 'sourcePermissionReviewRequired': True,
        'permissionBasis': configuration['rawCapturePermissionScope']}
    raw = {'source_id': None, 'source_record_id': record_key, 'source_url': entry['url'],
        'observed_at': entry['observedAt'], 'raw_hash': entry['rawHash'], 'permission_status': 'PUBLIC_READ',
        'permission_url': CATALOG, 'source_status': 'PUBLIC_RESEARCH_RESPONSE_SOURCE_REUSE_REVIEW_REQUIRED',
        'raw_payload': payload, 'actor_key': ACTOR}
    sql.extend([insert('records', raw, 'source_id,source_record_id,raw_hash'), unchanged('records', raw, 'PHILADELPHIA_RAW_REPLAY_DRIFT')])
    sql.append(require("exists(select 1 from private.discovery_records where source_id=" + sid + ' and source_record_id=' + q(record_key) +
        " and raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex') and octet_length(decode(raw_payload->>'body','base64'))=" + q(len(body)) + ')', 'PHILADELPHIA_RAW_BODY_HASH_INVALID'))
    records.append({k: raw[k] for k in ('source_record_id', 'source_url', 'observed_at', 'raw_hash')})
counts = {'source_catalog': 1, 'region_source_routes': 1, 'field_mappings': len(mappings), 'records': len(records)}
for table, count in counts.items():
    scope = 'source_key=' + q(KEY) if table == 'source_catalog' else 'source_id=' + sid
    sql.append(require('(select count(*) from private.discovery_' + table + ' where ' + scope + ')=' + str(count), 'PHILADELPHIA_EXACT_COUNT_' + table.upper()))
for table in ('leads', 'contact_candidates', 'contact_evidence', 'contact_searches'):
    sql.append(require('not exists(select 1 from private.discovery_' + table + ' where actor_key=' + q(ACTOR) + ')', 'PHILADELPHIA_UNAUTHORIZED_' + table.upper()))
sql.append('commit;')
content = '\n'.join(sql) + '\n'


def save(name, content):
    path = OUT / name
    if path.exists():
        assert path.read_text() == content, 'PRIVATE_PREPARATION_CHANGED_REVIEW_REQUIRED:' + name
    else:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            handle.write(content)
    return path


sqlpath = save('catalog-reviewed-import.local.sql', content)
preflight = """-- READ ONLY. No body, contact values, names or full configuration returned.
select jsonb_build_object('registry',current_database(),'region',(select jsonb_build_object('id',id,'key',region_key,'type',region_type,'stateCode',state_code) from private.discovery_regions where id=77),
'sources',(select jsonb_agg(jsonb_build_object('id',id,'key',source_key,'version',source_version,'kind',source_kind,'url',source_url,'endpoint',api_endpoint,'status',status,'permission',permission_status,'reviewIntent',configuration->>'reviewIntent') order by source_key,source_version)
from private.discovery_source_catalog where source_key in (""" + q(KEY) + ", 'PA-PHILADELPHIA-ECLIPSE') or " + duplicate_where + ')) as preflight;\n'
save('catalog-preflight.readonly.sql', preflight)
readback = """-- READ ONLY metadata, counts and hash validity; never returns body or contact values.
select jsonb_build_object('source',jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,'status',s.status,'permission',s.permission_status,'earlyLeadReady',s.early_lead_ready,'autoRefresh',s.configuration->'autoRefresh','permissionReviewPending',s.configuration->'permissionReviewPending','applicationDateField',s.configuration->'applicationDateField','reviewIntent',s.configuration->>'reviewIntent'),
'routes',(select count(*) from private.discovery_region_source_routes x where x.source_id=s.id and x.region_id=77 and x.purpose='CONTACT'),
'mappings',(select count(*) from private.discovery_field_mappings x where x.source_id=s.id),
'rawRecords',(select jsonb_agg(jsonb_build_object('key',r.source_record_id,'hash',r.raw_hash,'observedAt',r.observed_at,'httpStatus',r.raw_payload->>'httpStatus','capturePermission',r.permission_status,'captureOnly',r.raw_payload->'captureOnly','sourcePermissionReviewRequired',r.raw_payload->'sourcePermissionReviewRequired','hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')) order by r.source_record_id) from private.discovery_records r where r.source_id=s.id)) as result
from private.discovery_source_catalog s where s.source_key=""" + q(KEY) + ' and s.source_version=1;\n'
save('catalog-readback.readonly.sql', readback)
plan = {'status': 'PREPARED_NOT_EXECUTED', 'projectRef': REGISTRY['projectRef'], 'sourceKey': KEY, 'sourceVersion': 1,
    'sourceKind': 'ISSUED_PERMIT', 'regionId': 77, 'regionKey': REGION, 'routePurpose': 'CONTACT',
    'registryCapturedAt': REGISTRY['capturedAt'], 'actor': ACTOR, 'idempotencyKey': INTENT,
    'organization': 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE', 'counts': counts,
    'dedup': {'snapshotMatches': 0, 'snapshotCheckedSources': len(REGISTRY['sources']), 'currentCloudState': 'NOT_QUERIED_ROOT_PRECHECK_REQUIRED', 'samePublisherMirrorsNotIndependent': True},
    'existingEclipse': {'currentId': 286, 'currentVersion': 2, 'writes': 0},
    'sourceLifecycle': 'DISCOVERED', 'sourcePermission': 'REVIEW_REQUIRED', 'earlyLeadReady': False, 'autoRefresh': False,
    'applicationDateField': None, 'publicationDateField': 'permitissuedate', 'fullLicenseTermsArticle': 'NOT_READ_REVIEW_REQUIRED',
    'rawPermissionScope': configuration['rawCapturePermissionScope'], 'rawPermission': 'PUBLIC_READ',
    'rawCaptureOnly': True, 'sourcePermissionReviewRequired': True, 'datasetReuseOutreachPermissionGranted': False,
    'mappingFields': [m[0] for m in mappings], 'rawRecords': records,
    'excludedPersonalSample': 'carto-sample raw response and derived source-role observations are not present in SQL or raw archive proposal',
    'sqlPath': str(sqlpath.relative_to(ROOT)), 'sqlSha256': 'sha256:' + sha256(content.encode()).hexdigest(), 'sqlBytes': len(content.encode()),
    'preflightPath': str((OUT / 'catalog-preflight.readonly.sql').relative_to(ROOT)),
    'readbackPath': str((OUT / 'catalog-readback.readonly.sql').relative_to(ROOT)),
    'snapshotHash': 'sha256:' + sha256(REGISTRY_PATH.read_bytes()).hexdigest(),
    'validation': 'OFFLINE_ONLY_NO_SQL_SERVER_PARSE_OR_EXECUTION',
    'networkRequests': 0, 'cloudReads': 0, 'cloudWrites': 0, 'gitOperations': 0,
    'leadContactTenantAuthProjectWrites': 0, 'sourceActivations': 0, 'schemaPhysicalColumnChanges': 0}
save('catalog-plan.private.json', json.dumps(plan, indent=2) + '\n')
public_path = WORK / 'philadelphia-source-20261210.catalog-plan.json'
if public_path.exists():
    assert json.loads(public_path.read_text()) == plan
else:
    public_path.write_text(json.dumps(plan, indent=2) + '\n')
print(json.dumps({'status': plan['status'], 'counts': counts, 'sqlSha256': plan['sqlSha256'],
    'sqlBytes': plan['sqlBytes'], 'duplicateMatchesInSnapshot': 0, 'networkRequests': 0, 'cloudWrites': 0}))
