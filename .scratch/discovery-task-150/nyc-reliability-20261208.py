"""One observation-day NYC health package, at most four public GETs, no retry.

Raw bodies stay private. This file neither mutates the registry nor accesses DB.
"""
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
import json
import sys
import urllib.parse
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from run_discovery import PublicReadTransport
from fixed_source_scan import _query

REPORT = ROOT / '.scratch/discovery-task-150/nyc-reliability-20261208.json'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-reliability-20261208'
REGISTRY = ROOT / 'private/discovery-contact-review-20261205/task150-runtime-registry-193-20261208.json'
OLD_ROOT = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-source-review-v2'
KEY = 'us-ny-nyc-dob-now-job-application-filings'


def digest(raw):
    return 'sha256:' + sha256(raw).hexdigest()


def registry_source(value):
    if isinstance(value, dict):
        if value.get('key') == KEY and value.get('version') == 3:
            return value
        for item in value.values():
            result = registry_source(item)
            if result:
                return result
    elif isinstance(value, list):
        for item in value:
            result = registry_source(item)
            if result:
                return result
    return None


def main():
    if REPORT.exists() or PRIVATE.exists():
        raise SystemExit('EXISTING_EVIDENCE_NOT_OVERWRITTEN')
    registry_raw = REGISTRY.read_bytes()
    source = registry_source(json.loads(registry_raw))
    assert source and source['permission'] == 'PUBLIC_READ'
    recipe = source['configuration']['scanRecipe']
    assert source['endpoint'] == 'https://data.cityofnewyork.us/resource/w9ak-ipjd.json'
    assert recipe['dateField'] == 'filing_date'
    today = datetime.now(timezone.utc).date()
    assert today == date(2026, 12, 8), 'OBSERVATION_DAY_CHANGED'
    through = today + timedelta(days=1)
    since = through - timedelta(days=30)
    old_raw = (OLD_ROOT / 'initial-gc-cohort-rows.response').read_bytes()
    old_rows = json.loads(old_raw)
    old_request = next(row for row in json.loads((OLD_ROOT / 'requests.json').read_text())
                       if row['name'] == 'initial-gc-cohort-rows')
    assert digest(old_raw) == old_request['rawHash']
    keywords = ('RESTAURANT', 'RETAIL', 'STOREFRONT', 'COFFEE', 'CAFE', 'BAKERY', 'SALON', 'DELI')
    def matches(row):
        return (row.get('job_type') in ('Alteration', 'Alteration CO')
                and row.get('general_construction_work_type_') == 'YES'
                and row.get('job_filing_number', '').endswith('-I1')
                and any(word in row.get('job_description', '').upper() for word in keywords))
    report = {
        'sourceKey': KEY, 'sourceVersion': source['version'], 'endpoint': source['endpoint'],
        'registryFile': str(REGISTRY.relative_to(ROOT)), 'registryHash': digest(registry_raw),
        'recipeHash': digest(json.dumps(recipe, sort_keys=True, separators=(',', ':')).encode()),
        'startedAt': datetime.now(timezone.utc).isoformat(),
        'window': {'sinceInclusive': since.isoformat(), 'throughExclusive': through.isoformat()},
        'requestLimit': 4, 'retries': 0, 'cloudWrites': 0, 'configurationWrites': 0,
        'sourceActivated': False, 'checkpointAdvanced': False,
        'offline': {
            'evidenceLabel': 'OBSERVED_OLD_SNAPSHOT_ONLY',
            'path': str((OLD_ROOT / 'initial-gc-cohort-rows.response').relative_to(ROOT)),
            'observedAt': old_request['observedAt'], 'rawHash': digest(old_raw),
            'rows': len(old_rows), 'matchesSavedV3BasePredicate': sum(map(matches, old_rows)),
            'rowsInPriorWindow': sum('2026-11-08' <= row['filing_date'] < '2026-12-08' for row in old_rows),
            'rowsInCurrentWindow': sum(since.isoformat() <= row['filing_date'] < through.isoformat() for row in old_rows),
            'dateMin': min(row['filing_date'] for row in old_rows),
            'dateMax': max(row['filing_date'] for row in old_rows),
            'jobTypeCounts': dict(Counter(row['job_type'] for row in old_rows)),
            'notProofOfCurrentSourceRecovery': True,
        },
        'controls': [], 'currentCohortCount': None, 'allPagesComplete': False,
    }
    transport = PublicReadTransport(PRIVATE, request_limit=4)
    def read(label, params=None, query=None):
        url = source['endpoint'] + '?' + (query if query is not None else urlencode(params))
        response = transport.read(url)
        transport.capture({**response, 'url': url, 'kind': label, 'sourceKey': KEY, 'sourceVersion': 3})
        control = {'label': label, 'status': response['status'], 'observedAt': response['observedAt'],
                   'rawHash': digest(response['body']), 'bytes': len(response['body'])}
        report['controls'].append(control)
        if response['status'] != 200:
            raise ValueError('SOURCE_CONTROL_HTTP_' + str(response['status']))
        rows = json.loads(response['body'])
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise ValueError('SOURCE_CONTROL_SCHEMA')
        control['rowCount'] = len(rows)
        return rows
    try:
        transport.prepare(source['endpoint'])
        anchors = read('KNOWN_ANCHOR', {
            '$select': 'job_filing_number,filing_date,general_construction_work_type_,job_type',
            '$where': "job_filing_number='B01493325-I1'", '$limit': 1,
        })
        if len(anchors) != 1 or anchors[0].get('job_filing_number') != 'B01493325-I1':
            raise ValueError('SOURCE_ANCHOR_NOT_PRESENT')
        report['anchorSourceFields'] = {key: anchors[0].get(key) for key in
                                       ('filing_date', 'general_construction_work_type_', 'job_type')}
        rows = read('SAVED_V3_CURRENT_WINDOW', query=_query(recipe, since, through, None, 100))
        report['currentCohortCount'] = len(rows)
        report['allPagesComplete'] = len(rows) < 100
        if any(not since.isoformat() <= row.get('filing_date', '') < through.isoformat() for row in rows):
            raise ValueError('SOURCE_WINDOW_MISMATCH')
        # One bounded anchor-scope control tests the same saved predicates/date literals;
        # it is diagnostic only and never substituted for the current full-cohort read.
        anchor_recipe = dict(recipe)
        anchor_recipe['baseWhere'] = '(' + recipe['baseWhere'] + ") AND job_filing_number='B01493325-I1'"
        anchor_recipe['select'] = ['job_filing_number', 'filing_date', 'job_type', 'general_construction_work_type_']
        scoped = read('SAVED_V3_ANCHOR_SCOPE', query=_query(anchor_recipe, since, through, None, 1))
        report['savedPredicateAnchorMatch'] = len(scoped) == 1
        report['outcome'] = 'RECOVERED_READ_OBSERVED' if rows else 'EMPTY_SCOPE_WITH_HEALTHY_ANCHOR'
        report['repeatabilityProven'] = False
    except Exception as error:
        report['outcome'] = 'STOPPED'
        report['reason'] = str(error) if isinstance(error, ValueError) else type(error).__name__
        report['repeatabilityProven'] = False
    finally:
        report['requests'] = transport.requests
        report['finishedAt'] = datetime.now(timezone.utc).isoformat()
        report['manifest'] = str((PRIVATE / 'manifest.json').relative_to(ROOT))
        REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
        print(json.dumps({key: report.get(key) for key in
                          ('sourceKey', 'sourceVersion', 'outcome', 'reason', 'requests',
                           'currentCohortCount', 'allPagesComplete', 'retries', 'cloudWrites')}, ensure_ascii=False))


