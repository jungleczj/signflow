"""Execute the current Seattle REVIEW recipe with its own eight-GET budget."""

import argparse
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import json
import os
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))

import run_discovery
from discovery_archive_packet import _hash
from fixed_source_scan import registered_source, ScanError
from source_dispatch import discovery_plan

REGION = 'US:WA:CITY:SEATTLE'
SOURCE = 'WA-SEATTLE-BUILDING-PERMITS'
ENDPOINT = 'https://data.seattle.gov/resource/76t5-zqzr.json'
AGENT = 'SignFlow-public-source-review'


class SeattleReviewTransport(run_discovery.PublicReadTransport):
    def __init__(self, directory, request_limit):
        super().__init__(directory, request_limit=min(8, request_limit))
        self.delay = 0

    def prepare(self, endpoint):
        if endpoint != ENDPOINT:
            raise ScanError('SEATTLE_REVIEW_ENDPOINT_MISMATCH')
        super().prepare(endpoint)
        robots = self.manifest[0]
        body = (self.directory / robots['rawFile']).read_bytes()
        if robots['status'] == 200 and body.lstrip().startswith(b'<'):
            raise ScanError('ROBOTS_BODY_REVIEW')
        self.delay = self.robots.crawl_delay(AGENT) or 0
        if self.robots.request_rate(AGENT) is not None or self.delay > 60:
            raise ScanError('ROBOTS_RATE_REQUIRES_REVIEW')

    def read(self, url):
        if self.delay:
            time.sleep(self.delay)
        return super().read(url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', required=True, type=Path)
    parser.add_argument('--directory', required=True, type=Path)
    parser.add_argument('--since', required=True, type=date.fromisoformat)
    parser.add_argument('--through', required=True, type=date.fromisoformat)
    args = parser.parse_args()
    raw_registry = args.registry.read_bytes()
    registry = json.loads(raw_registry)['rows'][0]['registry']
    captured = datetime.fromisoformat(registry['capturedAt'])
    assert registry['projectRef'] == 'cqgahycxekkmjgowwldo'
    assert timedelta(0) <= datetime.now(timezone.utc) - captured < timedelta(days=1)
    assert args.through - args.since == timedelta(days=30)
    source = registered_source(registry, region_key=REGION, source_key=SOURCE)
    assert (source['id'], source['version']) == (350, 4)
    assert source['endpoint'] == ENDPOINT and source['permission'] == 'PUBLIC_READ'
    plan = discovery_plan(registry, region_key=REGION, mode='REVIEW')
    ready = [target for region in plan['regions'] for target in region['targets']
             if target['outcome'] == 'READY_TO_READ']
    assert len(ready) == 1 and ready[0]['sourceKey'] == SOURCE
    os.umask(0o077)
    args.directory.mkdir(mode=0o700, parents=True, exist_ok=False)
    run_discovery.PublicReadTransport = SeattleReviewTransport
    result = run_discovery.run_registry(registry, raw_directory=args.directory,
                                        since=args.since, through=args.through,
                                        region_key=REGION, mode='REVIEW', concurrency=1)
    with (args.directory / 'report.private.json').open('x') as handle:
        json.dump(result, handle, indent=2)
    row, = result['reads']
    assert row['requests'] <= 8
    summary = dict(row, registryHash=_hash(raw_registry), registryCapturedAt=registry['capturedAt'],
                   since=args.since.isoformat(), throughExclusive=args.through.isoformat(),
                   cloudWrites=0)
    print(json.dumps(summary, sort_keys=True))
    return 0 if row['outcome'] == 'COMPLETE' and row['allPagesComplete'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
