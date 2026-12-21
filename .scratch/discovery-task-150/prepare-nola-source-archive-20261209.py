"""Prepare one reviewed source/route/mapping/raw batch; never execute SQL."""
from pathlib import Path
from hashlib import sha256
import base64
import json
import os

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / 'private/discovery-contact-review-20261205'
WORK = ROOT / '.scratch/discovery-task-150'
ACTOR = 'system:task150:nola-fixed-source:20261209'
INTENT = 'task150:nola-fixed-source-v1:20261209'
KEY = 'us-la-new-orleans-submitted-building'
pref = json.loads((WORK / 'nola-source-preflight-20261209.json').read_text())['rows'][0]['preflight']
assert pref['newSourceRows'] == pref['intentRows'] == 0
assert pref['nolaRegion'] == {'id': 37, 'key': 'US:LA:CITY:NEW_ORLEANS'}
report = json.loads((WORK / 'nola-local-first-20261209.json').read_text())
assert len(report['reads']) == 1
read = report['reads'][0]
assert read['outcome'] == 'COMPLETE' and read['allPagesComplete']
assert read['requests'] == 2 and read['recordCount'] == 56 and read['candidateCount'] == 4
registry = json.loads((PRIVATE / 'task150-nola-local-proposal-20261209.json').read_text())['rows'][0]['registry']
source = next(s for s in registry['sources'] if s['key'] == KEY)
config = dict(source['configuration']); config.pop('localReviewProposal')
old = PRIVATE / 'task150-next-city-fixed-20261208'
requests = json.loads((old / 'requests.json').read_text())
metadata = next(r for r in requests if r['label'] == 'nola-application-data-metadata')
meta_body = (old / metadata['body_file']).read_bytes()
assert metadata['status'] == 200 and sha256(meta_body).hexdigest() == metadata['sha256']
meta = json.loads(meta_body)
assert meta['id'] == 'aib5-en5t' and meta.get('licenseId') is None
assert 'application_submitted' in {c['fieldName'] for c in meta['columns']}
run_dir = next((PRIVATE / 'task150-nola-local-first-20261209').iterdir())
manifest = json.loads((run_dir / 'manifest.json').read_text())
page = next(r for r in manifest if r.get('page') == 1)
page_body = (run_dir / page['rawFile']).read_bytes()
assert page['status'] == 200 and len(json.loads(page_body)) == 56
assert 'sha256:' + sha256(page_body).hexdigest() == page['rawHash']
policy_dir = PRIVATE / 'task150-nola-policy-20261209'
policy = json.loads((policy_dir / 'policy-mime-correct-manifest.json').read_text())
policy_body = (policy_dir / 'policy-mime-correct.response').read_bytes()
assert policy['status'] == 200 and policy['pdf'] and policy['openLicenseBasis'] and policy['commercialUse'] and policy['bulkOrApi']
assert policy['rawHash'] == 'sha256:' + sha256(policy_body).hexdigest()
config.update(reviewIntent=INTENT, provider_platform='SOCRATA',
              metadataHash='sha256:' + metadata['sha256'], metadataLicenseId=None,
              policyHash=policy['rawHash'], sourceApplicationRows=56, reviewCandidateCount=4,
              runtimeObservedAt=page['observedAt'], signQueryEmptyDoesNotProveAbsence=True,
              sameStoreSignNeverExcludes=True, contactSearchStatus='NOT_RUN')


def q(value):
    return "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, separators=(',', ':'), sort_keys=True)) + '::jsonb'


target = '(select id from private.discovery_source_catalog where source_key=' + q(KEY) + ' and source_version=1)'
sql = ['begin;', "set local lock_timeout='5s';", "set local statement_timeout='30s';",
       'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));',
       "do $$ begin if not exists(select 1 from private.discovery_regions where id=37 and region_key='US:LA:CITY:NEW_ORLEANS') "
       'or exists(select 1 from private.discovery_source_catalog where source_key=' + q(KEY) + ' and (source_version<>1 or actor_key<>' + q(ACTOR) + ")) then raise exception 'NOLA_SOURCE_SCOPE_CHANGED'; end if; end; $$;",
       'insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) values (' +
       ','.join([q(KEY), '1', q('APPLICATION'), 'null', q('SOCRATA'),
                 q('New Orleans submitted commercial renovation applications'),
                 q('https://data.nola.gov/Housing-Land-Use-and-Blight/Permit-Application-Data-for-the-Office-of-Business/aib5-en5t'),
                 q(source['endpoint']), q('Bounded anonymous SODA GET; source-date keyset; nola-submitted-storefront-v1; explicit REVIEW only.'),
                 q('APPLICATION_SUBMITTED_WITH_MIXED_LIFECYCLE'), q('SOURCE_METADATA_REFRESH'), q('SAMPLE_READ'), q('VERIFIED'), q('PUBLIC_READ'), q(policy['url']),
                 'true', 'false', q('Advertised construction types do not establish sign application coverage. Current tenant, signage need and supplier status require further evidence; no automatic refresh.'),
                 j(config), q(page['observedAt']), q(ACTOR)]) + ') on conflict(source_key,source_version) do nothing;',
       'do $$ begin if not exists(select 1 from private.discovery_source_catalog where id=' + target + ' and configuration=' + j(config) + " and status='VERIFIED' and permission_status='PUBLIC_READ' and actor_key=" + q(ACTOR) + ") then raise exception 'NOLA_SOURCE_VERSION_CONFLICT'; end if; end; $$;",
       'insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key) values (37,' + target + ",'DISCOVER',10," + q('New Orleans city Business Use renovation applications; source application day. Not statewide and not complete sign coverage.') + ',' + q(ACTOR) + ') on conflict(region_id,source_id,purpose) do nothing;']
