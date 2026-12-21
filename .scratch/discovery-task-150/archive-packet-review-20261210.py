"""Read-only review proof; no real record/contact values in saved output.

Only this evidence family is written. Existing unittest helpers create their
ordinary disposable synthetic captures. Real captures are never written.
"""
from datetime import date, datetime, timezone
from hashlib import sha256
import inspect
import json
import os
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/archive-packet-review-20261210'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))

from discovery_archive_packet import build_packet
from fixed_source_scan import ScanError
from run_discovery import REVIEWERS
from seattle_storefront import review_storefront_application as seattle
from raleigh_storefront import review_storefront_application as raleigh
from test_discovery_archive_packet import ArchivePacketTest, row


def digest(value):
    return 'sha256:' + sha256(value).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode()


def source_hashes():
    return {name: digest((ROOT / 'scripts/contacts' / name).read_bytes()) for name in
            ('discovery_archive_packet.py', 'test_discovery_archive_packet.py', 'new_orleans_storefront.py')}


before = source_hashes()
case = ArchivePacketTest()
case.setUp()
try:
    # The marker is deliberately synthetic. It must remain verbatim private
    # evidence and must never enter a candidate/public summary.
    marker = 'FixturePrivateMarker 212-555-0140 fixture@example.invalid'
    original = {**row(), 'descr': row()['descr'] + ' POC: ' + marker}
    case.capture(pages=[[original]])
    packet = case.build()
    assert packet['records'][0]['rawPayload'] == original, 'PRIVATE_RAW_ROW_CHANGED'
    assert marker in packet['records'][0]['mappedFields']['source_scope'], 'PRIVATE_SCOPE_NOT_PRESERVED'
    assert marker not in json.dumps(packet['candidates']), 'PRIVATE_SCOPE_PROJECTED_TO_CANDIDATE'
    assert packet['candidates'][0]['facts']['sourcedBusinessName'] is None, 'PERSON_INFERRED_AS_BUSINESS'
    assert packet['candidates'][0]['facts']['publicScope'] == (
        'Commercial renovation or conversion to a new customer-facing storefront use.'), 'PUBLIC_SCOPE_NOT_RULE_TEMPLATE'
    synthetic = {'rawRowPreserved': True, 'mappedScopePrivateOnly': True,
                 'candidateProjectionContainsSyntheticPrivateMarker': False,
                 'businessNameNotInvented': True}
finally:
    case.doCleanups()

# Scope caveat for the later generic renderer: these are private source labels,
# not identity-validated/public-safe merchant names. Synthetic marker only.
brand_marker = 'FixturePrivateMarker 212-555-0140'
seattle_facts = seattle({'permitnum': '1234567-CN', 'permitclassmapped': 'Non-Residential',
                        'permittypemapped': 'Building', 'permittypedesc': 'Addition/Alteration',
                        'statuscurrent': 'Reviews In Process', 'applieddate': '2026-12-02T00:00:00.000',
                        'originaladdress1': '100 Fictional St',
                        'description': 'Construct alterations to convert vacant ground floor office to retail [' + brand_marker + '].'},
                       date(2026, 11, 10), date(2026, 12, 10))
raleigh_facts = raleigh({'permittypemapped': 'Building', 'permitclassmapped': 'Non-Residential',
                        'permitnum': 'BLDNR-000001-2026', 'statuscurrent': 'Submitted', 'coissueddate': None,
                        'applieddate': 1796169600000, 'originaladdress1': '100 Fictional St',
                        'description': brand_marker + ' - Interior completion of vacant shell restaurant.'},
                       date(2026, 11, 10), date(2026, 12, 10))
source_label_boundary = {'syntheticOnly': True,
                        'seattleSourceLabelCanContainContactLikeText': bool(seattle_facts and brand_marker in (seattle_facts.get('sourcedBusinessName') or '')),
                        'raleighSourceLabelCanContainContactLikeText': bool(raleigh_facts and brand_marker in (raleigh_facts.get('sourcedBusinessName') or '')),
                        'privatePacketDoesNotAuthorizePublicBusinessNameProjection': True}

snapshot = ROOT / '.scratch/discovery-task-150/source-config-final-20261210.json'
registry = json.loads(snapshot.read_bytes())['rows'][0]['registry']
manifest_path = next((ROOT / 'private/discovery-contact-review-20261205/task150-city-readiness-20261210').glob('*/manifest.json'))
manifest_bytes = manifest_path.read_bytes()
manifest = json.loads(manifest_bytes)
final = manifest[-1]
capture_before = {item['rawFile']: digest((manifest_path.parent / item['rawFile']).read_bytes()) for item in manifest}
facts_path = manifest_path.with_name('candidate-facts.json')
facts_present_before = facts_path.exists()
assert not facts_present_before, 'EXPECTED_HISTORICAL_MISSING_FACTS_INPUT_CHANGED'
since, through = date.fromisoformat(final['since']), date.fromisoformat(final['through'])
source = next(s for s in registry['sources'] if s['id'] == 335)
rule = source['configuration']['candidateRule']
id_field = source['configuration']['scanRecipe']['idField']
rows = json.loads((manifest_path.parent / final['rawFile']).read_bytes())
derived = [{'recordId': item[id_field], 'facts': facts} for item in rows
           if (facts := REVIEWERS[rule](item, since, through)) is not None]
