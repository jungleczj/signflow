"""Bounded Austin registry read. Full responses and report stay private."""
from datetime import date
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
import run_discovery
from fixed_source_scan import ScanError, registered_source
from source_dispatch import discovery_plan

PRIVATE = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
KEY = 'TX-AUSTIN-PLAN-REVIEW'


class AustinTransport(run_discovery.PublicReadTransport):
    def __init__(self, directory, request_limit):
        super().__init__(directory, request_limit=min(request_limit, 8))

    def prepare(self, endpoint):
        super().prepare(endpoint)
        agent = 'SignFlow-public-source-review'
        delay = self.robots.crawl_delay(agent)
        rate = self.robots.request_rate(agent)
        if (delay is not None and delay > 1.1) or rate is not None:
            raise ScanError('ROBOTS_RATE_REVIEW_REQUIRED')


def main():
    os.umask(0o077)
    raw = (PRIVATE / 'registered-current-1221.private.json').read_bytes()
    registry = json.loads(raw)['rows'][0]['registry']
    assert registry['projectRef'] == 'cqgahycxekkmjgowwldo'
    region_key, = [row['key'] for row in registry['regions'] if row['id'] == 87]
    source = registered_source(registry, region_key=region_key, source_key=KEY)
    assert source['id'] == 330 and source['version'] == 2
    plan = discovery_plan(registry, region_key=region_key, mode='REVIEW')
    ready = [row['sourceKey'] for region in plan['regions'] for row in region['targets']
             if row['outcome'] == 'READY_TO_READ']
    assert ready == [KEY]
    destination = PRIVATE / 'austin-current-20261221'
    destination.mkdir(mode=0o700, exist_ok=False)
    run_discovery.PublicReadTransport = AustinTransport
    result = run_discovery.run_registry(
        registry, raw_directory=destination, since=date(2026, 11, 22),
        through=date(2026, 12, 22), region_key=region_key, mode='REVIEW', concurrency=1,
    )
    result['registryHash'] = 'sha256:' + sha256(raw).hexdigest()
    (destination / 'report.private.json').write_text(json.dumps(result, indent=2))
    print(json.dumps({key: result[key] for key in (
        'registryHash', 'since', 'throughExclusive', 'reads', 'cloudWrites', 'checkpointsAdvanced',
    )}, sort_keys=True))
    return 0 if result['allReadyReadsComplete'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
