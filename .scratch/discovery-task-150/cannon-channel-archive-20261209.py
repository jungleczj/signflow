"""Offline A/B archive preparation for task150 Cannon; never connects or applies SQL."""
from pathlib import Path
import argparse, base64, hashlib, json, sys
sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from dynamic_source_registry import canonical_url, plan_discoveries, render_sql, snapshot_export_sql, write_private
BASE = ROOT / 'private/discovery-contact-review-20261205'
OUT = BASE / 'task150-cannon-channel-archive-20261209'
EVIDENCE = BASE / 'task150-cannon-current-identity-20261208'
PUBLIC = ROOT / '.scratch/discovery-task-150/cannon-channel-archive-20261209.json'
ACTOR = 'system:task150:cannon-channels:20261209'
INTENT = 'task150:cannon-channels-v1:20261209'
FORMAT = 'HTTP_RESPONSE_BODY_BASE64_V1'
PERMISSION_BASIS = ('Public observed response only, including access-denial responses; robots is access-policy only, '
                    'not a data license; source review required; no publishing or outreach grant.')


def digest(body):
    return 'sha256:' + hashlib.sha256(body).hexdigest()


def save(path, text):
    if path.exists():
        if path.read_text() != text:
            raise ValueError('ARCHIVE_OUTPUT_EXISTS_WITH_DIFFERENT_CONTENT')
    else:
        write_private(path, text)


def q(value):
    if value is None:
        return 'null'
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, sort_keys=True, separators=(',', ':'))) + '::jsonb'


def snapshot(path):
    raw = json.loads(Path(path).read_text())
    db = raw['rows'][0]['registry'] if 'rows' in raw else raw
    assert not db.get('truncated')
    assert all(isinstance(db[k], list) for k in ['sources', 'regions', 'routes', 'records', 'leads', 'searches'])
    assert db['cannonLeadId'] == 1
    return db


def latest_sources(db):
    result = {}
    for source in db['sources']:
        if source['key'] not in result or source['version'] > result[source['key']]['version']:
            result[source['key']] = source
    return result


