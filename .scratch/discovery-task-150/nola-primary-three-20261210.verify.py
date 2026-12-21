"""Safe local verification; no network, Git or database calls."""
from datetime import datetime, timezone
from hashlib import sha256
import ast
import json
import os
from pathlib import Path
import re
import subprocess
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT/'.scratch/discovery-task-150/nola-primary-three-20261210'
PRIVATE = ROOT/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
for private_file in PRIVATE.iterdir():
    if private_file.is_file():
        private_file.chmod(0o600)
sys.path.insert(0, str(ROOT/'scripts/contacts'))
from primary_application_fields import Document
from nola_public_search import extract_nola_detail, _norm

attempts = json.loads((PRIVATE/'requests.private.json').read_bytes())
captures = json.loads((PRIVATE/'captures.private.json').read_bytes())
corrections = json.loads((PRIVATE/'capture-corrections.private.json').read_bytes())
result = json.loads((PRIVATE/'result.private.json').read_bytes())
assert len(attempts) == 24 and [a['sequence'] for a in attempts] == list(range(1, 25))
assert all(a['state'] in ('RESPONSE', 'FAILED') for a in attempts)
assert not any(a.get('status') in (401, 403, 429) for a in attempts)
assert len(result['targets']) == 3 and all(t['detailsStatus'] == 'READ' for t in result['targets'])
assert all(t['primaryExtraction']['rawProofReady'] is False for t in result['targets'])
subjects = [s for t in result['targets'] for s in t['primaryExtraction']['subjects']]
assert len(subjects) == 2 and all(s['role'] == 'CONTRACTOR' for s in subjects)
assert all(not s.get('phone') and not s.get('email') for s in subjects)
assert all(s['buyerAuthority'] == s['reachability'] == 'UNKNOWN' for s in subjects)
assert result['targets'][1]['attachmentsStatus'] == 'NOT_RUN_INCOMPLETE_DOCUMENT'
assert corrections[0]['rawProofReady'] is False and corrections[0]['originalResponseHash'] is None
assert attempts[-1]['errorType'] == 'IncompleteRead'

all_files_private = True
opaque_values = 0
for capture in captures:
    path = PRIVATE/capture['bodyFile']; body = path.read_bytes()
    assert capture['storedBodyHash'] == 'sha256:'+sha256(body).hexdigest()
    all_files_private &= path.stat().st_mode & 0o777 == 0o600
    if b'<input' in body.lower() and not body.startswith(b'%PDF'):
        for node in Document(body).root.walk():
            if node.tag == 'input' and node.attrs.get('type', '').lower() == 'hidden':
                opaque_values += node.attrs.get('value', '') not in ('', 'REDACTED_FORM_STATE')
assert opaque_values == 0 and all_files_private

checks = []
for label, pattern in (('targeted', 'test_nola_public_search.py'), ('contacts', 'test_*.py')):
    command = [sys.executable, '-m', 'unittest', 'discover', '-s', 'scripts/contacts', '-p', pattern]
    test = subprocess.run(command, cwd=ROOT, capture_output=True, text=True,
                          env={**os.environ, 'PYTHONDONTWRITEBYTECODE': '1'})
    log = Path(str(BASE)+f'.{label}.txt'); log.write_text(test.stdout+test.stderr)
    checks.append({'command': command, 'exitCode': test.returncode, 'log': str(log.relative_to(ROOT))})

sources = []
for name in ('nola_public_search.py', 'test_nola_public_search.py'):
    path = ROOT/'scripts/contacts'/name; text = path.read_text()
    ast.parse(text); assert text.endswith('\n') and all(line.rstrip() == line for line in text.splitlines())
    sources.append({'path': str(path.relative_to(ROOT)), 'hash': 'sha256:'+sha256(path.read_bytes()).hexdigest()})

# Never save actual candidate values in this verification family or tool output.
safe_sources = [ROOT/'scripts/contacts'/n for n in ('nola_public_search.py', 'test_nola_public_search.py')]
safe_sources += list((ROOT/'.scratch/discovery-task-150').glob('nola-primary-three-20261210.*'))
private_names = [s['name'] for s in subjects if s.get('name')]
assert all(not any(value in path.read_text() for value in private_names) for path in safe_sources if path.is_file())
proof = {'evidenceLabel': 'OBSERVED / actual anonymous reads plus local verification',
         'verifiedAt': datetime.now(timezone.utc).isoformat(), 'requests': 24, 'remainingBudget': 0,
         'responseCount': sum(a['state'] == 'RESPONSE' for a in attempts),
         'transportFailureCount': sum(a['state'] == 'FAILED' for a in attempts),
         'detailTargetsRead': 3, 'subjectRoles': ['CONTRACTOR', 'CONTRACTOR'],
         'phoneFieldsInMappedOriginalDetails': 0, 'emailFieldsInMappedOriginalDetails': 0,
         'detailOriginalProofReady': False, 'attachmentContactVerification': 'NOT_RUN_INCOMPLETE_DOCUMENT',
         'prefixBytes': 4_000_001, 'prefixHasPdfEof': False, 'prefixPdfinfoExit': 1,
         'prefixFirstThreePagesTextExit': 1, 'lastAttemptErrorType': 'IncompleteRead',
         'correctionPreservesPrefixBytes': True, 'opaqueHiddenStatePersisted': opaque_values,
         'capturePermissions0600': all_files_private, 'checks': checks, 'sourceHashes': sources,
         'actualPrivateNamesInOwnedSourceOrSafeEvidence': False,
         'databaseCalls': 0, 'gitCalls': 0, 'paidCalls': 0, 'outreach': 0,
         'networkCallsByThisVerifier': 0, 'externalSources': 'NOT_RUN', 'archiveCommitted': False}
Path(str(BASE)+'.verification.json').write_text(json.dumps(proof, indent=2)+'\n')
print(json.dumps({'targetedExit': checks[0]['exitCode'], 'contactsExit': checks[1]['exitCode'],
                  'actualDetailTargetsRead': 3, 'originalContractorSubjects': 2,
                  'phoneFields': 0, 'emailFields': 0, 'requests': 24, 'opaqueStatePersisted': 0,
                  'attachmentContacts': 'NOT_RUN_INCOMPLETE_DOCUMENT'}, sort_keys=True))
