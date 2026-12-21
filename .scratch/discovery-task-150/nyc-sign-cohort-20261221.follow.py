"""Resolve only the positive NYC BIN aggregates in an existing verified capture."""

import argparse
from collections import Counter
import json
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/contacts'))
from discovery_archive_packet import _hash, _json, _private_file
from discovery_archive_sql import PROJECT_REF, _validate_packet
from fixed_source_scan import registered_source
from nyc_sign_detail import classify_details, detail_requests
from review_permit_cohort import NY, require, resolve, review
from run_discovery import PublicReadTransport


class Replay:
    def __init__(self, directory, entries):
        self.directory = directory
        self.entries = iter(entries)
        self.manifest = []
        self.groups = {}

    def prepare(self, endpoint):
        first = next(self.entries)
        require(endpoint.startswith('https://data.cityofnewyork.us/resource/') and first['kind'] == 'ROBOTS'
                and first['url'] == 'https://data.cityofnewyork.us/robots.txt'
                and first['status'] in (200, 404) and _hash(_private_file(self.directory, first['rawFile']).read_bytes())
                == first['rawHash'], 'REPLAY_ROBOTS')

    def read(self, url):
        item = next(self.entries)
        body = _private_file(self.directory, item['rawFile']).read_bytes()
        require(item['url'] == url and item['kind'] == 'SIGN_SCOPE' and _hash(body) == item['rawHash'], 'REPLAY_ROW')
        self.groups[item['sourceKey']] = _json(body)
        return dict(item, body=body)

    def capture(self, envelope):
        self.manifest.append(dict(rawHash=_hash(envelope['body'])))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('registry', 'packet', 'aggregate', 'output'):
        parser.add_argument('--' + name, type=Path, required=True)
    for name in ('packet-hash', 'aggregate-hash'):
        parser.add_argument('--' + name, required=True)
    parser.add_argument('--replay-hash')
    args = parser.parse_args()
    registry = _json(args.registry.read_bytes())['rows'][0]['registry']
    packet_bytes = args.packet.read_bytes()
    aggregate_bytes = _private_file(args.aggregate, 'manifest.json').read_bytes()
    require(registry['projectRef'] == PROJECT_REF and _hash(packet_bytes) == args.packet_hash
            and _hash(aggregate_bytes) == args.aggregate_hash, 'INPUT_PINS')
    packet = _json(packet_bytes)
    bound = _validate_packet(packet, max_pages=60)
    region, source = packet['region'], packet['source']
    require(source['key'] == NY and source == registered_source(registry, region_key=region['key'], source_key=NY)
            and region in registry['regions'], 'CURRENT_SOURCE')
    applications = [entry[0]['rawPayload'] for entry in bound.values()]
    replay = Replay(args.aggregate, _json(aggregate_bytes))
    result = review(registry, region['id'], NY, applications, replay)
    require(next(replay.entries, None) is None, 'REPLAY_INCOMPLETE')
    assert result['jurisdictionComplete'] is False
    requests = detail_requests(applications, replay.groups)
    require(0 < len(requests) <= 3, 'FOLLOWUP_REQUESTS')
    os.umask(0o077)
    if args.replay_hash:
        raw_manifest = _private_file(args.output, 'manifest.json').read_bytes()
        require(_hash(raw_manifest) == args.replay_hash, 'DETAIL_MANIFEST_HASH')
        robots, *responses = _json(raw_manifest)
        require(robots['kind'] == 'ROBOTS' and robots['status'] in (200, 404) and len(responses) == len(requests)
                and _hash(_private_file(args.output, robots['rawFile']).read_bytes()) == robots['rawHash'],
                'DETAIL_MANIFEST')
    else:
        transport = PublicReadTransport(args.output, request_limit=1 + len(requests))
        transport.prepare(requests[0][1].split('?', 1)[0])
        robots, = transport.manifest
        require(robots['status'] == 404 or 'user-agent:' in _private_file(args.output, robots['rawFile']).read_text().lower(),
                'PUBLIC_ROBOTS')
        responses = []
    matches = []
    for index, request in enumerate(requests):
        key, url, counts = request
        registered = resolve(registry, region['id'], key)
        if not args.replay_hash:
            response = transport.read(url)
            transport.capture(dict(response, kind='SIGN_DETAIL', url=url, sourceId=registered['id'],
                                   sourceVersion=registered['version']))
            responses.append(transport.manifest[-1])
        item = responses[index]
        body = _private_file(args.output, item['rawFile']).read_bytes()
        require(item['status'] == 200 and item['kind'] == 'SIGN_DETAIL' and item['sourceId'] == registered['id']
                and item['sourceVersion'] == registered['version'] and item['url'] == url
                and _hash(body) == item['rawHash'], 'DETAIL_RESPONSE')
        expanded = classify_details(body, key, counts, applications)
        matches.append(dict(sourceId=registered['id'], sha256=item['rawHash'], observedAt=item['observedAt'],
                            result=expanded))
    raw_manifest = _private_file(args.output, 'manifest.json').read_bytes()
    proof = json.dumps(matches, sort_keys=True).encode()
    if args.replay_hash:
        require(_private_file(args.output, 'analysis.json').read_bytes() == proof, 'DETAIL_REPLAY_DRIFT')
    else:
        with os.fdopen(os.open(args.output / 'analysis.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as out:
            out.write(proof)
    rows = [item for match in matches for item in match['result']]
    print(json.dumps(dict(aggregateManifestHash=args.aggregate_hash, detailManifestHash=_hash(raw_manifest),
        requests=0 if args.replay_hash else 1 + len(requests), scopeHits=len(rows),
        originalFilingYears=sorted(int(item['filedOn'][:4]) for item in rows if item['filedOn']),
        sameAddressResults=dict(Counter(item['addressMatch'] for item in rows)),
        scope=dict(Counter(item['scope'] for item in rows)),
        aggregateAssessments=dict(Counter(item['assessment'] for item in result['items'])),
        confirmedSameStore=0, supplierStatus='UNKNOWN', geographicCompleteness=False, cloudWrites=0), sort_keys=True))


if __name__ == '__main__':
    main()