def records_to_archive():
    reads = json.loads((EVIDENCE / 'requests.json').read_text())
    assert len(reads) == 12 and sum(r['status'] == 403 for r in reads) == 1
    result = []
    kind_sources = {
        'sales-tax-exact-address': 'contact:texas-sales-tax',
        'tabc-metadata': 'contact:alcohol-license',
        'tabc-exact-address': 'contact:alcohol-license',
        'current-pr': 'TX-AUSTIN-PLAN-REVIEW',
        'same-address-construction': 'TX-AUSTIN-ISSUED-CONSTRUCTION',
        'county-dba-index-entry': 'contact:travis-dba',
        'tdlr-exact-address': 'contact:tdlr-tenant',
        'tdlr-house-number-city': 'contact:tdlr-tenant',
    }
    robot_sources = {
        'https://data.texas.gov': 'contact:texas-sales-tax',
        'https://data.austintexas.gov': 'TX-AUSTIN-PLAN-REVIEW',
        'https://www.tccsearch.org': 'contact:travis-dba',
        'https://www.tdlr.texas.gov': 'contact:tdlr-tenant',
    }
    for read in reads:
        body = (EVIDENCE / read['rawFile']).read_bytes()
        assert digest(body) == 'sha256:' + read['rawHash']
        assert len(body) == read['bytes']
        key = robot_sources[read['origin']] if read['kind'] == 'robots' else kind_sources[read['kind']]
        item = {'label': str(read['sequence']) + ':' + read['kind'], 'sourceKey': key,
                'recordId': 'task150:cannon-current:20261208:' + str(read['sequence']) + ':' + read['kind'],
                'url': read['url'], 'observedAt': read['observedAt'], 'rawHash': digest(body),
                'permissionUrl': read['origin'] + '/robots.txt', 'rawPath': str(EVIDENCE / read['rawFile']),
                'httpStatus': read['status'], 'kind': read['kind'], 'method': read.get('method', 'GET')}
        if read['kind'] in ['tdlr-exact-address', 'tdlr-house-number-city']:
            item['method'] = 'POST'
            request_name = 'tdlr-public-address-search-request.json' if read['kind'] == 'tdlr-exact-address' else 'tdlr-house-number-city-request.json'
            item['request'] = json.loads((EVIDENCE / request_name).read_text())
        result.append(item)
    old = BASE / 'cannon-continuation-20261206'
    guidance = json.loads((old / 'source-reads-2.json').read_text())
    for key, label, url, filename in [
        ('contact:alcohol-license', 'tabc-discovery-guide', 'https://www.tabc.texas.gov/news/articles/tabc-updates-public-inquiry-data-tool-to-improve-user-experience-2022/', 'tabc-public-guidance.response'),
        ('contact:travis-dba', 'dba-discovery-guide', 'https://countyclerk.traviscountytx.gov/departments/recording/dbas/', 'travis-dba-public-guidance.response'),
    ]:
        meta = next(r for r in guidance if r['url'] == url)
        body = (old / filename).read_bytes()
        assert digest(body) == 'sha256:' + meta['sha256']
        result.append({'label': label, 'sourceKey': key,
                       'recordId': 'task150:cannon-channel:20261206:' + label,
                       'url': url, 'observedAt': meta['observed_at'], 'rawHash': digest(body),
                       'permissionUrl': url.split('/')[0] + '//' + url.split('/')[2] + '/robots.txt',
                       'rawPath': str(old / filename), 'httpStatus': 200, 'method': 'GET', 'kind': label})
    references = {
        'TX-AUSTIN-PLAN-REVIEW': next(r['url'] for r in result if r['kind'] == 'current-pr'),
        'TX-AUSTIN-ISSUED-CONSTRUCTION': next(r['url'] for r in result if r['kind'] == 'same-address-construction'),
        'contact:texas-sales-tax': next(r['url'] for r in result if r['kind'] == 'sales-tax-exact-address'),
        'contact:alcohol-license': next(r['url'] for r in result if r['kind'] == 'tabc-discovery-guide'),
        'contact:travis-dba': next(r['url'] for r in result if r['kind'] == 'dba-discovery-guide'),
        'contact:tdlr-tenant': 'https://www.tdlr.texas.gov/TABS/Search',
    }
    for item in result:
        item['accessPolicyUrl'] = item['permissionUrl']
        item['permissionUrl'] = references[item['sourceKey']]
    return result


def existing_record(db, item):
    matches = [r for r in db['records'] if r['rawHash'] == item['rawHash']
               and canonical_url(r['url']) == canonical_url(item['url'])]
    if len(matches) > 1:
        matches.sort(key=lambda r: r['id'])
    return matches[0] if matches else None


def source_guard(source):
    return ("if not exists(select 1 from private.discovery_source_catalog where id=" + str(source['id']) +
            ' and source_key=' + q(source['key']) + ' and source_version=' + str(source['version']) +
            ') or (select max(source_version) from private.discovery_source_catalog where source_key=' +
            q(source['key']) + ')<>' + str(source['version']) +
            " then raise exception 'CANNON_ARCHIVE_SOURCE_VERSION_CHANGED'; end if;")