def remaining_single_day_control():
    """Use only the last request after a healthy anchor and failed broad cohort.

    This is a distinct smaller date scope, not a retry; the prior 503 remains.
    Reuse the robots bytes observed minutes ago without another HTTP request.
    """
    report = json.loads(REPORT.read_text())
    assert report['requests'] == 3 and report['requestLimit'] == 4
    assert report['controls'][0]['status'] == 200
    assert report['controls'][1]['status'] == 503
    assert report['reason'] == 'SOURCE_CONTROL_HTTP_503'
    assert report['anchorSourceFields']['filing_date'] == '2026-12-03T00:00:00.000'
    assert datetime.now(timezone.utc) - datetime.fromisoformat(report['finishedAt']) < timedelta(minutes=15)
    manifest = json.loads((PRIVATE / 'manifest.json').read_text())
    assert len(manifest) == 3 and all(row['status'] not in (401, 403, 429) for row in manifest)
    robots_entry = manifest[0]
    assert robots_entry['kind'] == 'ROBOTS' and robots_entry['status'] == 200
    robots_raw = (PRIVATE / robots_entry['rawFile']).read_bytes()
    assert digest(robots_raw) == robots_entry['rawHash']
    registry_raw = REGISTRY.read_bytes()
    assert digest(registry_raw) == report['registryHash']
    source = registry_source(json.loads(registry_raw))
    recipe = source['configuration']['scanRecipe']
    url = source['endpoint'] + '?' + _query(recipe, date(2026, 12, 3), date(2026, 12, 4), None, 100)
    transport = PublicReadTransport(PRIVATE / 'short-day-control', request_limit=1)
    transport.origin = urllib.parse.urlsplit(source['endpoint'])
    transport.robots = urllib.robotparser.RobotFileParser()
    transport.robots.parse(robots_raw.decode('utf-8').splitlines())
    short = {'label': 'SAVED_V3_SHORT_DAY', 'sinceInclusive': '2026-12-03',
             'throughExclusive': '2026-12-04', 'samePredicateSelectOrderLimit': True,
             'robotsReusedFromCurrentObservation': True, 'repeatabilityProven': False}
    try:
        response = transport.read(url)
        transport.capture({**response, 'url': url, 'kind': short['label'], 'sourceKey': KEY, 'sourceVersion': 3})
        short.update(status=response['status'], observedAt=response['observedAt'],
                     rawHash=digest(response['body']), bytes=len(response['body']))
        if response['status'] != 200:
            raise ValueError('SOURCE_CONTROL_HTTP_' + str(response['status']))
        rows = json.loads(response['body'])
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise ValueError('SOURCE_CONTROL_SCHEMA')
        short['rowCount'] = len(rows)
        short['allPagesComplete'] = len(rows) < 100
        short['anchorIncluded'] = any(row.get('job_filing_number') == 'B01493325-I1' for row in rows)
        short['rowsWithinWindow'] = all('2026-12-03' <= row.get('filing_date', '') < '2026-12-04' for row in rows)
        short['allInitialGCAlterations'] = all(row.get('job_filing_number', '').endswith('-I1')
                                              and row.get('general_construction_work_type_') == 'YES'
                                              and row.get('job_type') in ('Alteration', 'Alteration CO') for row in rows)
        short['outcome'] = 'SHORT_COHORT_READ_OBSERVED' if rows else 'EMPTY_SHORT_SCOPE'
    except Exception as error:
        short.update(outcome='STOPPED', reason=str(error) if isinstance(error, ValueError) else type(error).__name__)
    finally:
        short['manifest'] = str((transport.directory / 'manifest.json').relative_to(ROOT))
        report['shortDayControl'] = short
        report['requests'] += transport.requests
        report['finishedAt'] = datetime.now(timezone.utc).isoformat()
        REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
        print(json.dumps({'totalRequests': report['requests'], 'shortControl': short,
                          'originalBroadOutcome': report['outcome'], 'originalBroadReason': report['reason']}, ensure_ascii=False))


