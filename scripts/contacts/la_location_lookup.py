"""LA 332 permit replay and bounded 328 location research. Private evidence only.

The caller pins reviewed input, replay manifest and any previous result.
A business registration is never a new-tenant, person or phone assertion.
No DB, contact discovery fallback, publication, AI or watermark advancement.
"""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
import os
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.robotparser import RobotFileParser

from discovery_archive_packet import _hash, _instant, _json, _json_bytes, _private_file, build_packet
from los_angeles_business_registry import review_registry_candidates
from los_angeles_storefront import permit_address
from primary_source_rows import LA, parse_source_row
from run_discovery import PublicReadTransport

REGION = 'US:CA:CITY:LOS_ANGELES'
ENDPOINT = 'https://data.lacity.org/resource/6rrh-rzua.json'
META = 'https://data.lacity.org/api/views/6rrh-rzua.json'
SOURCE_KEY = 'contact:la-business-registration'
VERSION = 'la-332-328-location-review-v1'
FIELDS = ('location_account', 'business_name', 'dba_name', 'street_address', 'city', 'zip_code',
          'naics', 'primary_naics_description', 'location_start_date', 'location_end_date')


def check(condition, code):
    if not condition:
        raise ValueError('LA_' + code)


def validate_sources(registry, packet):
    for key, expected in ((LA, (332, 2)), (SOURCE_KEY, (328, 1))):
        sources = [s for s in registry['sources'] if s['key'] == key]
        check(sources, 'SOURCE_MISSING')
        latest = [s for s in sources if s['version'] == max(x['version'] for x in sources)]
        check(len(latest) == 1, 'SOURCE_AMBIGUOUS')
        source = latest[0]
        check((source['id'], source['version']) == expected and source['status'] in ('VERIFIED', 'ACTIVE')
              and source['permission'] == 'PUBLIC_READ' and source['sampleReadable'] is True, 'SOURCE_REVIEW')
        if key == LA:
            check(source == packet['source'] and packet['region']['key'] == REGION
                  and packet['scan']['allPagesComplete'] is True, 'SOURCE_PACKET')
        else:
            check(source['endpoint'] == ENDPOINT and source['kind'] == 'IDENTITY'
                  and source['channelKey'] == 'BUSINESS_REGISTRY'
                  and source['configuration']['declaredLicense'] == 'CC0_10'
                  and source['permissionUrl'] == 'https://data.lacity.org/d/6rrh-rzua'
                  and any(r['regionId'] == packet['region']['id'] and r['sourceId'] == 328
                          and r['purpose'] == 'IDENTITY' for r in registry['routes']), 'SOURCE_ROUTE')


def pinned(path, digest):
    raw = _private_file(path.parent, path.name).read_bytes()
    check(_hash(raw) == digest, 'PIN_MISMATCH')
    return _json(raw)


