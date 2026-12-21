"""Bounded official exact-record read; private values only, no DB writes."""
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
import json
import os
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_source_rows import parse_source_row, IDENTIFIERS
from run_discovery import PublicReadTransport

BASE = ROOT / 'private/discovery-contact-review-20261205/task150-primary-source-backfill-20261209'
PREFIX = ROOT / '.scratch/discovery-task-150/primary-source-backfill-20261209'
MAPPING = ROOT / '.scratch/discovery-task-150/primary-source-fields-20261209.json'
ALIASES = {'STREET': 'ST', 'BOULEVARD': 'BLVD', 'AVENUE': 'AVE', 'DRIVE': 'DR', 'ROAD': 'RD',
           'NORTH': 'N', 'SOUTH': 'S', 'EAST': 'E', 'WEST': 'W'}


def normalized(value):
    return ' '.join(ALIASES.get(word, word) for word in re.sub(r'[^A-Z0-9 -]', ' ', str(value or '').upper()).split())


def source_address(key, row):
    if key == 'us-ny-nyc-dob-now-job-application-filings':
        return str(row.get('house_no') or '') + ' ' + str(row.get('street_name') or '')
    if key == 'us-il-chicago-issued-permits':
        return ' '.join(str(row.get(field) or '') for field in ('street_number', 'street_direction', 'street_name'))
    return row.get('originaladdress1')


def write_private(path, value):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)
        handle.write('\n')


def run_group(label, mapping, targets):
    key = mapping['key']; endpoint = mapping['endpoint']; identity = mapping['recordIdField']
    assert key in IDENTIFIERS and identity == IDENTIFIERS[key]
    assert 1 <= len(targets) <= 20 and all(target['sourceEndpoint'] == endpoint for target in targets)
    assert all(target['permission'] in ('PUBLIC_READ', 'APPROVED') and target['permissionUrl'].startswith('https://') for target in targets)
    identifiers = sorted({str(target['recordId']) for target in targets})
    assert len(identifiers) == len(targets)
    assert all(re.fullmatch(r'[A-Za-z0-9_-]{1,64}', value) for value in identifiers)
    selected = [identity] + mapping['siteFields'] + mapping['unitFields'] + mapping['prioritizedFields']
    if label == 'SEATTLE': selected.append('link')
    selected = list(dict.fromkeys(selected))
    where = identity + ' in (' + ','.join("'" + value + "'" for value in identifiers) + ')'
    url = endpoint + '?' + urlencode({'$select': ','.join(selected), '$where': where,
                                      '$order': identity + ' ASC', '$limit': 20})
    transport = PublicReadTransport(BASE / label.lower(), request_limit=2)
    output = {'sourceKey': key, 'targetCount': len(targets), 'sourceVersion': targets[0]['sourceVersion'],
              'queryPurpose': 'EXACT_ARCHIVED_RECORD_PRIMARY_FIELDS', 'dateFilter': None,
              'selectedFields': selected, 'rows': [], 'attempts': [], 'retries': 0, 'cloudWrites': 0}
    try:
        transport.prepare(endpoint)
        response = transport.read(url)
        transport.capture({**response, 'url': url, 'kind': 'EXACT_ARCHIVED_RECORD_PRIMARY_FIELDS',
                           'sourceKey': key, 'sourceVersion': targets[0]['sourceVersion']})
        output.update(httpStatus=response['status'], observedAt=response['observedAt'],
                      rawHash='sha256:' + sha256(response['body']).hexdigest())
        if response['status'] != 200:
            raise ValueError('SOURCE_HTTP_' + str(response['status']))
        rows = json.loads(response['body'])
        if not isinstance(rows, list) or len(rows) > 20 or any(not isinstance(row, dict) for row in rows):
            raise ValueError('SOURCE_RESPONSE_SCHEMA')
        by_id = {}
        for row in rows:
            record_id = str(row.get(identity) or '')
            if record_id not in identifiers or record_id in by_id:
                raise ValueError('SOURCE_RECORD_ID_SCOPE_OR_DUPLICATE')
            by_id[record_id] = row
        output['rows'] = rows
        for target in targets:
            row = by_id.get(str(target['recordId']))
            item = {'leadId': target['leadId'], 'recordDbId': target['recordDbId'],
                    'recordId': target['recordId'], 'archivedRawHash': target['sourceRawHash'],
                    'archivedAddress': target['address'], 'archivedUnit': target['unit'],
                    'permission': target['permission'], 'permissionUrl': target['permissionUrl'],
                    'sourceUrl': url, 'observedAt': response['observedAt'], 'rawHash': output['rawHash']}
            if row is None:
                item.update(outcome='SOURCE_RECORD_NOT_RETURNED', contactState='NOT_RUN', subjects=[])
            else:
                item['sourceAddress'] = source_address(key, row)
                item['addressMatchesArchivedRecord'] = normalized(target['address']) == normalized(item['sourceAddress'])
                if not item['addressMatchesArchivedRecord']:
                    item.update(outcome='SOURCE_SITE_RELATION_NEEDS_REVIEW', contactState='NOT_RUN', subjects=[])
                elif target['unit']:
                    # These archived targets currently have no unit. Refuse to
                    # silently treat a future explicit target suite as building scope.
                    item.update(outcome='SOURCE_UNIT_RELATION_NEEDS_REVIEW', contactState='NOT_RUN', subjects=[])
                else:
                    item.update(parse_source_row(key, row), outcome='PRIMARY_FIELDS_READ',
                                unitRelation='EXACT_ORIGINAL_RECORD_TARGET_UNIT_NOT_PROVIDED',
                                exactRowIndex=rows.index(row))
            output['attempts'].append(item)
        output['outcome'] = 'READ_COMPLETE'
    except Exception as error:
        output['outcome'] = 'STOPPED'
        output['reason'] = str(error) if isinstance(error, ValueError) else type(error).__name__
        output['failureObservedAt'] = datetime.now(timezone.utc).isoformat()
        output['failedPhase'] = 'ROBOTS' if transport.robots is None else 'EXACT_RECORD_FIELDS'
        output['httpResponseReceivedForFailure'] = isinstance(error, ValueError)
        output['attempts'] = [{'leadId': target['leadId'], 'recordId': target['recordId'],
                               'outcome': 'UNAVAILABLE', 'contactState': 'NOT_RUN', 'subjectState': 'NOT_RUN',
                               'subjects': []} for target in targets]
    finally:
        output['requests'] = transport.requests
        output['manifest'] = str((transport.directory / 'manifest.json').relative_to(ROOT))
        output['manifestAvailable'] = (transport.directory / 'manifest.json').exists()
        output['httpResponsesReceived'] = len(transport.manifest)
        write_private(transport.directory / 'parsed-primary-fields.private.json', output)
    return output


