"""Read only published Phoenix plan-review schema and date aggregates."""
import argparse
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _hash
from run_discovery import PublicReadTransport, ScanError

LAYER = 'https://maps.phoenix.gov/pub/rest/services/Public/Planning_Permit/MapServer/0'
USER_AGENT = 'SignFlow-public-source-review'
FIELDS = {'PER_NUM', 'PER_TYPE', 'PERMIT_STAT', 'PER_ENT_DATE', 'PER_ISSUE_DATE',
          'STREET_FULL_NAME', 'SCOPE_DESC', 'PER_TYPE_DESC'}


def query(transport, kind, url):
    response = transport.read(url)
    transport.capture(dict(response, kind=kind, url=url))
    if response['status'] != 200:
        raise ScanError(f'PHOENIX_MAP_HTTP_{response["status"]}')
    result = json.loads(response['body'])
    if not isinstance(result, dict) or 'error' in result:
        raise ScanError('PHOENIX_MAP_QUERY_FAILED')
    return result


def aggregate_result(result):
    if result.get('exceededTransferLimit'):
        raise ScanError('PHOENIX_MAP_TRUNCATED_AGGREGATE')
    row, = result['features']
    attributes = row['attributes']
    fields = {key.lower(): value for key, value in attributes.items()}
    if len(attributes) != len(fields) or set(fields) != {'records', 'last_entry'} or type(fields['records']) is not int:
        raise ScanError('PHOENIX_MAP_AGGREGATE_SCHEMA')
    latest = fields['last_entry']
    if latest is not None and type(latest) is not int:
        raise ScanError('PHOENIX_MAP_DATE_SCHEMA')
    return dict(rows=fields['records'],
                latestEntryUtc=datetime.fromtimestamp(latest/1000, timezone.utc).isoformat()
                if latest is not None else None)


def recent_url(through):
    since = through - timedelta(days=30)
    where = f"PER_ENT_DATE >= TIMESTAMP '{since} 00:00:00' AND PER_ENT_DATE < TIMESTAMP '{through} 00:00:00'"
    stats = json.dumps([dict(statisticType='count', onStatisticField='OBJECTID', outStatisticFieldName='records'),
                        dict(statisticType='max', onStatisticField='PER_ENT_DATE', outStatisticFieldName='last_entry')])
    return LAYER + '/query?' + urlencode(dict(f='json', where=where, outStatistics=stats, returnGeometry='false'))


def replay(directory, expected_hash, through):
    manifest = (directory / 'manifest.json').read_bytes()
    if _hash(manifest) != expected_hash:
        raise ScanError('PHOENIX_MAP_MANIFEST_HASH')
    robot, metadata, aggregate = json.loads(manifest)
    expected = ('https://maps.phoenix.gov/robots.txt', LAYER + '?f=json', recent_url(through))
    bodies = []
    for item, url, kind in zip((robot, metadata, aggregate), expected, ('ROBOTS', 'LAYER_METADATA', 'recentEntries')):
        if item['url'] != url or item['kind'] != kind or not re.fullmatch('[0-9a-f]{64}[.]response', item['rawFile']):
            raise ScanError('PHOENIX_MAP_CAPTURE_SCOPE')
        path = directory / item['rawFile']
        body = path.read_bytes()
        if len(body) != item['bytes'] or _hash(body) != item['rawHash'] or path.stat().st_mode & 0o077:
            raise ScanError('PHOENIX_MAP_CAPTURE_HASH_OR_MODE')
        bodies.append(body)
    if robot['status'] != 404 or metadata['status'] != 200 or aggregate['status'] != 200:
        raise ScanError('PHOENIX_MAP_CAPTURE_STATUS')
    layer = json.loads(bodies[1])
    fields = {item['name']: item for item in layer['fields']}
    if layer['name'] != 'Plan Review' or not layer['supportsStatistics'] or not FIELDS <= fields.keys():
        raise ScanError('PHOENIX_MAP_LAYER_SCHEMA')
    observed = aggregate_result(json.loads(bodies[2]))
    print(json.dumps(dict(state='AGGREGATES_OBSERVED', recentEntries=observed, manifestHash=expected_hash,
        entryDateLabel=fields['PER_ENT_DATE']['alias'], applicationDateConfirmed=False,
        contacts='NOT_RUN', attachments='NOT_RUN', candidates=None, cloudWrites=0, replayRequests=0), sort_keys=True))
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--through', required=True, type=date.fromisoformat)
    parser.add_argument('--manifest-hash', help='Replay the three captured responses, without network requests')
    args = parser.parse_args()
    os.umask(0o077)
    if args.manifest_hash:
        return replay(args.output, args.manifest_hash, args.through)
    transport = PublicReadTransport(args.output, request_limit=3)
    result = dict(state='NOT_RUN', lookupScope='METADATA_AND_AGGREGATES_ONLY',
                  throughExclusive=args.through.isoformat(), applicationDateConfirmed=False,
                  contacts='NOT_RUN', attachments='NOT_RUN', candidates=None, cloudWrites=0)
    try:
        transport.prepare(LAYER)
        robot, = transport.manifest
        if robot['status'] == 200:
            raw = (args.output / robot['rawFile']).read_bytes()
            if not re.search(rb'(?im)^\s*user-agent\s*:', raw):
                raise ScanError('PHOENIX_MAP_ROBOTS_INVALID')
        policy = transport.robots
        if policy.request_rate(USER_AGENT) or (policy.crawl_delay(USER_AGENT) or 0) > 1:
            raise ScanError('PHOENIX_MAP_POLICY_REQUIRES_REVIEW')
        metadata = query(transport, 'LAYER_METADATA', LAYER + '?f=json')
        fields = {field['name']: field for field in metadata['fields']}
        if (metadata['name'] != 'Plan Review' or not metadata.get('supportsStatistics')
                or not FIELDS <= fields.keys() or fields['PER_ENT_DATE']['type'] != 'esriFieldTypeDate'):
            raise ScanError('PHOENIX_MAP_LAYER_SCHEMA')
        result['entryDateLabel'] = fields['PER_ENT_DATE']['alias']
        result['layerHasAttachments'] = metadata.get('hasAttachments')
        result['recentEntries'] = aggregate_result(query(transport, 'recentEntries', recent_url(args.through)))
        result['state'] = 'AGGREGATES_OBSERVED'
    except (ScanError, OSError, ValueError, KeyError, TypeError) as error:
        result['state'] = 'STOPPED'
        result['reason'] = str(error) if isinstance(error, ScanError) else type(error).__name__
    manifest = args.output / 'manifest.json'
    result.update(requests=transport.requests, httpStatuses=[r['status'] for r in transport.manifest],
                  manifestHash=_hash(manifest.read_bytes()) if manifest.exists() else None)
    print(json.dumps(result, sort_keys=True))
    return 0 if result['state'] == 'AGGREGATES_OBSERVED' else 2


if __name__ == '__main__':
    raise SystemExit(main())