def verify_evidence():
    """Offline verification only; never open a network connection."""
    from nyc_storefront import review_storefront_application
    report = json.loads(REPORT.read_text())
    all_items = []
    for manifest_path in (PRIVATE / 'manifest.json', PRIVATE / 'short-day-control/manifest.json'):
        for item in json.loads(manifest_path.read_text()):
            raw = (manifest_path.parent / item['rawFile']).read_bytes()
            assert digest(raw) == item['rawHash'] and len(raw) == item['bytes'], 'RAW_BYTES_HASH_MISMATCH'
            observed = datetime.fromisoformat(item['observedAt'])
            assert observed.tzinfo is not None and observed.utcoffset() == timedelta(0), 'UTC_REQUIRED'
            all_items.append((item, raw))
    assert len(all_items) == report['requests'] == report['requestLimit'] == 4, 'REQUEST_BUDGET_MISMATCH'
    assert [item['kind'] for item, _ in all_items] == [
        'ROBOTS', 'KNOWN_ANCHOR', 'SAVED_V3_CURRENT_WINDOW', 'SAVED_V3_SHORT_DAY']
    assert [item['status'] for item, _ in all_items] == [200, 200, 503, 200]
    assert report['cloudWrites'] == report['configurationWrites'] == report['retries'] == 0
    assert report['currentCohortCount'] is None and not report['allPagesComplete']
    assert report['outcome'] == 'STOPPED' and not report['repeatabilityProven']
    broad = urllib.parse.parse_qs(urllib.parse.urlsplit(all_items[2][0]['url']).query)
    narrow = urllib.parse.parse_qs(urllib.parse.urlsplit(all_items[3][0]['url']).query)
    for key in ('$select', '$order', '$limit'):
        assert broad[key] == narrow[key], 'NON_DATE_CONTROL_CHANGED'
    expected_where = broad['$where'][0].replace('2026-11-09T00:00:00.000', '2026-12-03T00:00:00.000').replace(
        '2026-12-09T00:00:00.000', '2026-12-04T00:00:00.000')
    assert expected_where == narrow['$where'][0], 'NON_DATE_CONTROL_CHANGED'
    rows = json.loads(all_items[3][1])
    assert len(rows) == 7 < int(narrow['$limit'][0])
    keywords = ('RESTAURANT', 'RETAIL', 'STOREFRONT', 'COFFEE', 'CAFE', 'BAKERY', 'SALON', 'DELI')
    for row in rows:
        assert '2026-12-03' <= row['filing_date'] < '2026-12-04'
        assert row['job_filing_number'].endswith('-I1')
        assert row['general_construction_work_type_'] == 'YES'
        assert row['job_type'] in ('Alteration', 'Alteration CO')
        assert any(word in row['job_description'].upper() for word in keywords)
    assert any(row['job_filing_number'] == 'B01493325-I1' for row in rows)
    candidate_count = sum(review_storefront_application(row, date(2026, 12, 3), date(2026, 12, 4)) is not None for row in rows)
    old = json.loads((OLD_ROOT / 'initial-gc-cohort-rows.response').read_bytes())
    old_day = [row for row in old if '2026-12-03' <= row['filing_date'] < '2026-12-04']
    short = report['shortDayControl']
    short.update(existingReviewerCandidateCount=candidate_count, reviewerVersion='nyc-initial-storefront-v2',
                 signScopeChecked=False, buyerIdentityChecked=False, firstPermitDatePresent=sum(bool(row.get('first_permit_date')) for row in rows),
                 priorSnapshotSameDayRows=len(old_day),
                 currentRecordSetChangedFromPriorSnapshot={row['job_filing_number'] for row in rows} != {row['job_filing_number'] for row in old_day})
    report['verification'] = {'outcome': 'PASS', 'mode': 'OFFLINE_ONLY', 'httpRequests': 0,
                              'verifiedAt': datetime.now(timezone.utc).isoformat(), 'rawManifestEntries': 4,
                              'rawHashChecks': 4, 'controlOnlyDatesChanged': True,
                              'notProofOf30DayRecoveryOrRepeatability': True,
                              'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/nyc-reliability-20261208.py --verify-only',
                              'exitCode': 0}
    REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps({'verification': report['verification'], 'rawRows': len(rows),
                      'existingReviewerCandidates': candidate_count, 'priorSnapshotSameDayRows': len(old_day),
                      'totalHttpRequests': report['requests'], 'cloudWrites': 0}, ensure_ascii=False))