assert len(rows) == 56 and len(derived) == 3, 'REAL_REPLAY_COUNTS_CHANGED'
assert all(d['facts']['sourcedBusinessName'] is None for d in derived), 'NOLA_BUSINESS_NAME_INFERENCE_CHANGED'
inputs = dict(capture_directory=manifest_path.parent, region_key=final['regionKey'],
              source_key=final['sourceKey'], source_id=335, source_version=final['sourceVersion'],
              manifest_hash=digest(manifest_bytes), since=since, through=through, mode='REVIEW')
try:
    build_packet(registry, **inputs)
    raise AssertionError('MISSING_FACTS_DEFAULT_DID_NOT_REJECT')
except ScanError as error:
    assert str(error) == 'PACKET_CAPTURE_FILE_REQUIRED', 'MISSING_FACTS_REJECTION_CHANGED'

explicit_recompute = {'available': 'facts_mode' in inspect.signature(build_packet).parameters}
if explicit_recompute['available']:
    packet = build_packet(registry, **inputs, facts_mode='RECOMPUTE_FROM_CAPTURE')
    assert len(packet['records']) == 56 and len(packet['candidates']) == 3, 'EXPLICIT_RECOMPUTE_COUNTS_CHANGED'
    assert packet['scan']['allPagesComplete'] is True, 'REAL_PAGE_COMPLETENESS_CHANGED'
    assert packet['publishable'] is False and packet['archiveCommitted'] is False, 'REAL_RECOMPUTE_SIDE_EFFECT_CLAIM'
    explicit_recompute.update(validated=True, origin=packet['input'].get('candidateFactsOrigin'),
                              records=56, candidates=3, allPagesComplete=True)
else:
    explicit_recompute['validated'] = False

assert not facts_path.exists(), 'REAL_CAPTURE_FACTS_FILE_WAS_WRITTEN'
assert manifest_path.read_bytes() == manifest_bytes, 'REAL_MANIFEST_WAS_CHANGED'
assert capture_before == {item['rawFile']: digest((manifest_path.parent / item['rawFile']).read_bytes()) for item in manifest}, 'REAL_CAPTURE_WAS_CHANGED'

command = [sys.executable, '-m', 'unittest', 'discover', '-s', 'scripts/contacts', '-p', 'test_discovery_archive_packet.py']
result = subprocess.run(command, cwd=ROOT, text=True, capture_output=True,
                        env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
Path(str(BASE) + '.tests.txt').write_text(result.stdout + result.stderr)
after = source_hashes()
report = {'evidenceLabel': 'OBSERVED / read-only current-file review',
          'reviewedAt': datetime.now(timezone.utc).isoformat(),
          'sourceHashes': after, 'sourceSnapshotStableDuringReview': before == after,
          'targetedTests': {'command': command, 'exitCode': result.returncode,
                            'log': str(Path(str(BASE) + '.tests.txt').relative_to(ROOT))},
          'syntheticPiiProjectionCheck': synthetic,
          'otherRuleSourceLabelBoundary': source_label_boundary,
          'newNolaCapture': {'manifestHash': digest(manifest_bytes), 'sourceId': 335,
                             'sourceVersion': final['sourceVersion'], 'since': since.isoformat(),
                             'throughExclusive': through.isoformat(), 'rows': 56, 'recomputedCandidates': 3,
                             'derivedFactsCanonicalHash': digest(canonical(derived)),
                             'originalCandidateFactsPresent': False,
                             'defaultMissingFactsRejected': True, 'originalCaptureUnchanged': True,
                             'explicitRecompute': explicit_recompute},
          'scope': {'networkRequests': 0, 'databaseCalls': 0, 'gitCalls': 0,
                    'realPacketFilesWritten': 0, 'sourcesActivated': 0, 'checkpointsAdvanced': 0}}
Path(str(BASE) + '.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'sourceSnapshotStable': before == after, 'targetedTestsExit': result.returncode,
                  'syntheticPiiProjection': 'PASS', 'realRows': 56, 'recomputedCandidates': 3,
                  'explicitRecomputeAvailable': explicit_recompute['available'],
                  'realCaptureUnchanged': True, 'networkRequests': 0, 'databaseCalls': 0}, sort_keys=True))
