"""Replay LA permit number count and emit sanitized source proposal. No I/O beyond disk."""
from datetime import timedelta
import json
from pathlib import Path
import sys
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _hash, _instant, _json
from la_location_lookup import targets
from la_occupancy_review import occupancy_source, review_count

BASE = ROOT / 'private/discovery-contact-review-20261205'
RUN = BASE / 'incremental-refresh-20261212'
DIR = BASE / 'la-application-surfaces-20261212'
PACKET = 'sha256:3b84a0601d28bf09b2a5b2b7fd6b1d9e2bb3eebc30021268aa6a0aab725ff216'
REGISTRY = 'sha256:2d79a333fd3311a4833bafba8184e788507bcd3bb1f061c2469c4bc322de76a0'


def pinned(path, digest):
    assert not path.is_symlink() and path.stat().st_mode & 0o777 == 0o600
    body = path.read_bytes()
    assert _hash(body) == digest
    return body


def receipt(folder, digest, index):
    assert not folder.is_symlink() and folder.stat().st_mode & 0o777 == 0o700
    record = _json(pinned(folder / 'manifest.json', 'sha256:' + digest))[index]
    assert record['status'] == 200 and record['rawFile'] == record['rawHash'][7:] + '.response'
    return record, pinned(folder / record['rawFile'], record['rawHash'])


# Require the same application rows and the approved field version before using any count.
assert len(targets(RUN, PACKET, REGISTRY)) == 17
packet = _json(pinned(RUN / 'runs/332-packet.private.json', PACKET))
robots, body = receipt(BASE / 'la-location-20261212', 'f03eaab9e09969ee4a74b253704bb3c2db62eab001b58699aeb9f49ad568056a', 0)
assert robots['url'] == 'https://data.lacity.org/robots.txt'
policy = RobotFileParser()
policy.parse(body.decode().splitlines())
catalog = receipt(DIR, '0ab715aab869c18683d138a045cc9be72a0fd4e1039681dc40d918a60da815d4', 0)
aggregate = receipt(DIR / 'cofo-aggregate', 'c50557538864ee30d956050fb9ff02a84b0b11347a5b818ab1e267c9bd87128b', 1)
for ref, _ in [catalog, aggregate]:
    assert ref['robotsHash'] == robots['rawHash'] and policy.can_fetch('SignFlow-public-source-review', ref['url'])
    assert timedelta(0) < _instant(ref['observedAt']) - _instant(robots['observedAt']) < timedelta(days=1)
proposal = occupancy_source(*catalog)
review = review_count(packet, *aggregate)
assert review['targetCount'] == 17 and review['certificateRows'] == 0
assert proposal['status'] == 'DISCOVERED' and not proposal['activationAllowed']
print(json.dumps({'evidence': 'OBSERVED / replayed catalog and exact count only',
                  'proposal': proposal, 'review': review, 'parentPacketHash': PACKET,
                  'catalogRegistered': False, 'httpRequests': 0, 'cloudWrites': 0}, indent=2))