def main():
    if Path(str(PREFIX) + '.json').exists():
        raise SystemExit('EXISTING_RESULT_NOT_OVERWRITTEN')
    target_file = BASE / 'targets.private.json'; target_raw = target_file.read_bytes()
    targets = json.loads(target_raw)['rows'][0]['targets']
    mappings = json.loads(MAPPING.read_text())['sources']
    assert len(targets) == 6 and {target['sourceKey'] for target in targets} == {mappings[label]['key'] for label in ('NYC', 'SEATTLE', 'CHICAGO')}
    results = []
    # Distinct origins; sequential here so each denial/failure is preserved and
    # no request on that origin can be repeated accidentally.
    for label in ('NYC', 'SEATTLE', 'CHICAGO'):
        group = [target for target in targets if target['sourceKey'] == mappings[label]['key']]
        result = run_group(label, mappings[label], group)
        results.append(result)
        print(json.dumps({'sourceKey': result['sourceKey'], 'targetCount': result['targetCount'],
                          'outcome': result['outcome'], 'reason': result.get('reason'),
                          'httpStatus': result.get('httpStatus'), 'requests': result['requests'],
                          'subjects': sum(len(row['subjects']) for row in result['attempts']),
                          'hasAnyDirectChannel': any(subject.get('phone') or subject.get('email') for row in result['attempts'] for subject in row['subjects'])}), flush=True)
    write_private(BASE / 'all-sources-primary-fields.private.json', {'targetInputHash': 'sha256:' + sha256(target_raw).hexdigest(),
                   'observedAt': datetime.now(timezone.utc).isoformat(), 'sources': results, 'cloudWrites': 0})
    subjects = [subject for result in results for row in result['attempts'] for subject in row['subjects']]
    report = {'status': 'IN_REVIEW', 'queryPurpose': 'EXACT_ARCHIVED_RECORD_PRIMARY_FIELDS',
              'observedAt': datetime.now(timezone.utc).isoformat(), 'targetCount': len(targets),
              'requests': sum(result['requests'] for result in results), 'requestBudget': 6, 'retries': 0,
              'httpResponsesReceived': sum(result['httpResponsesReceived'] for result in results),
              'dateFilter': None, 'rawValuesPrivateOnly': True, 'cloudWrites': 0,
              'subjectsExtracted': len(subjects), 'subjectsWithName': sum(bool(s['name']) for s in subjects),
              'subjectsWithBusinessName': sum(bool(s['businessName']) for s in subjects),
              'subjectsWithPhone': sum(bool(s['phone']) for s in subjects),
              'subjectsWithEmail': sum(bool(s['email']) for s in subjects),
              'sourceRoleCounts': dict(Counter(s['role'] for s in subjects)),
              'sourceSummaries': [{'sourceKey': result['sourceKey'], 'targets': result['targetCount'],
                  'outcome': result['outcome'], 'reason': result.get('reason'), 'httpStatus': result.get('httpStatus'),
                  'requests': result['requests'], 'subjectsExtracted': sum(len(row['subjects']) for row in result['attempts']),
                  'targetOutcomes': dict(Counter(row['outcome'] for row in result['attempts'])),
                  'manifest': result['manifest']} for result in results],
              'archiveWritten': False, 'confidenceCalculated': False,
              'detailsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
              'privateResult': str((BASE / 'all-sources-primary-fields.private.json').relative_to(ROOT))}
    Path(str(PREFIX) + '.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({key: report[key] for key in ('targetCount', 'requests', 'subjectsExtracted', 'subjectsWithName',
                                                  'subjectsWithBusinessName', 'subjectsWithPhone', 'subjectsWithEmail',
                                                  'sourceRoleCounts', 'archiveWritten', 'cloudWrites')}), flush=True)


if __name__ == '__main__':
    main()