def stage_a(db):
    items = records_to_archive()
    latest = latest_sources(db)
    pending = [r for r in items if not existing_record(db, r)]
    sql = ['begin;', "set local lock_timeout='5s';", "set local statement_timeout='30s';",
           'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT + ':raw') + ',0));']
    guards = sorted({r['sourceKey'] for r in pending})
    sql.append('do $$ begin\n' + '\n'.join(source_guard(latest[k]) for k in guards) + '\nend; $$;')
    for item in pending:
        source = latest[item['sourceKey']]
        body = Path(item['rawPath']).read_bytes()
        payload = {'format': FORMAT, 'body': base64.b64encode(body).decode(), 'bytes': len(body),
                   'httpStatus': item['httpStatus'], 'method': item['method'], 'kind': item['kind'],
                   'archiveIntent': INTENT, 'permissionScope': 'PUBLIC_OBSERVED_RESPONSE_ONLY_NOT_OUTREACH',
                   'permissionBasis': PERMISSION_BASIS, 'sourceReviewRequired': True,
                   'accessPolicyUrl': item['accessPolicyUrl'], 'denialResponseOnly': item['httpStatus'] in (401, 403, 429)}
        if item.get('request') is not None:
            payload['publicAddressSearchRequest'] = item['request']
        sql.append('insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,permission_url,source_status,raw_payload,actor_key) values (' +
                   ','.join([str(source['id']), q(item['recordId']), q(item['url']), q(item['observedAt']), q(item['rawHash']),
                             q('PUBLIC_READ'), q(item['permissionUrl']), q('HTTP' + str(item['httpStatus'])), j(payload), q(ACTOR)]) +
                   ') on conflict(source_id,source_record_id,raw_hash) do nothing;')
        sql.append('do $$ begin if not exists(select 1 from private.discovery_records where source_id=' + str(source['id']) +
                   ' and source_record_id=' + q(item['recordId']) + ' and raw_hash=' + q(item['rawHash']) +
                   ' and source_url=' + q(item['url']) + ' and observed_at=' + q(item['observedAt']) + '::timestamptz and raw_payload=' + j(payload) +
                   ' and actor_key=' + q(ACTOR) + ") then raise exception 'CANNON_ARCHIVE_RAW_PROOF_CONFLICT'; end if; end; $$;")
    sql.append('commit;')
    content = '\n'.join(sql) + '\n'
    save(OUT / 'A-records-v2.local.sql', content)
    readback = "select jsonb_build_object('actor'," + q(ACTOR) + ",'count',count(*),'records',jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,'recordId',r.source_record_id,'url',r.source_url,'rawHash',r.raw_hash,'observedAt',r.observed_at,'httpStatus',r.raw_payload->'httpStatus') order by r.id)) as archive_readback from private.discovery_records r where r.actor_key=" + q(ACTOR) + ';\n'
    save(OUT / 'A-readback.sql', readback)
    save(OUT / 'B-snapshot-export.sql', snapshot_export_sql())
    plan = {'stage': 'A_PREPARED_NOT_APPLIED', 'sqlRevision': 2,
            'supersedesPreparedSql': 'A-records.local.sql',
            'permissionBasis': PERMISSION_BASIS,
            'sqlFile': 'A-records-v2.local.sql', 'actor': ACTOR, 'idempotencyKey': INTENT,
            'organization': 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
            'writes': {'records': len(pending), 'source_catalog': 0, 'region_source_routes': 0,
                       'contact_searches': 0, 'field_mappings': 0},
            'rawCandidates': len(items), 'reusedArchivedRecords': len(items) - len(pending),
            'newSourceVersionsNotYetPlanned': True, 'cannonLeadId': db['cannonLeadId'],
            'rawHashChecksPassed': len(items), 'sqlSha256': digest(content.encode()), 'sqlBytes': len(content.encode()),
            'guardedExistingSources': [{'key': k, 'id': latest[k]['id'], 'version': latest[k]['version']} for k in guards],
            'networkRequestsThisPackage': 0, 'cloudWritesThisPackage': 0,
            'BPrerequisite': 'Root applies/reviews A, reads back real record IDs, then exports fresh snapshot including whitelisted httpStatus. No invented source/record IDs.',
            'sourceSemantics': {'tabc': 'DISCOVERED/REVIEW_REQUIRED; zero contacts; never ACTIVE',
                                'dba': 'PAUSED/REVIEW_REQUIRED by archived HTTP403, access UNAVAILABLE/query NOT_RUN; no robots denial'},
            'evidence': [{k: v for k, v in r.items() if k not in ['request', 'rawPath']} for r in items]}
    save(OUT / 'A-plan-v2.json', json.dumps(plan, indent=2) + '\n')
    PUBLIC.write_text(json.dumps(plan, indent=2) + '\n')
    print(json.dumps({k: plan[k] for k in ['stage', 'writes', 'rawCandidates', 'reusedArchivedRecords', 'sqlSha256', 'sqlBytes', 'networkRequestsThisPackage', 'cloudWritesThisPackage']}))