def replay_private_single_day():
    """Replay already captured bytes through the new scanner, with no HTTP."""
    from copy import deepcopy
    from fixed_source_scan import scan_source
    target = PRIVATE / 'offline-replay.json'
    if target.exists():
        raise SystemExit('EXISTING_REPLAY_EVIDENCE_NOT_OVERWRITTEN')
    item = json.loads((PRIVATE / 'short-day-control/manifest.json').read_text())[0]
    raw = (PRIVATE / 'short-day-control' / item['rawFile']).read_bytes()
    assert digest(raw) == item['rawHash'] and item['status'] == 200
    source = deepcopy(registry_source(json.loads(REGISTRY.read_bytes())))
    source['configuration']['scanRecipe']['dateSliceDays'] = 1
    attempts = []
    for _ in range(2):
        calls, captures = [], []
        def read(url):
            assert url == item['url'], 'REPLAY_MUST_MATCH_THE_ACTUAL_CAPTURE_URL'
            calls.append(url)
            assert len(calls) == 1
            return {'status': item['status'], 'body': raw, 'observedAt': item['observedAt']}
        result = scan_source(source, region_key='US:NY:CITY:NEW_YORK_CITY', since=date(2026, 12, 3), through=date(2026, 12, 4),
                             read=read, capture=captures.append, mode='REVIEW', page_size=100, max_pages=1)
        assert result['outcome'] == 'COMPLETE' and result['recordCount'] == 7
        assert captures[0]['body'] == raw and captures[0]['rawHash'] == item['rawHash']
        attempts.append({'recordIds': result['recordIds'], 'scopeKey': result['scopeKey'],
                         'outcome': result['outcome'], 'recordCount': result['recordCount'],
                         'rawHash': captures[0]['rawHash'], 'sliceSince': captures[0]['sliceSince'],
                         'sliceThrough': captures[0]['sliceThrough']})
    assert attempts[0] == attempts[1]
    output = {'mode': 'PRIVATE_OFFLINE_REPLAY_ONLY', 'httpRequests': 0, 'cloudWrites': 0,
              'sourceVersion': 3, 'configurationPatchOnlyInMemory': {'dateSliceDays': 1},
              'sameActualCapturedURL': True, 'sameRowIdsAndRawHashAcrossOfflineReplays': True,
              'notLiveRepeatabilityProof': True, 'verifiedAt': datetime.now(timezone.utc).isoformat(),
              'attempts': attempts}
    with target.open('x') as handle:
        json.dump(output, handle, indent=2)
    target.chmod(0o600)
    print(json.dumps({key: value for key, value in output.items() if key != 'attempts'}))


if __name__ == '__main__':
    if sys.argv[1:] == ['--short-day-control']:
        remaining_single_day_control()
    elif sys.argv[1:] == ['--verify-only']:
        verify_evidence()
    elif sys.argv[1:] == ['--replay-only']:
        replay_private_single_day()
    elif not sys.argv[1:]:
        main()
    else:
        raise SystemExit('UNSUPPORTED_ARGUMENTS')