def targets(root, packet_hash, registry_hash):
    """Regenerate every application from original bytes, not a previous address list."""
    packet = pinned(root / 'runs/332-packet.private.json', packet_hash)
    registry = pinned(root / 'registry-post-site.private.json', registry_hash)['rows'][0]['registry']
    validate_sources(registry, packet)
    saved = _json((root / 'registry.private.json').read_bytes())['rows'][0]['registry']
    dirs = list((root / 'runs/332-raw').iterdir())
    check(len(dirs) == 1 and not dirs[0].is_symlink(), 'CAPTURE_SCOPE')
    inp = packet['input']
    rebuilt = build_packet(saved, capture_directory=dirs[0], region_key=REGION, source_key=LA,
                           source_id=332, source_version=2, manifest_hash=inp['manifestHash'],
                           since=date.fromisoformat(inp['since']), through=date.fromisoformat(inp['throughExclusive']),
                           mode='REVIEW')
    check(_json_bytes(rebuilt) == _json_bytes(packet), 'PERMIT_REPLAY')
    records = {r['recordId']: r for r in packet['records']}
    result = []
    for c in packet['candidates']:
        record = records[c['recordId']]
        row = record['rawPayload']
        primary = parse_source_row(LA, row)
        check(primary['contactState'] == 'NO_CONTACT_FIELDS' and not primary['subjects']
              and c['address'] == row['primary_address'] and primary['recordId'] == c['recordId'],
              'PRIMARY_REVIEW')
        unit = permit_address(c['address'])['unit']
        check(not c['unit'] or not unit or c['unit'] == unit, 'UNIT_CONFLICT')
        hint = bool(re.search(r'[\w.+-]+@[\w.-]+\.\w{2,}|(?<!\d)\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?!\d)',
                              row.get('work_desc') or ''))
        result.append({'recordId': c['recordId'], 'primaryHash': record['rowCanonicalHash'],
                       'primary': primary, 'descriptionNeedsReview': hint, 'provenance': c['provenance'],
                       'address': c['address'], 'unit': c['unit'] or unit, 'postalCode': row.get('zip_code'),
                       'city': packet['region']['name'], 'stateCode': packet['region']['stateCode'],
                       'appliedOn': c['appliedOn'], 'industryLabel': c['facts']['industryLabel']})
    return result


def scope(target):
    house = re.match(r'^\s*(\d{1,7})\s+', target['address'])
    zipcode = re.fullmatch(r'(\d{5})(?:-\d{4})?', target.get('postalCode') or '')
    check(house and zipcode, 'LOCATION_UNRESOLVED')
    return "(street_address like '%" + str(int(house[1])) + " %' AND starts_with(zip_code,'" + zipcode[1] + "'))"


def lookup(items, read, *, prior=None, size=1000, max_pages=6):
    """Refresh changed house/ZIP scopes only while metadata and license stay unchanged."""
    scopes = sorted({scope(t) for t in items})
    check(0 < len(scopes) <= 25 and 0 < size <= 1000 and 0 < max_pages <= 6, 'SCOPE_LIMIT')
    raw, meta_ref = read('SOURCE_METADATA', META)
    meta = _json(raw)
    fields = {c['fieldName'] for c in meta['columns']}
    check(meta['id'] == '6rrh-rzua' and meta.get('licenseId') == 'CC0_10'
          and type(meta.get('rowsUpdatedAt')) is int and meta['rowsUpdatedAt'] > 0
          and set(FIELDS) <= fields, 'METADATA_REVIEW')
    stamp = {'version': VERSION, 'sourceId': 328, 'sourceVersion': 1, 'endpoint': ENDPOINT,
             'license': meta['licenseId'], 'rowsUpdatedAt': meta['rowsUpdatedAt'],
             'fieldsHash': _hash(_json_bytes(sorted(fields)))}
    previous = {}
    if prior and prior.get('stamp') == stamp and prior.get('complete') is True:
        previous = {key: value for key, value in prior['cache'].items() if key in scopes}
    delta = [s for s in scopes if s not in previous]
    pages, rows, refs = [], [], {}
    if delta:
        cursor = ''
        for page in range(max_pages):
            where = ' OR '.join(delta)
            if cursor:
                where = '(' + where + ") AND location_account > '" + cursor + "'"
            query = urlencode({'$select': ','.join(FIELDS), '$where': where,
                               '$order': 'location_account asc', '$limit': size})
            raw, ref = read('REGISTRY_COMMERCIAL_ADDRESS_BATCH', ENDPOINT + '?' + query)
            batch = _json(raw)
            check(isinstance(batch, list) and len(batch) <= size, 'PAGE_INVALID')
            pages.append(dict(ref, rowCount=len(batch)))
            for i, row in enumerate(batch):
                check(isinstance(row, dict) and set(row) <= set(FIELDS), 'FIELDS_CHANGED')
                aid = row.get('location_account', '')
                check(re.fullmatch(r'[A-Za-z0-9_-]{1,64}', aid) and aid > cursor, 'CURSOR_INVALID')
                cursor = aid
                refs[aid] = dict(ref, jsonArrayIndex=i)
                rows.append(row)
            if len(batch) < size:
                break
        else:
            raise ValueError('LA_PAGE_LIMIT')
    cache = dict(previous)
    for key in delta:
        # Cache only the house/ZIP cohort for the next run. Recheck streets,
        # suite, industry, dates and any new permit against the changed target.
        house, zipcode = re.findall(r'\d+', key)
        selected = [r for r in rows if house + ' ' in (r.get('street_address') or '')
                    and (r.get('zip_code') or '').startswith(zipcode)]
        cache[key] = {'pages': pages, 'rows': selected,
                      'refs': {r['location_account']: refs[r['location_account']] for r in selected}}
    attempts = []
    for item in items:
        group = cache[scope(item)]
        result = review_registry_candidates(item, group['rows'], _instant(meta_ref['observedAt']).date())
        for candidate in result['candidates'] + result['rejectedCandidates']:
            candidate['sourceEvidence'] = group['refs'][candidate['sourceRecordId']]
        attempts.append({'target': item, 'reused': scope(item) in previous, **result})
    return {'complete': True, 'stamp': stamp, 'metadata': meta_ref, 'cache': cache, 'attempts': attempts,
            'registryContactColumns': sorted(k for k in fields if re.search('phone|email', k, re.I)),
            'newPageRows': [p['rowCount'] for p in pages], 'reusedScopes': len(previous),
            'requestedScopes': len(delta), 'currentTenant': 'UNKNOWN', 'cloudWrites': 0,
            'publication': False, 'aiFallbackAllowed': False, 'primarySurfacesComplete': False}


