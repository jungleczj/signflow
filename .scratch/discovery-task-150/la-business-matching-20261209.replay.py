"""Offline replay only. Actual account/name/DBA values stay in private output."""
from collections import Counter
from datetime import date, datetime, timezone
from hashlib import sha256
from pathlib import Path
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from los_angeles_business_registry import review_registry_candidates

PRIVATE = ROOT / 'private/discovery-contact-review-20261205'
PREFIX = ROOT / '.scratch/discovery-task-150/la-business-matching-20261209'


def digest(raw):
    return 'sha256:' + sha256(raw).hexdigest()


def main():
    target_path = PRIVATE / 'task150-la-identity-targets-v2-20261209.json'
    row_path = PRIVATE / 'task150-la-business-pages-20261209/registry-rows.private.json'
    output_path = row_path.parent / 'matcher-candidates.private.json'
    if output_path.exists():
        raise SystemExit('EXISTING_PRIVATE_REPLAY_NOT_OVERWRITTEN')
    target_bytes = target_path.read_bytes(); row_bytes = row_path.read_bytes()
    targets = json.loads(target_bytes)['rows'][0]['identity_targets']['targets']
    registry_rows = json.loads(row_bytes)
    pages, merged, account_refs = [], [], {}
    for name in ('task150-la-business-cohort-20261209', 'task150-la-business-pages-20261209'):
        folder = PRIVATE / name
        for entry in json.loads((folder / 'manifest.json').read_text()):
            if entry.get('kind') != 'REGISTRY_COMMERCIAL_ADDRESS_BATCH':
                continue
            raw = (folder / entry['rawFile']).read_bytes()
            assert entry['status'] == 200 and digest(raw) == entry['rawHash'] and len(raw) == entry['bytes']
            rows = json.loads(raw)
            assert isinstance(rows, list)
            reference = {key: entry[key] for key in ('url', 'observedAt', 'rawHash', 'rawFile')}
            reference.update(rawDirectory=str(folder.relative_to(ROOT)), rowCount=len(rows))
            pages.append(reference); merged.extend(rows)
            for index, row in enumerate(rows):
                assert row['location_account'] not in account_refs
                account_refs[row['location_account']] = {**reference, 'jsonArrayIndex': index}
    assert [page['rowCount'] for page in pages] == [1000, 478]
    assert registry_rows == merged and len(registry_rows) == 1478 and len(targets) == 17
    accounts = [row['location_account'] for row in registry_rows]
    assert all(left < right for left, right in zip(accounts, accounts[1:]))
    metadata_dir = PRIVATE / 'task150-la-business-registry-20261209'
    metadata_entry = next(entry for entry in json.loads((metadata_dir / 'manifest.json').read_text())
                          if 'METADATA' in entry.get('kind', '').upper())
    metadata_raw = (metadata_dir / metadata_entry['rawFile']).read_bytes()
    assert digest(metadata_raw) == metadata_entry['rawHash']
    metadata = json.loads(metadata_raw)
    fields = {column['fieldName'] for column in metadata['columns']}
    assert metadata['licenseId'] == 'CC0_10' and 'naics' in fields and 'primary_naics' not in fields
    assert not any('phone' in field.lower() or 'email' in field.lower() for field in fields)
    attempts, summaries = [], []
    for target in targets:
        result = review_registry_candidates(target, registry_rows, date(2026, 12, 9))
        for candidate in result['candidates'] + result['rejectedCandidates']:
            candidate['sourceEvidence'] = account_refs[candidate['sourceRecordId']]
        attempts.append({'leadId': target['leadId'], 'targetRecordId': target['recordId'],
                         'targetPermitNumber': target['permitNumber'], 'targetAddress': target['address'],
                         'targetUnit': target['unit'], 'targetCity': target['city'],
                         'targetPostalCode': target['postalCode'], 'sourceDataset': '6rrh-rzua',
                         'sourceCohortComplete': True, 'sourcePages': pages, **result})
        summaries.append({'leadId': target['leadId'], 'outcome': result['outcome'],
                          'candidateCount': result['candidateCount'],
                          'exactLocationCount': sum(c['locationMatch'] == 'EXACT' for c in result['candidates']),
                          'ambiguousLocationCount': sum(c['locationMatch'] == 'AMBIGUOUS' for c in result['candidates']),
                          'rejectionCounts': result['rejectionCounts']})
    private_result = {'mode': 'COMPLETE_CAPTURED_COHORT_OFFLINE_REPLAY', 'asOf': '2026-12-09',
                      'sourceDataset': '6rrh-rzua', 'sourceLicenseId': 'CC0_10',
                      'targetInputHash': digest(target_bytes), 'registryInputHash': digest(row_bytes),
                      'sourceCohortComplete': True, 'sourceRows': 1478,
                      'sourceMetadataHash': metadata_entry['rawHash'], 'sourcePages': pages,
                      'contactsCreated': 0, 'currentTenant': 'UNKNOWN', 'identity': 'UNKNOWN', 'buyer': 'UNKNOWN',
                      'httpRequests': 0, 'cloudWrites': 0, 'attempts': attempts}
    with os.fdopen(os.open(output_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        json.dump(private_result, handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    summary = {'status': 'IN_REVIEW', 'mode': private_result['mode'],
               'verifiedAt': datetime.now(timezone.utc).isoformat(), 'asOf': '2026-12-09',
               'sourceCohortComplete': True, 'sourceRows': 1478, 'sourcePageRows': [1000, 478],
               'targets': len(targets), 'sourceAttempts': len(attempts),
               'outcomeCounts': dict(Counter(item['outcome'] for item in summaries)),
               'candidateRowsAcrossTargets': sum(item['candidateCount'] for item in summaries),
               'uniqueCandidateAccounts': len({candidate['sourceRecordId'] for attempt in attempts for candidate in attempt['candidates']}),
               'ambiguousUnitCandidateRows': sum('UNIT_MISSING_ON_ONE_SIDE' in c['cautions'] for a in attempts for c in a['candidates']),
               'earlierRegistrationCandidateRows': sum('REGISTRATION_PREDATES_APPLICATION' in c['cautions'] for a in attempts for c in a['candidates']),
               'sourceRecordIdsBusinessAndDbaPrivateOnly': True,
               'sourceContainsPhoneOrEmailFields': False, 'contactsCreated': 0,
               'currentTenant': 'UNKNOWN', 'identity': 'UNKNOWN', 'buyer': 'UNKNOWN',
               'canBind': False, 'httpRequests': 0, 'cloudWrites': 0,
               'perLead': summaries,
               'privateResult': str(output_path.relative_to(ROOT)),
               'privateResultHash': digest(output_path.read_bytes()),
               'inputHashes': {'targets': digest(target_bytes), 'rows': digest(row_bytes), 'metadata': metadata_entry['rawHash']}}
    Path(str(PREFIX) + '.json').write_text(json.dumps(summary, indent=2) + '\n')
    print(json.dumps({key: summary[key] for key in ('status', 'sourceRows', 'targets', 'sourceAttempts',
                                                   'outcomeCounts', 'candidateRowsAcrossTargets',
                                                   'uniqueCandidateAccounts', 'contactsCreated', 'httpRequests', 'cloudWrites')}))


if __name__ == '__main__':
    main()