def stage_b(db):
    items = records_to_archive()
    bound = {}
    for item in items:
        record = existing_record(db, item)
        if record is None:
            raise ValueError('CANNON_A_REAL_RECORDS_REQUIRED_REFRESH_SNAPSHOT')
        bound[item['kind']] = record
    latest = latest_sources(db)
    lead = next(l for l in db['leads'] if l['id'] == db['cannonLeadId'])
    region = next(r for r in db['regions'] if r['id'] == lead['regionId'])
    assert region['key'] == 'US:TX:CITY:AUSTIN'
    common = {'sourceKind': 'IDENTITY', 'regionKey': region['key'], 'leadId': lead['id'],
              'scope': 'REGION_CHANNEL', 'discoveredBy': 'SAVED_SOURCE', 'accessMethod': 'PUBLIC_HTTP_READ'}
    def event(kind, entry_url, parent, channel, platform, publisher):
        record = bound[kind]
        return dict(common, entryUrl=entry_url, parentSourceKey=parent, channelKey=channel,
                    providerPlatform=platform, originalPublisherUrl=publisher,
                    discoveryRecordId=record['id'], rawHash=record['rawHash'])
    query_item = next(r for r in items if r['kind'] == 'tabc-exact-address')
    discoveries = [
        event('tabc-discovery-guide', 'https://data.texas.gov/dataset/TABC-License-Information/7hf9-qc9f/data',
              'contact:alcohol-license', 'alcohol-license', 'SOCRATA_TABC', 'https://www.tabc.texas.gov/'),
        event('tabc-exact-address', query_item['url'], 'contact:alcohol-license', 'alcohol-license',
              'SOCRATA_TABC', 'https://www.tabc.texas.gov/'),
        event('dba-discovery-guide', 'https://www.tccsearch.org/', 'contact:travis-dba',
              'travis-dba', 'TRAVIS_DBA', 'https://countyclerk.traviscountytx.gov/'),
    ]
    denial = bound['county-dba-index-entry']
    discoveries[-1]['accessCheck'] = {'type': 'HTTP_STATUS', 'httpStatus': 403,
                                      'evidenceRecordId': denial['id'], 'rawHash': denial['rawHash']}
    plan = plan_discoveries(db, discoveries, actor=ACTOR, idempotency_key=INTENT)
    assert len(plan['sources']) == len(plan['routes']) == 2
    tabc_source = next(s for s in plan['sources'] if s['channelKey'] == 'alcohol-license')
    dba_source = next(s for s in plan['sources'] if s['channelKey'] == 'travis-dba')
    assert (tabc_source['status'], tabc_source['permission']) == ('DISCOVERED', 'REVIEW_REQUIRED')
    assert (dba_source['status'], dba_source['permission']) == ('PAUSED', 'REVIEW_REQUIRED')
    assert not any(s['earlyLeadReady'] or s['sampleReadable'] for s in plan['sources'])
    save(OUT / 'B-discoveries.json', json.dumps(discoveries, indent=2) + '\n')
    save(OUT / 'B-dynamic-plan.json', json.dumps(plan, indent=2) + '\n')
    sql = render_sql(plan)
    assert sql.endswith('commit;\n')
    sql = sql[:-len('commit;\n')]
    old_keys = ['TX-AUSTIN-PLAN-REVIEW', 'TX-AUSTIN-ISSUED-CONSTRUCTION',
                'contact:texas-sales-tax', 'contact:tdlr-tenant']
    sql += 'do $$ begin\n' + '\n'.join(source_guard(latest[k]) for k in old_keys) + '\nend; $$;\n'
    def source_ref(source):
        cfg = source['configuration']['dynamicRegistry']
        return '(select id from private.discovery_source_catalog where source_key=' + q(source['key']) + " and configuration#>>'{dynamicRegistry,registrationKey}'=" + q(cfg['registrationKey']) + ')'
    attempt_specs = [
        ('current-pr', latest['TX-AUSTIN-PLAN-REVIEW'], 'NOT_FOUND', 0,
         {'rawReturnedRows': 1, 'resultCountMeaning': 'currentTenantIdentity', 'tenantFieldPresent': False}),
        ('same-address-construction', latest['TX-AUSTIN-ISSUED-CONSTRUCTION'], 'NOT_FOUND', 0,
         {'rawReturnedRows': 8, 'applied2026Rows': 0, 'resultCountMeaning': 'currentTenantIdentity'}),
        ('sales-tax-exact-address', latest['contact:texas-sales-tax'], 'AMBIGUOUS', 4,
         {'rawReturnedRows': 4, 'qualifyingCurrentTenantIdentities': 0, 'historicalOnlyNotContactPublication': True}),
        ('tabc-exact-address', tabc_source, 'NOT_FOUND', 0,
         {'rawReturnedRows': 0, 'existingAndProposedAddressQueried': True, 'doesNotProveNoRestaurant': True}),
        ('tdlr-exact-address', latest['contact:tdlr-tenant'], 'NOT_FOUND', 0,
         {'rawReturnedRows': 0, 'fullStreetQuery': True}),
        ('tdlr-house-number-city', latest['contact:tdlr-tenant'], 'AMBIGUOUS', 1,
         {'rawReturnedRows': 1, 'estimatedStartYear': 2010, 'fullStreetMatch': False, 'currentTenantProven': False}),
        ('county-dba-index-entry', dba_source, 'UNAVAILABLE', None,
         {'phase': 'ACCESS_PROBE', 'httpStatus': 403, 'queryExecuted': False, 'queryOutcome': 'NOT_RUN'}),
        ('county-dba-business-query', dba_source, 'NOT_RUN', None,
         {'phase': 'BUSINESS_QUERY', 'accessOutcome': 'UNAVAILABLE', 'httpStatus': 403, 'queryExecuted': False,
          'accessObservedAt': denial['observedAt']}),
    ]
    for kind, source, outcome, count, notes in attempt_specs:
        record = denial if kind == 'county-dba-business-query' else bound[kind]
        checked = None if outcome == 'NOT_RUN' else record['observedAt']
        ref = source_ref(source) if source in plan['sources'] else str(source['id'])
        search_key = INTENT + ':' + kind
        note_text = json.dumps(dict(notes, ruleVersion='cannon-current-identity-review-v1',
                                    currentTenantUnverified=True, outreachAuthorized=False), sort_keys=True)
        sql += 'insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,result_count,notes,actor_key) values (' + ','.join([q(search_key), str(lead['id']), ref, q(outcome), q(checked), str(record['id']), q(count), q(note_text), q(ACTOR)]) + ') on conflict(search_key) do nothing;\n'
        sql += 'do $$ begin if not exists(select 1 from private.discovery_contact_searches where search_key=' + q(search_key) + ' and lead_id=' + str(lead['id']) + ' and source_id=' + ref + ' and outcome=' + q(outcome) + ' and checked_at is not distinct from ' + q(checked) + '::timestamptz and result_count is not distinct from ' + q(count) + ' and evidence_record_id=' + str(record['id']) + ' and notes=' + q(note_text) + ' and actor_key=' + q(ACTOR) + ") then raise exception 'CANNON_SEARCH_INTENT_CONFLICT'; end if; end; $$;\n"
    sql += 'commit;\n'
    save(OUT / 'B-registry-and-searches.local.sql', sql)
    b_summary = {'stage': 'B_PREPARED_NOT_APPLIED', 'actor': ACTOR, 'idempotencyKey': INTENT,
                 'writes': {'source_catalog': 2, 'region_source_routes': 2, 'contact_searches': 8, 'records': 0},
                 'sourceStates': [{'key': s['key'], 'version': s['version'], 'expectedVersion': s['expectedVersion'],
                                   'status': s['status'], 'permission': s['permission']} for s in plan['sources']],
                 'allProofRecordIdsRealFromFreshDbSnapshot': True, 'sourceContract': 'dynamic-contact-registry-v1',
                 'sqlSha256': digest(sql.encode()), 'sqlBytes': len(sql.encode()),
                 'networkRequestsThisPackage': 0, 'cloudWritesThisPackage': 0,
                 'searchOutcomes': [{'kind': k, 'outcome': o, 'resultCount': c,
                                     'checkedAt': None if o == 'NOT_RUN' else (denial if k == 'county-dba-business-query' else bound[k])['observedAt']} for k, s, o, c, n in attempt_specs]}
    save(OUT / 'B-plan.json', json.dumps(b_summary, indent=2) + '\n')
    print(json.dumps(b_summary))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', choices=['A', 'B'])
    parser.add_argument('--snapshot', type=Path, default=OUT / 'db-snapshot.local.json')
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True, mode=0o700)
    db = snapshot(args.snapshot)
    (stage_a if args.stage == 'A' else stage_b)(db)


if __name__ == '__main__':
    main()