def summary(result):
    attempts = result['attempts']
    candidates = [c for a in attempts for c in a['candidates']]
    return {'scope': 'REGISTERED_LA_LOCATION_CANDIDATES_ONLY', 'targets': len(attempts),
            'explicitUnits': sum(bool(a['target']['unit']) for a in attempts),
            'descriptionReviewFlags': sum(bool(a['target'].get('descriptionNeedsReview')) for a in attempts),
            'outcomes': dict(Counter(a['outcome'] for a in attempts)),
            'candidateRows': len(candidates), 'uniqueAccounts': len({c['sourceRecordId'] for c in candidates}),
            'exactLocations': sum(c['locationMatch'] == 'EXACT' for c in candidates),
            'exactIndustryAligned': sum(c['locationMatch'] == 'EXACT' and c['industryAssessment'] == 'SUPPORTS'
                                        for c in candidates),
            'signedOrConfirmedTenants': 0, 'contacts': 0, 'cloudWrites': 0,
            'newPageRows': result['newPageRows'], 'reusedScopes': result['reusedScopes'],
            'requestedScopes': result['requestedScopes'], 'rowsUpdatedAt': result['stamp']['rowsUpdatedAt'],
            'registryPhoneOrEmailColumns': len(result['registryContactColumns']),
            'primaryDetailContactsAttachments': 'NOT_RUN', 'aiFallbackAllowed': False}


