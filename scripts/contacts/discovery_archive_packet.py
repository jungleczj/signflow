"""Validate immutable discovery captures into a PRIVATE reviewed-DML input packet.

Offline only: no SQL, network, publication, contacts, activation or checkpoint.
The caller pins manifest_hash from a separately reviewed immutable manifest;
self-computed hashes do not authenticate historical source observations.
Exact response bytes are embedded so a later archive writer can recheck them.
"""
from base64 import b64encode
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import argparse
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

from fixed_source_scan import registered_source, scan_source, ScanError, _recipe, _cursor
from run_discovery import REVIEWERS


# Reviewed field/date semantics, not inferred from recently issued/updated data.
_RULE_CONTRACTS = {
    'nola-submitted-storefront-v1': ('SOURCE_APPLICATION_SUBMITTED_DAY', 'address'),
    'raleigh-first-tenant-fitout-v1': ('SOURCE_APPLIED_DATE_UTC', 'originaladdress1'),
    'seattle-complete-submittal-storefront-v1': ('SOURCE_ACCEPTED_COMPLETE_APPLICATION_DAY', 'originaladdress1'),
    'la-submitted-new-storefront-v1': ('SOURCE_SUBMITTED_APPLICATION_DAY', 'primary_address'),
    'nyc-initial-storefront-v2': ('SOURCE_INITIAL_FILING_DAY', None),
    # project_name is preserved as a source project label; it is not a verified site.
    'austin-pr-new-storefront-v1': ('SOURCE_PR_APPLICATION_DAY', None),
}


def _hash(raw):
    return 'sha256:' + sha256(raw).hexdigest()


