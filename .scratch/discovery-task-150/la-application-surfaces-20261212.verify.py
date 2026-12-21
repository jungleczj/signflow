"""Replay only. LA official catalog metadata and counts; no personal rows."""
import hashlib
import json
from datetime import datetime, timedelta
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'private/discovery-contact-review-20261205'
PRIVATE = BASE / 'la-application-surfaces-20261212'
RUN = BASE / 'incremental-refresh-20261212'


def pinned(path, digest):
    assert not path.is_symlink() and path.is_file() and path.stat().st_mode & 0o777 == 0o600
    value = path.read_bytes()
    assert hashlib.sha256(value).hexdigest() == digest
    return value


def captured(folder, entry):
    digest = entry['rawHash'].removeprefix('sha256:')
    assert re.fullmatch('[a-f0-9]{64}', digest) and entry['rawFile'] == digest + '.response'
    raw = pinned(folder / entry['rawFile'], digest)
    assert len(raw) == entry['bytes'] and entry['status'] == 200
    return raw


prior = BASE / 'la-location-20261212'
robots = json.loads(pinned(prior / 'manifest.json', 'f03eaab9e09969ee4a74b253704bb3c2db62eab001b58699aeb9f49ad568056a'))[0]
assert robots['url'] == 'https://data.lacity.org/robots.txt'
policy = RobotFileParser()
policy.parse(captured(prior, robots).decode().splitlines())
first = datetime.fromisoformat(robots['observedAt'])
stamps = []


def captures(folder, digest, path, count):
    assert not folder.is_symlink() and folder.stat().st_mode & 0o777 == 0o700
    entries = json.loads(pinned(folder / 'manifest.json', digest))
    assert len(entries) == count
    for entry in entries:
        stamp = datetime.fromisoformat(entry['observedAt'])
        assert stamp.utcoffset() == timedelta(0) and timedelta(0) < stamp-first < timedelta(hours=24)
        assert entry['robotsHash'] == robots['rawHash']
        assert policy.can_fetch('SignFlow-public-source-review', entry['url'])
        url = urlsplit(entry['url'])
        assert url.scheme == 'https' and url.netloc == 'data.lacity.org' and url.path == path
        stamps.append({'utc': entry['observedAt'], 'hash': entry['rawHash'], 'http': entry['status']})
        yield parse_qs(url.query), json.loads(captured(folder, entry))


catalog = {}
queries = {}
for params, body in captures(PRIVATE, '0ab715aab869c18683d138a045cc9be72a0fd4e1039681dc40d918a60da815d4',
                             '/api/catalog/v1', 3):
    assert params['domains'] == ['data.lacity.org'] and params['only'] == ['datasets']
    assert body['resultSetSize'] == len(body['results'])
    queries[params['q'][0]] = len(body['results'])
    for item in body['results']:
        r = item['resource']
        assert r['provenance'] == 'official'
        catalog[r['id']] = r
assert queries == {'building permits': 25, 'LADBS': 8, 'building safety contractor': 1}
assert len(catalog) == 30
assert [key for key, r in catalog.items() if 'applicant_first_name' in r['columns_field_name']] == ['3f9m-afei']
cofo = catalog['3f9m-afei']
assert cofo['attribution'] == 'LADBS'
fields = set(cofo['columns_field_name'])
assert len(fields) == 66
assert not any(re.search('phone|e_?mail|fax|url|attachment|document', field) for field in fields)
assert {'pcis_permit', 'applicant_first_name', 'applicant_last_name', 'applicant_business_name',
        'contractors_business_name', 'cofo_issue_date', 'unit_range_start', 'unit_range_end'} <= fields
description = dict(zip(cofo['columns_field_name'], cofo['columns_description']))
assert 'this same number becomes the Permit Number' in description['pcis_permit']
packet = json.loads(pinned(RUN / 'runs/332-packet.private.json',
                           '3b84a0601d28bf09b2a5b2b7fd6b1d9e2bb3eebc30021268aa6a0aab725ff216'))
ids = sorted({item['recordId'] for item in packet['candidates']})
assert len(ids) == 17 and all(re.fullmatch(r'\d{5}-\d{5}-\d{5}', key) for key in ids)
where = ["cofo_issue_date >= '2026-09-12T00:00:00' AND cofo_issue_date < '2026-12-13T00:00:00'"
         " AND pcis_permit like '_____-_____-_____'",
         'pcis_permit in (' + ','.join("'" + k + "'" for k in ids) + ')']
counts = []
for params, body in captures(PRIVATE / 'cofo-aggregate',
                             'c50557538864ee30d956050fb9ff02a84b0b11347a5b818ab1e267c9bd87128b',
                             '/resource/3f9m-afei.json', 2):
    assert params == {'$select': ['count(*) as records'], '$where': [where[len(counts)]]}
    assert len(body) == 1 and list(body[0]) == ['records'] and body[0]['records'].isdigit()
    counts.append(int(body[0]['records']))
assert counts == [2262, 0]
for denied in ['directory-home', 'directory-records']:
    marker = json.loads((RUN / denied / 'request-1.json').read_bytes())
    assert marker['kind'] == 'ROBOTS' and marker['status'] == 403
print(json.dumps({'scope': 'LA_PUBLIC_CATALOG_AND_AGGREGATES', 'catalogQueries': queries, 'datasets': len(catalog),
                  'datasetId': cofo['id'], 'columns': len(fields), 'metadataDataUpdatedAt': cofo['data_updated_at'],
                  'matchingPermitFormatCountSep12Dec13Exclusive': counts[0], 'targets': len(ids),
                  'matchingCertificateRowsAllDates': counts[1], 'contactDetailRowsRequested': 0,
                  'surfaceStatus': 'DETAIL_CONTACTS_ATTACHMENTS_NOT_RUN', 'status': 'CANDIDATE_ONLY',
                  'priorPortalRobots403Retried': False, 'sourceReceipts': stamps,
                  'replayRequests': 0, 'databaseWrites': 0}, indent=2))
