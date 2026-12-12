"""Review a verified, private application packet against fixed public sources.

Austin reads exact original role columns. NYC and LA check all published sign
dates, including pending work. An address, building or parcel match alone
does not identify a tenant. No SQL, publication, customer outreach or AI.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import re
from urllib.parse import urlencode

from austin_primary_fields import parse_austin_primary_row, parse_austin_phone_row
from discovery_archive_packet import _hash, _json, _json_bytes, _instant
from discovery_archive_sql import PROJECT_REF, _validate_packet
from fixed_source_scan import registered_source
from run_discovery import PublicReadTransport

TX = 'TX-AUSTIN-PLAN-REVIEW'
LA = 'us-ca-los-angeles-submitted-building'
NY = 'us-ny-nyc-dob-now-job-application-filings'
NY_SIG = 'us-ny-nyc-sign-application-filings'
NY_BIS = 'us-ny-nyc-bis-job-application-filings'
LA_SIG = 'us-ca-los-angeles-submitted-signs'
# Pin reviewed query semantics to the dataset, never to an arbitrary URL.
SITES = {
    TX: ('https://data.austintexas.gov/resource/n8ck-xkda.json', 'DISCOVER'),
    LA_SIG: ('https://data.lacity.org/resource/gwh9-jnip.json', 'SIGN_EXCLUSION'),
    NY_SIG: ('https://data.cityofnewyork.us/resource/nyis-y4yr.json', 'SIGN_EXCLUSION'),
    NY_BIS: ('https://data.cityofnewyork.us/resource/ic3t-wcy2.json', 'SIGN_EXCLUSION'),
    NY: ('https://data.cityofnewyork.us/resource/w9ak-ipjd.json', 'DISCOVER'),
}
LA_KEYS = ('primary_address', 'apn', 'pin_nbr')
TX_KEYS = ('folderrsn', 'permit_number', 'propertyrsn', 'project_name', 'applied_date')
TX_FIELDS = TX_KEYS + ('location', 'owner_full_name', 'owner_organization_name',
                        'other_full_name', 'other_organization_name', 'web_link')
TX_EXPANDED = TX_FIELDS + ('applicant_full_name', 'applicant_organization_name', 'applicant_phone',
                           'owner_phone', 'other_phone', 'appraisal_id')
LIMIT = 1000


def require(condition, code):
    if not condition:
        raise ValueError('PERMIT_COHORT_' + code)


def resolve(registry, region_id, key):
    versions = [s for s in registry['sources'] if s['key'] == key]
    require(versions and all(type(s['version']) is int and s['version'] > 0 for s in versions), 'SOURCE')
    latest = max(s['version'] for s in versions)
    current = [s for s in versions if s['version'] == latest]
    require(len(current) == 1, 'AMBIGUOUS_SOURCE')
    s = current[0]
    endpoint, purpose = SITES[key]
    require(type(s['id']) is int and s['id'] > 0 and s['endpoint'] == endpoint and s['permission'] == 'PUBLIC_READ'
            and s['status'] in ('VERIFIED', 'ACTIVE') and isinstance(s.get('permissionUrl'),str)
            and s['permissionUrl'].startswith('https://')
            and any(r['regionId'] == region_id and r['sourceId'] == s['id']
                    and r['purpose'] == purpose for r in registry['routes']), 'ROUTE_OR_PERMISSION')
    return s


def _criteria(rows, field, pattern):
    values = [row.get(field) for row in rows]
    require(all(isinstance(v, str) and v.strip() and re.fullmatch(pattern, v) for v in values), 'UNBOUND_CRITERION')
    return '(' + ','.join("'" + v + "'" for v in sorted(set(values))) + ')'


def checks_for(source_key, rows, *, legacy=False):
    require(1 <= len(rows) <= 50, 'BATCH_LIMIT')
    if source_key == TX:
        ids = _criteria(rows, 'folderrsn', r'[0-9]{1,20}')
        return [(TX, (), ','.join(TX_FIELDS if legacy else TX_EXPANDED), 'folderrsn in ' + ids)]
    if source_key == LA:
        conditions = [key + ' in ' + _criteria(rows, key, r'[a-zA-Z0-9 .#/*-]{1,120}') for key in LA_KEYS]
        return [(LA_SIG, LA_KEYS, 'max(refresh_time) as last_refresh',
                 "permit_type = 'Sign' AND (" + ' OR '.join(conditions) + ')')]
    require(source_key == NY, 'UNSUPPORTED_SOURCE')
    bins = _criteria(rows, 'bin', r'[0-9]{7}')
    return [(NY_SIG, ('bin__',), 'max(dobrundate) as last_refresh', 'bin__ in ' + bins),
            (NY_BIS, ('bin__',), 'max(dobrundate) as last_refresh',
             'bin__ in ' + bins + " AND (job_type='SG' OR upper(other_description) like '%SIGN%' OR upper(job_description) like '%SIGN%')"),
            (NY, ('bin',), 'max(filing_date) as latest_filing', 'bin in ' + bins + " AND sign='YES'")]


def parse_original(application, rows, *, legacy=False):
    matches = [(i, r) for i, r in enumerate(rows) if r.get('folderrsn') == application['folderrsn']]
    require(len(matches) == 1, 'ORIGINAL_CARDINALITY')
    index, record = matches[0]
    require(all(isinstance(application.get(k), str) and application[k].strip()
                and application[k] == record.get(k) for k in TX_KEYS if k != 'propertyrsn'), 'ORIGINAL_BINDING')
    if 'propertyrsn' in application:
        require(isinstance(application['propertyrsn'], str) and application['propertyrsn'].strip()
                and application['propertyrsn'] == record.get('propertyrsn'), 'ORIGINAL_BINDING')
    else:
        # Older unprojected parents expose the original point instead of a property id.
        point = application.get('location')
        xy = point.get('coordinates') if isinstance(point, dict) else None
        require(isinstance(xy, list) and len(xy) == 2 and point.get('type') == 'Point'
                and all(type(v) in (float, int) for v in xy) and -99 < xy[0] < -97 and 29 < xy[1] < 31
                and point == record.get('location'), 'ORIGINAL_BINDING')
    parsed = parse_austin_primary_row(record) if legacy else parse_austin_phone_row(record)
    return {**parsed, 'rowSelector': f'$[{index}]', 'buyerAuthority': 'UNKNOWN',
            'siteStatus': 'SITE_NOT_PROVEN', 'supplierSelection': 'UNKNOWN'}


def _match(row, group, keys):
    if keys == LA_KEYS:
        return any(row[k] == group.get(k) for k in keys)
    return row['bin'] == group.get(keys[0])


def review(registry, region_id, source_key, rows, transport, *, legacy=False):
    checks = [(resolve(registry, region_id, key), keys, select, where)
              for key, keys, select, where in checks_for(source_key, rows, legacy=legacy)]
    transport.prepare(checks[0][0]['endpoint'])
    groups, evidence = [], []
    for s, keys, select, where in checks:
        if keys:
            select = ','.join(keys) + ',count(*) as records,' + select
        params = {'$select': select, '$where': where, '$limit': LIMIT if keys else len(rows)+1}
        if keys:
            params['$group'] = ','.join(keys)
        url = s['endpoint'] + '?' + urlencode(params)
        require(len(url) < 7500, 'REQUEST_LENGTH')
        response = transport.read(url)
        meta = dict(url=url, sourceId=s['id'], sourceKey=s['key'], sourceVersion=s['version'],
                    permissionUrl=s['permissionUrl'], permission=s['permission'], kind='SIGN_SCOPE' if keys else 'ORIGINAL_FIELDS')
        transport.capture({**response, **meta})
        require(response['status'] == 200 and len(response['body']) <= 8_000_000, 'HTTP_OR_SIZE')
        _instant(response['observedAt'])
        data = _json(response['body'])
        require(isinstance(data, list) and len(data) < params['$limit'] and all(isinstance(g, dict) for g in data),
                'INCOMPLETE_OR_INVALID')
        digest = _hash(response['body'])
        require(transport.manifest[-1]['rawHash'] == digest, 'CAPTURE_HASH')
        evidence.append({**meta, 'rawHash': digest, 'observedAt': response['observedAt']})
        if not keys:
            require(len(data) == len(rows) and len({r['folderrsn'] for r in rows}) == len(rows), 'ORIGINAL_CARDINALITY')
            items = [parse_original(row, data, legacy=legacy) for row in rows]
            break
        seen = set()
        for index, group in enumerate(data):
            identity = tuple(group.get(k) for k in keys)
            require(all(v is None or isinstance(v, str) for v in identity) and identity not in seen
                    and any(_match(r, group, keys) for r in rows), 'UNBOUND_GROUP')
            require(re.fullmatch(r'[1-9][0-9]{0,9}', str(group.get('records'))), 'INVALID_COUNT')
            seen.add(identity)
            groups.append((s['id'], keys, index, group))
    else:
        items = []
        for row in rows:
            matches = [{'sourceId': sid, 'rowSelector': f'$[{i}]', 'rows': int(g['records'])}
                       for sid, keys, i, g in groups if _match(row, g, keys)]
            flag = source_key == NY and row.get('sign') == 'YES'
            incomplete = (not re.fullmatch(r'[0-9]{10}', row['apn']) if source_key == LA
                          else row.get('sign') not in ('YES','NO'))
            items.append({'recordId': row['permit_nbr' if source_key == LA else 'job_filing_number'],
                          'matches': matches, 'scopeRows': sum(m['rows'] for m in matches),
                          'assessment': 'SAME_JOB_SIGN_FLAG' if flag else
                                        'AMBIGUOUS' if matches else 'INCOMPLETE_IDENTIFIERS' if incomplete
                                        else 'NO_MATCH_IN_PUBLISHED_SCOPE',
                          'sameStoreConfirmed': False, 'supplierSelection': 'UNKNOWN', 'exclude': False})
    return {'items': items, 'evidence': evidence, 'jurisdictionComplete': False, 'sourceExhausted': False,
            'scope': 'ORIGINAL_FIELDS_ONLY' if source_key == TX else 'ALL_PUBLISHED_DATES_IN_SAVED_DATASETS',
            'countsAreDistinctApplications': False, 'contactPublication': False, 'archiveCommitted': False}


def include_archive(rows, source, region, archive_bytes, archive_hash):
    require(source['key'] == TX and _hash(archive_bytes) == archive_hash, 'ARCHIVE_SOURCE_OR_HASH')
    scopes = [s for s in _json(archive_bytes)['rows'][0]['scopes'] if s['source']['id'] == source['id']]
    require(len(scopes) == 1, 'ARCHIVE_CARDINALITY')
    scope = scopes[0]
    require(scope['projectRef'] == PROJECT_REF and all(scope['source'][k] == source[k] for k in ('key','version'))
            and all(scope['region'][k] == region[k] for k in ('id','key')), 'ARCHIVE_SCOPE')
    by_id = {r['folderrsn']: r for r in rows}
    require(len(by_id) == len(rows), 'DUPLICATE_APPLICATION')
    for lead in scope['existingLeads']:
        payload = lead['rawPayload']
        legacy = payload['format'] == 'http-response-bytes-base64-v1'
        require(lead['sourceKey'] == TX and (legacy or payload['format'] == 'HTTP_RESPONSE_BODY_BASE64_V1'),
                'ARCHIVE_PARENT')
        raw = base64.b64decode(payload['body'], validate=True)
        require(_hash(raw) == lead['rawHash'] and 0 < len(raw) <= 8000000, 'ARCHIVE_RAW_HASH')
        if legacy:
            require(len(raw) == payload.get('byte_count'), 'ARCHIVE_RAW_LENGTH')
        data = _json(raw)
        require(isinstance(data, list) and all(isinstance(r, dict) for r in data), 'ARCHIVE_DATA')
        matches = [r for r in data if r.get('folderrsn') == lead['sourceRecordId']]
        require(len(matches) == 1 and matches[0]['applied_date'][:10] == lead['appliedOn'], 'ARCHIVE_RECORD')
        row = matches[0]
        if not legacy:
            require(payload.get('sourceRecordId') == lead['sourceRecordId'] and payload.get('httpStatus') == 200
                    and payload.get('method') == 'GET' and payload.get('rawHash') == lead['rawHash']
                    and payload.get('row') == row and payload.get('rowCanonicalHash') == _hash(_json_bytes(row))
                    and payload.get('rowSelector') == f'$[{data.index(row)}]', 'ARCHIVE_SELECTOR')
        old = by_id.get(row['folderrsn'])
        require(not old or (all(old[k] == row[k] for k in TX_KEYS if k != 'propertyrsn')
                and all(old[k] == row[k] for k in ('propertyrsn', 'location') if k in old and k in row)), 'ARCHIVE_CONFLICT')
        by_id[row['folderrsn']] = {**(old or {}), **row}
    return list(by_id.values())


def run(registry, packet_bytes, expected_hash, directory, *, archive_bytes=None, archive_hash=None):
    require(registry['projectRef'] == PROJECT_REF and _hash(packet_bytes) == expected_hash, 'PROJECT_OR_HASH')
    packet = _json(packet_bytes)
    bound = _validate_packet(packet, max_pages=60)
    region, source = packet['region'], packet['source']
    current = registered_source(registry, region_key=region['key'], source_key=source['key'])
    require(current == source and region in registry['regions'], 'STALE_PACKET')
    rows = [entry[0]['rawPayload'] for entry in bound.values()]
    if archive_bytes is not None or archive_hash is not None:
        require(archive_bytes is not None and archive_hash, 'ARCHIVE_HASH_REQUIRED')
        rows = include_archive(rows,source,region,archive_bytes,archive_hash)
    transport = PublicReadTransport(directory, request_limit=4)
    result = review(registry, region['id'], source['key'], rows, transport)
    result.update(parentPacketHash=expected_hash, sourceId=source['id'], regionId=region['id'],
                  requests=transport.requests, sourceKey=source['key'], sourceVersion=source['version'])
    if archive_hash:
        result['parentArchiveHash'] = archive_hash
    with os.fdopen(os.open(directory/'result.private.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
        f.write(_json_bytes(result))
    return {'outcome': 'REVIEW_ONLY', 'sourceId': source['id'], 'records': len(rows), 'requests': transport.requests,
            'subjects': sum(len(i.get('subjects', [])) for i in result['items']),
            'phones': sum(len(i.get('contacts', [])) for i in result['items']),
            'scopeHits': sum(bool(i.get('scopeRows')) for i in result['items']), 'writesToDatabase': 0}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', type=Path, required=True)
    parser.add_argument('--packet', type=Path, required=True)
    parser.add_argument('--packet-hash', required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--archive', type=Path)
    parser.add_argument('--archive-hash')
    args = parser.parse_args()
    try:
        registry = _json(args.registry.read_bytes())
        if 'rows' in registry:
            registry = registry['rows'][0]['registry']
        result = run(registry, args.packet.read_bytes(), args.packet_hash, args.output,
                     archive_bytes=args.archive.read_bytes() if args.archive else None, archive_hash=args.archive_hash)
    except (ValueError, OSError, KeyError, TypeError) as error:
        rule = str(error) if re.fullmatch(r'PERMIT_COHORT_[A-Z_]+', str(error)) else type(error).__name__
        print(json.dumps({'outcome': 'STOPPED', 'reason': rule}))
        raise SystemExit(2)
    print(json.dumps(result))