def _json_bytes(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def _json(raw):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ScanError('PACKET_JSON_DUPLICATE_KEY')
            result[key] = value
        return result
    def invalid(_):
        raise ScanError('PACKET_JSON_NONFINITE_VALUE')
    try:
        return json.loads(raw, object_pairs_hook=unique, parse_constant=invalid)
    except (UnicodeDecodeError, ValueError) as error:
        if isinstance(error, ScanError):
            raise
        raise ScanError('PACKET_JSON_INVALID') from None


def _instant(value):
    try:
        if not isinstance(value, str):
            raise ValueError()
        moment = datetime.fromisoformat(value.replace('Z', '+00:00'))
        if moment.tzinfo is None or moment.utcoffset() != timedelta(0):
            raise ValueError()
        if moment > datetime.now(timezone.utc):
            raise ScanError('PACKET_OBSERVED_TIME_IN_FUTURE')
        return moment.astimezone(timezone.utc)
    except ScanError:
        raise
    except ValueError:
        raise ScanError('PACKET_OBSERVED_UTC_REQUIRED') from None


def _private_file(directory, name):
    if not isinstance(name, str) or Path(name).name != name or name in ('.', '..'):
        raise ScanError('PACKET_CAPTURE_PATH_INVALID')
    path = directory / name
    if path.is_symlink() or not path.is_file():
        raise ScanError('PACKET_CAPTURE_FILE_REQUIRED')
    return path


def _mappings(registry, source, recipe):
    fields = [deepcopy(x) for x in registry['fieldMappings'] if x.get('sourceId') == source['id']]
    canonical, source_fields = set(), set()
    for item in fields:
        name, field = item.get('canonicalField'), item.get('sourceField')
        if not isinstance(name, str) or not name or not isinstance(field, str) or not field:
            raise ScanError('PACKET_FIELD_MAPPING_REQUIRED')
        if name in canonical or field in source_fields:
            raise ScanError('PACKET_FIELD_MAPPING_CONFLICT')
        canonical.add(name); source_fields.add(field)
    if not any(x['sourceField'] == recipe['dateField'] and x['canonicalField'] in ('applied_on', 'appliedOn') for x in fields):
        raise ScanError('PACKET_APPLICATION_DATE_MAPPING_REQUIRED')
    return fields


def _site(row, rule, mappings):
    address_field = _RULE_CONTRACTS[rule][1]
    if address_field:
        address = row.get(address_field)
        return {'address': address if isinstance(address, str) and address.strip() else None,
                'unit': None, 'sourceFields': [address_field], 'status': 'SOURCE_PUBLISHED_VERBATIM'}
    if rule == 'nyc-initial-storefront-v2':
        parts = [row.get(key) for key in ('house_no', 'street_name', 'borough')]
        address = ' '.join(parts[:2]) + ', ' + parts[2] if all(isinstance(v, str) and v.strip() for v in parts) else None
        unit = row.get('apt_condo_no_s')
        return {'address': address, 'unit': unit if isinstance(unit, str) and unit.strip() else None,
                'sourceFields': ['house_no', 'street_name', 'borough', 'apt_condo_no_s'],
                'status': 'SOURCE_PUBLISHED_COMPONENTS'}
    # Austin's recipe selects project_name, not an authoritative address field.
    # Do not turn this label into a site or silently drop its candidate.
    return {'address': None, 'unit': None, 'sourceFields': [], 'status': 'SITE_NOT_PROVEN'}


def build_packet(registry, *, capture_directory, region_key, source_key, source_id,
                 source_version, manifest_hash, since, through, mode='ACTIVE', facts_mode='COMPARE_SAVED'):
    """Return a deterministic PRIVATE packet; all ids/provenance stay exact.

    Input registry is the unwrapped current DB ``registry`` dictionary. Captures
    use run_discovery's manifest.json, digest-named .response files and exact
    candidate-facts.json. manifest_hash is a caller-pinned ``sha256:…`` digest.
    Dates form [since, through), using application dates only. Partial captures
    keep candidates pending and never establish absence, publication or a cursor.
    """
    if facts_mode not in ('COMPARE_SAVED', 'RECOMPUTE_FROM_CAPTURE'):
        raise ScanError('PACKET_FACTS_MODE_INVALID')
    source = registered_source(registry, region_key=region_key, source_key=source_key)
    if type(source_id) is not int or type(source_version) is not int or source['id'] != source_id or source['version'] != source_version:
        raise ScanError('PACKET_SOURCE_ID_VERSION_MISMATCH')
    recipe = _recipe(source, mode)
    if recipe['platform'] not in ('SOCRATA', 'ARCGIS'):
        raise ScanError('PACKET_PLATFORM_NOT_PROVEN')
    if type(since) is not date or type(through) is not date or not since < through:
        raise ScanError('SCAN_BOUNDS_INVALID')
    config = source['configuration']; rule = config.get('candidateRule')
    if rule not in _RULE_CONTRACTS or rule not in REVIEWERS:
        raise ScanError('PACKET_REVIEWER_NOT_PROVEN')
    date_semantics = _RULE_CONTRACTS[rule][0]
    if config.get('sourceDateSemantics', date_semantics) != date_semantics:
        raise ScanError('PACKET_DATE_SEMANTICS_MISMATCH')
    mappings = _mappings(registry, source, recipe)
    directory = Path(capture_directory)
    manifest_bytes = _private_file(directory, 'manifest.json').read_bytes()
    if not isinstance(manifest_hash, str) or not re.fullmatch(r'sha256:[a-f0-9]{64}', manifest_hash) or _hash(manifest_bytes) != manifest_hash:
        raise ScanError('PACKET_MANIFEST_HASH_MISMATCH')
    manifest = _json(manifest_bytes)
    if not isinstance(manifest, list) or not 2 <= len(manifest) <= 65 or any(not isinstance(x, dict) for x in manifest):
        raise ScanError('PACKET_MANIFEST_INVALID')
    max_pages, request_limit = recipe.get('maxPages', 5), recipe.get('requestLimit', 12)
    if type(max_pages) is not int or not 1 <= max_pages <= 60 or type(request_limit) is not int or not 2 <= request_limit <= 64:
        raise ScanError('SCAN_RUNTIME_BUDGET_INVALID')
    pages = manifest[1:]
    if len(pages) > min(max_pages, request_limit - 1):
        raise ScanError('PACKET_CAPTURE_BUDGET_EXCEEDED')
    responses, bodies = [], []
    previous = None
    for item in manifest:
        name = item.get('rawFile')
        if not isinstance(name, str) or not re.fullmatch(r'[a-f0-9]{64}\.response', name):
            raise ScanError('PACKET_CAPTURE_PATH_INVALID')
        raw = _private_file(directory, name).read_bytes()
        if len(raw) > 8_000_000 or item.get('rawHash') != _hash(raw) or name != sha256(raw).hexdigest()+'.response' or type(item.get('bytes')) is not int or item['bytes'] != len(raw):
            raise ScanError('PACKET_RAW_HASH_MISMATCH')
        moment = _instant(item.get('observedAt'))
        if previous and moment < previous:
            raise ScanError('PACKET_OBSERVATION_ORDER_INVALID')
        if moment.date() < through - timedelta(days=1):
            raise ScanError('PACKET_OBSERVATION_PREDATES_WINDOW')
        previous = moment
        if type(item.get('status')) is not int:
            raise ScanError('PACKET_CAPTURE_STATUS_INVALID')
        bodies.append(raw)
        responses.append({**deepcopy(item), 'bodyBase64': b64encode(raw).decode('ascii')})
    robots = manifest[0]; origin = urlsplit(source['endpoint'])
    if robots.get('kind') != 'ROBOTS' or robots.get('url') != f'{origin.scheme}://{origin.netloc}/robots.txt' or robots['status'] not in (200, 404):
        raise ScanError('PACKET_ROBOTS_REQUIRED')
    robot_parser = RobotFileParser()
    try:
        robot_parser.parse(bodies[0].decode('utf-8').splitlines() if robots['status'] == 200 else ['User-agent: *', 'Disallow:'])
    except UnicodeDecodeError:
        raise ScanError('PACKET_ROBOTS_INVALID') from None
    if not robot_parser.can_fetch('SignFlow-public-source-review', source['endpoint']):
        raise ScanError('PACKET_ROBOTS_DENIED')
    # Validate JSON before the shared scanner parses it (duplicates/nonfinite
    # values cannot be accepted merely because json.loads keeps the last key).
    batches = []
    for item, raw in zip(pages, bodies[1:]):
        payload = _json(raw)
        if recipe['platform'] == 'SOCRATA':
            batch = payload
        else:
            try:
                batch = [x['attributes'] for x in payload['features']]
            except (TypeError, KeyError):
                raise ScanError('SOURCE_SCHEMA_DRIFT') from None
        if not isinstance(batch, list) or any(not isinstance(row, dict) for row in batch):
            raise ScanError('SOURCE_SCHEMA_DRIFT')
        batches.append(batch)
    next_page = 0
    def read(url):
        nonlocal next_page
        if next_page >= len(pages):
            raise ScanError('PACKET_CAPTURE_MISSING_PAGE')
        item, raw = pages[next_page], bodies[next_page+1]
        if item.get('url') != url or not robot_parser.can_fetch('SignFlow-public-source-review', url):
            raise ScanError('PACKET_CAPTURE_URL_MISMATCH')
        next_page += 1
        return {'status': item.get('status'), 'observedAt': item.get('observedAt'), 'body': raw}
    def capture(value):
        expected = {k: v for k, v in value.items() if k != 'body'}
        actual = {k: v for k, v in pages[next_page-1].items() if k not in ('bytes', 'rawFile')}
        if _json_bytes(expected) != _json_bytes(actual):
            raise ScanError('PACKET_CAPTURE_SCOPE_MISMATCH')
    scan = scan_source(source, region_key=region_key, since=since, through=through, read=read,
                       capture=capture, mode=mode, page_size=100, max_pages=len(pages))
    if next_page != len(pages):
        raise ScanError('PACKET_UNCONSUMED_CAPTURE_PAGES')
    derived, records, candidates = [], [], []
    for page, batch in zip(pages, batches):
        for row in batch:
            record_id = str(row[recipe['idField']])
            applied = _cursor(row, recipe)[0].date().isoformat()
            provenance = {'sourceId': source_id, 'sourceKey': source_key, 'sourceVersion': source_version,
                          'regionKey': region_key, 'url': page['url'], 'observedAt': page['observedAt'],
                          'rawHash': page['rawHash'], 'page': page['page'], 'permission': source['permission'],
                          'permissionBasis': config.get('publicReadBasis'), 'sourceUrl': source.get('url'),
                          'applicationDateField': recipe['dateField'], 'recordIdField': recipe['idField']}
            mapped = {item['canonicalField']: deepcopy(row.get(item['sourceField'])) for item in mappings}
            site = _site(row, rule, mappings)
            records.append({'recordId': record_id, 'appliedOn': applied, 'dateSemantics': date_semantics,
                            'sourceTimeText': row[recipe['dateField']], 'site': site, 'mappedFields': mapped,
                            'rawPayload': deepcopy(row), 'rowCanonicalHash': _hash(_json_bytes(row)),
                            'provenance': deepcopy(provenance)})
            facts = REVIEWERS[rule](deepcopy(row), since, through)
            if facts is None:
                continue
            derived.append({'recordId': row[recipe['idField']], 'facts': facts})
            if facts.get('ruleVersion') != rule or facts.get('appliedOn') != applied or facts.get('dateSemantics') != date_semantics:
                raise ScanError('PACKET_REVIEWER_CONTRACT_MISMATCH')
            if any(facts.get(key) != 'UNKNOWN' for key in ('signageNeed', 'buyerAuthority', 'supplierSelection')):
                raise ScanError('PACKET_REVIEWER_UNPROVEN_AUTHORITY')
            candidates.append({'recordId': record_id, 'appliedOn': applied, 'dateSemantics': date_semantics,
                               'address': site['address'], 'unit': site['unit'], 'siteStatus': site['status'],
                               'facts': deepcopy(facts), 'qualificationVersion': rule,
                               'plannedUse': facts['plannedUse'], 'identityStatus': 'UNKNOWN',
                               'signCheckStatus': 'NOT_CHECKED', 'signageNeed': 'UNKNOWN',
                               'contactSearchStatus': 'NOT_RUN', 'buyerAuthority': 'UNKNOWN',
                               'supplierSelection': 'UNKNOWN', 'publicationStatus': 'PENDING_REVIEW',
                               'provenance': deepcopy(provenance)})
    facts_path = directory / 'candidate-facts.json'
    if facts_mode == 'COMPARE_SAVED' or facts_path.exists() or facts_path.is_symlink():
        facts_bytes = _private_file(directory, 'candidate-facts.json').read_bytes()
        supplied = _json(facts_bytes)
        if _json_bytes(supplied) != _json_bytes(derived):
            raise ScanError('PACKET_CANDIDATE_FACTS_MISMATCH')
        facts_origin = 'SAVED_CAPTURE_FACTS'
    else:
        # An explicitly requested derived artifact is not a missing historical
        # capture. Original bytes/metadata remain unchanged and the packet says
        # exactly where these current-rule facts came from.
        facts_bytes = _json_bytes(derived)
        facts_origin = 'RECOMPUTED_FROM_CAPTURE'
    complete = scan['allPagesComplete']
    region = next(x for x in registry['regions'] if x['key'] == region_key)
    return {'version': 1, 'evidenceLabel': 'OUR DESIGN / deterministic capture replay', 'visibility': 'PRIVATE',
            'status': 'PENDING_ARCHIVE_REVIEW' if complete else 'PENDING_INCOMPLETE_SCAN',
            'source': deepcopy(source), 'region': deepcopy(region), 'fieldMappings': mappings,
            'input': {'registryHash': _hash(_json_bytes(registry)), 'manifestHash': manifest_hash,
                      'candidateFactsHash': _hash(facts_bytes), 'candidateFactsOrigin': facts_origin,
                      'manifestTrust': 'CALLER_PINNED_REVIEWED_DIGEST',
                      'since': since.isoformat(), 'throughExclusive': through.isoformat(), 'mode': mode},
            'scan': {'outcome': 'COMPLETE' if complete else 'PARTIAL_CAPTURE', 'allPagesComplete': complete,
                     'scopeKey': scan['scopeKey'], 'capturedRecordCount': len(records),
                     'candidateCount': len(candidates), 'capturedPages': len(pages),
                     'coverageScope': 'REGISTERED_APPLICATION_RECIPE_WINDOW',
                     'wholeJurisdictionCompleteness': 'NOT_PROVEN', 'signCoverage': 'NOT_CHECKED'},
            'responses': responses, 'records': records, 'candidates': candidates,
            'archiveCommitted': False, 'publishable': False, 'cloudWrites': 0, 'sourcesActivated': 0,
            'checkpointsAdvanced': 0, 'contactsExtracted': 0}


def write_packet(packet, path):
    """Create one private file, refuse overwrite; return only a safe receipt."""
    body = _json_bytes(packet) + b'\n'
    path = Path(path)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(body)
    return {'packetHash': _hash(body), 'visibility': 'PRIVATE', 'status': packet['status'],
            'recordCount': len(packet['records']), 'candidateCount': len(packet['candidates']),
            'allPagesComplete': packet['scan']['allPagesComplete'], 'cloudWrites': 0,
            'archiveCommitted': False, 'publishable': False, 'checkpointsAdvanced': 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', type=Path, required=True)
    parser.add_argument('--capture-directory', type=Path, required=True)
    parser.add_argument('--source-key', required=True)
    parser.add_argument('--source-id', type=int, required=True)
    parser.add_argument('--source-version', type=int, required=True)
    parser.add_argument('--region', required=True)
    parser.add_argument('--manifest-hash', required=True)
    parser.add_argument('--since', type=date.fromisoformat, required=True)
    parser.add_argument('--through', type=date.fromisoformat, required=True)
    parser.add_argument('--review', action='store_true')
    parser.add_argument('--recompute-facts', action='store_true',
                        help='Explicitly derive missing candidate facts from verified raw captures; never overwrite saved facts')
    parser.add_argument('--output', type=Path, required=True, help='Private new file, never a public report')
    args = parser.parse_args()
    registry = _json(args.registry.read_bytes())
    if isinstance(registry, dict) and 'rows' in registry:
        registry = registry['rows'][0]['registry']
    packet = build_packet(registry, capture_directory=args.capture_directory, region_key=args.region,
                          source_key=args.source_key, source_id=args.source_id, source_version=args.source_version,
                          manifest_hash=args.manifest_hash, since=args.since, through=args.through,
                          mode='REVIEW' if args.review else 'ACTIVE',
                          facts_mode='RECOMPUTE_FROM_CAPTURE' if args.recompute_facts else 'COMPARE_SAVED')
    print(json.dumps(write_packet(packet, args.output), sort_keys=True))


if __name__ == '__main__':
    main()
