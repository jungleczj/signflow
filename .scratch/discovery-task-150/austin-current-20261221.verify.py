"""Replay the saved Austin scan. Print aggregate counts without source values."""
import argparse
from collections import Counter
from datetime import date, datetime
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from austin_primary_fields import parse_austin_phone_row
from discovery_archive_packet import _hash, build_packet, write_packet

PRIVATE = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
RUN = PRIVATE / 'austin-current-20261221'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest-hash', required=True)
    args = parser.parse_args()
    os.umask(0o077)
    registry_bytes = (PRIVATE / 'registered-current-1221.private.json').read_bytes()
    registry = json.loads(registry_bytes)['rows'][0]['registry']
    read_report = json.loads((RUN / 'report.private.json').read_bytes())
    scan, = read_report['reads']
    assert scan['outcome'] == 'COMPLETE' and scan['allPagesComplete']
    capture, = [item for item in RUN.iterdir() if item.is_dir()]
    assert capture.stat().st_mode & 0o077 == 0
    assert all(path.is_file() and path.stat().st_mode & 0o077 == 0 for path in capture.iterdir())
    packet = build_packet(
        registry, capture_directory=capture, region_key=scan['regionKey'],
        source_key=scan['sourceKey'], source_id=330, source_version=2,
        manifest_hash=args.manifest_hash, since=date(2026, 11, 22), through=date(2026, 12, 22), mode='REVIEW',
    )
    assert packet['scan']['allPagesComplete']
    assert len(packet['responses']) == scan['requests'] <= 8
    assert len(packet['records']) == scan['recordCount'] and len(packet['candidates']) == scan['candidateCount']
    assert not packet['archiveCommitted'] and not packet['publishable']
    records = {record['recordId']: record for record in packet['records']}
    assert len(records) == len(packet['records'])
    projections = set(packet['source']['configuration']['scanRecipe']['select'])
    contact_columns = {'applicant_full_name', 'applicant_phone', 'owner_full_name', 'owner_phone',
                       'other_full_name', 'other_phone', 'permit_details'}
    parsed = [parse_austin_phone_row(records[c['recordId']]['rawPayload']) for c in packet['candidates']]
    assert not any(c['address'] or c['unit'] for c in packet['candidates'])
    assert all(c['siteStatus'] == 'SITE_NOT_PROVEN' and c['publicationStatus'] == 'PENDING_REVIEW'
               and c['signCheckStatus'] == 'NOT_CHECKED' and c['contactSearchStatus'] == 'NOT_RUN'
               for c in packet['candidates'])
    assert all(x['detailsStatus'] == x['contactsStatus'] == x['attachmentsStatus'] == 'NOT_RUN' for x in parsed)
    scope = json.loads((PRIVATE / 'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']
    previous = {row['parent']['source_record_id'] for row in scope['leads'] if row['parentSourceKey'] == scan['sourceKey']}
    saved_count = sum(c['recordId'] in previous for c in packet['candidates'])
    applications_days = [record['appliedOn'] for record in records.values()]
    candidates_days = [candidate['appliedOn'] for candidate in packet['candidates']]
    latest = max(applications_days)
    observed_at = packet['responses'][-1]['observedAt']
    observed_day = datetime.fromisoformat(observed_at).date()
    packet_path = RUN / 'packet.private.json'
    write_packet(packet, packet_path)
    summary = {
        'outcome': 'COMPLETE_RECIPE_SCOPE', 'sourceKey': scan['sourceKey'], 'sourceId': 330,
        'sourceVersion': scan['sourceVersion'], 'registryHash': _hash(registry_bytes),
        'manifestHash': args.manifest_hash, 'privatePacketHash': _hash(packet_path.read_bytes()),
        'since': read_report['since'], 'throughExclusive': read_report['throughExclusive'],
        'observedAt': observed_at, 'observedApplicationRange': [min(applications_days), latest],
        'daysFromNewestObservedNominalApplicationToObservedUtcDay': (observed_day-date.fromisoformat(latest)).days,
        'observedCandidateApplicationRange': [min(candidates_days), max(candidates_days)],
        'records': len(records), 'candidates': len(packet['candidates']),
        'industryCounts': dict(Counter(c['facts']['industryLabel'] for c in packet['candidates'])),
        'sitePending': len(packet['candidates']), 'candidateMatchesInDec20ArchiveSnapshot': saved_count,
        'candidateAbsentFromDec20ArchiveSnapshot': len(packet['candidates']) - saved_count,
        'candidateCountIsPublicationCount': False, 'projectNameUsedAsAddress': False,
        'originalContactColumnsProjected': sorted(projections & contact_columns),
        'originalSubjectsInProjection': sum(len(row['subjects']) for row in parsed),
        'originalChannelsInProjection': sum(len(row['contacts']) for row in parsed),
        'publishedPublicDetailLinkCount': sum(len(row['links']) for row in parsed),
        'detail': 'NOT_RUN', 'contacts': 'NOT_RUN', 'attachments': 'NOT_RUN', 'sameStoreSign': 'NOT_CHECKED',
        'actualGetRequests': scan['requests'], 'pages': packet['scan']['capturedPages'],
        'captureHashes': [response['rawHash'] for response in packet['responses']],
        'captureStatus': [response['status'] for response in packet['responses']],
        'offlineReplayRequests': 0, 'cloudWrites': 0, 'sourcesActivated': 0, 'checkpointsAdvanced': 0,
    }
    print(json.dumps(summary, sort_keys=True))


if __name__ == '__main__':
    main()