maps = {
    'prmtid': ('record_id', 'TEXT', 'Source text cursor; stable permit project identity.'),
    'permitnumber': ('permit_number', 'TEXT', 'Published application/permit number.'),
    'address': ('address', 'TEXT', 'Verbatim source address; do not drop suite or merge tenants.'),
    'currentstatus': ('source_status', 'TEXT', 'Source lifecycle status, not supplier selection.'),
    'landuse': ('land_use', 'TEXT', 'Business Use qualifier is not proof of storefront work.'),
    'status': ('source_status_code', 'TEXT', 'Preserved source status code.'),
    'descr': ('description', 'TEXT', 'Immutable scope; public summary derives from reviewed rule.'),
    'isclosed': ('is_closed', 'BOOLEAN_TEXT', 'Source False/True text, closure is not activity.'),
    'isdeleted': ('is_deleted', 'BOOLEAN_TEXT', 'Deleted source rows cannot qualify.'),
    'class': ('permit_class', 'TEXT', 'Building class; advertised classes do not establish sign coverage.'),
    'type': ('permit_type', 'TEXT', 'Renovation type, not an inferred future sign permit.'),
    'use': ('source_use', 'TEXT', 'Broad source use; deterministic review still checks new storefront scope.'),
    'application_submitted': ('applied_on', 'DATE_NOMINAL', 'Original source application day; sole recency cursor.'),
    'issue_date': ('issued_on', 'DATE_NOMINAL', 'Issuance must not refresh application age.'),
    'd_create': ('source_created_at', 'DATETIME_SOURCE', 'Source creation is preserved, never substitutes for application day.'),
    'longitude': ('longitude', 'DECIMAL', 'Actual source coordinate only.'),
    'latitude': ('latitude', 'DECIMAL', 'Actual source coordinate only.'),
}
assert set(maps) == set(config['scanRecipe']['select'])
for field, (canonical, data_type, semantics) in maps.items():
    sql.append('insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key) values (' + target + ',' + ','.join(map(q, (field, canonical, data_type, semantics, ACTOR))) + ') on conflict(source_id,source_field) do nothing;')
snapshots = [
    ('METADATA:aib5-en5t:20261208', metadata['url'], metadata['observed_at'], meta_body, 'SODA_METADATA'),
    ('APPLICATIONS:20261110:20261210:PAGE:1', page['url'], page['observedAt'], page_body, 'APPLICATION_PAGE'),
    ('POLICY:NO-AA135:20261209', policy['url'], policy['observedAt'], policy_body, 'OFFICIAL_POLICY'),
]
for record_id, url, observed_at, body, kind in snapshots:
    payload = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': base64.b64encode(body).decode(), 'bytes': len(body), 'httpStatus': 200, 'method': 'GET', 'kind': kind}
    if kind == 'APPLICATION_PAGE':
        payload.update(since='2026-11-10', throughExclusive='2026-12-10', candidateRule='nola-submitted-storefront-v1', page=1, allPagesComplete=True)
    sql.append('insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,permission_url,raw_payload,actor_key) values (' + target + ',' + ','.join([q(record_id), q(url), q(observed_at), q('sha256:' + sha256(body).hexdigest()), q('PUBLIC_READ'), q(policy['url']), j(payload), q(ACTOR)]) + ') on conflict(source_id,source_record_id,raw_hash) do nothing;')
counts = {'source_catalog': 1, 'region_source_routes': 1, 'field_mappings': 17, 'records': 3}
for table, expected in counts.items():
    sql.append('do $$ begin if (select count(*) from private.discovery_' + table + ' where actor_key=' + q(ACTOR) + ')<>' + str(expected) + " then raise exception 'NOLA_IMPORT_COUNT_MISMATCH'; end if; end; $$;")
sql.append('commit;')
content = '\n'.join(sql) + '\n'
directory = PRIVATE / 'task150-nola-source-archive-20261209'; directory.mkdir(mode=0o700, exist_ok=True)
out = directory / 'reviewed-import.local.sql'
if out.exists():
    assert out.read_text() == content
else:
    with os.fdopen(os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as f:
        f.write(content)
plan = {'projectRef': 'cqgahycxekkmjgowwldo', 'organization': 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE', 'actor': ACTOR, 'idempotencyKey': INTENT,
        'counts': counts, 'sourceKey': KEY, 'sourceVersion': 1, 'regionKey': 'US:LA:CITY:NEW_ORLEANS',
        'status': 'VERIFIED', 'autoRefresh': False, 'earlyLeadReady': False,
        'leadContactAuthTenantProjectSchemaWrites': 0, 'sqlSha256': sha256(content.encode()).hexdigest(), 'sqlBytes': len(content.encode()),
        'readback': 'Exact actor-scoped counts, raw body hashes, configuration equality; old issued-source version unchanged; fresh DB export then REVIEW re-run.'}
(WORK / 'nola-source-archive-plan-20261209.json').write_text(json.dumps(plan, indent=2))
print(json.dumps(plan))