def run(args):
    if not args.replay_hash:
        # Inputs are reviewed private artifacts, not a way to bypass a new
        # source suspension by starting a public refresh on a stale registry.
        registry = pinned(args.root / 'registry-post-site.private.json', args.registry_hash)['rows'][0]['registry']
        age = datetime.now(timezone.utc) - _instant(registry['capturedAt'])
        check(age.total_seconds() <= 86400, 'SOURCE_REFRESH_REGISTRY_REQUIRED')
    items = targets(args.root, args.packet_hash, args.registry_hash)
    prior = pinned(args.prior, args.prior_hash) if args.prior else None
    folder = args.directory
    if args.replay_hash:
        manifest = pinned(folder / 'manifest.json', args.replay_hash)
        check(2 <= len(manifest) <= 8, 'MANIFEST_COUNT')
        index = 0

        def fetch(kind, url):
            nonlocal index
            check(index < len(manifest), 'MISSING_PAGE')
            ref = manifest[index]
            index += 1
            check(ref['kind'] == kind and ref['url'] == url, 'MANIFEST_PAGE')
            body = _private_file(folder, ref['rawFile']).read_bytes()
            check(ref['bytes'] == len(body) and ref['rawHash'] == _hash(body)
                  and ref['rawFile'] == _hash(body)[7:] + '.response', 'RAW_HASH')
            _instant(ref['observedAt'])
            return body, ref

        raw, record = fetch('ROBOTS', 'https://data.lacity.org/robots.txt')
        check(record['status'] in (200, 404) and len(raw) <= 8_000_000, 'ROBOTS_UNAVAILABLE')
        robots = RobotFileParser()
        robots.parse(raw.decode().splitlines() if record['status'] == 200 else ['User-agent: *', 'Disallow:'])
        check(robots.can_fetch('SignFlow-public-source-review', ENDPOINT), 'ROBOTS_DENIED')
    else:
        transport = PublicReadTransport(folder, request_limit=8)
        transport.prepare(ENDPOINT)
        robots = transport.robots

        def fetch(kind, url):
            response = transport.read(url)
            transport.capture({**response, 'kind': kind, 'url': url, 'sourceId': 328, 'sourceVersion': 1,
                               'sourceKey': SOURCE_KEY, 'permission': 'PUBLIC_READ'})
            return response['body'], transport.manifest[-1]

    def read(kind, url):
        check(robots.can_fetch('SignFlow-public-source-review', url), 'ROBOTS_DENIED')
        body, ref = fetch(kind, url)
        check(ref['status'] == 200, 'HTTP_' + str(ref['status']))
        check(len(body) <= 8_000_000 and ref['sourceId'] == 328 and ref['sourceVersion'] == 1
              and ref['sourceKey'] == SOURCE_KEY and ref['permission'] == 'PUBLIC_READ', 'RAW_SCOPE')
        return body, ref

    result = lookup(items, read, prior=prior)
    manifest_hash = _hash((folder / 'manifest.json').read_bytes())
    result.update(packetHash=args.packet_hash, registryHash=args.registry_hash, priorHash=args.prior_hash,
                  manifestHash=manifest_hash)
    out = _json_bytes(result) + b'\n'
    result_file = folder / 'result.private.json'
    if args.replay_hash:
        check(index == len(manifest) and manifest_hash == args.replay_hash, 'REPLAY_INCOMPLETE')
        check(out == _private_file(folder, result_file.name).read_bytes(), 'REPLAY_RESULT_MISMATCH')
    else:
        with os.fdopen(os.open(result_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
            handle.write(out)
    return {**summary(result), 'status': 'REPLAY_MATCH' if args.replay_hash else 'REVIEW_ONLY',
            'httpRequests': 0 if args.replay_hash else transport.requests,
            'manifestHash': manifest_hash, 'resultHash': _hash(out), 'packetHash': args.packet_hash,
            'registryHash': args.registry_hash, 'priorHash': args.prior_hash}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', required=True, type=Path)
    parser.add_argument('--packet-hash', required=True)
    parser.add_argument('--registry-hash', required=True)
    parser.add_argument('--directory', required=True, type=Path)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--read-public', action='store_true')
    mode.add_argument('--replay-hash')
    parser.add_argument('--prior', type=Path)
    parser.add_argument('--prior-hash')
    args = parser.parse_args()
    os.umask(0o077)
    try:
        check(bool(args.prior) == bool(args.prior_hash), 'PRIOR_PIN_REQUIRED')
        safe = run(args)
    except Exception as exc:
        # Do not expose raw database, portal, address or response values.
        reason = str(exc) if re.fullmatch(r'(?:LA_|PACKET_|ROBOTS_|SOURCE_)[A-Z0-9_]+', str(exc)) else type(exc).__name__
        print(_json_bytes({'status': 'UNAVAILABLE', 'reason': reason, 'cloudWrites': 0}).decode())
        raise SystemExit(1)
    print(_json_bytes(safe).decode())
