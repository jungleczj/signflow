"""Offline provenance/PII verification of fixed-license candidates."""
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
BASE = ROOT/'.scratch/discovery-task-150/nola-license-three-20261211'
PRIVATE = ROOT/'private/discovery-contact-review-20261205/task150-nola-license-three-20261211'
OLD = ROOT/'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209'
sys.path.insert(0, str(ROOT/'scripts/contacts'))
from nola_license_fields import parse_nola_license

result = json.loads((PRIVATE/'result.private.json').read_bytes())
requests = json.loads((PRIVATE/'requests.private.json').read_bytes())
assert len(requests) == 3 and all(x['state'] == 'RESPONSE' and x['status'] == 200 for x in requests)
assert [x['kind'] for x in requests] == ['ROBOTS','EXACT_ADDRESS','PUBLISHED_STREET_FIELDS']
assert all(x['bodyComplete'] and 'sha256:'+sha256((PRIVATE/x['bodyFile']).read_bytes()).hexdigest() == x['rawHash'] for x in requests)
for entry in requests[1:]:
    assert json.loads((PRIVATE/entry['bodyFile']).read_bytes()) == []
old_entry = next(x for x in json.loads((OLD/'requests.json').read_bytes()) if x['label']=='business-identity-records')
old_body = (OLD/old_entry['body_file']).read_bytes()
assert sha256(old_body).hexdigest() == old_entry['sha256']
old_rows = json.loads(old_body)
all_values, phones, contact_count = [], set(), 0
target_checks = []
for target in result['targets']:
    checks = []
    for original, parsed in zip(target.get('originalRows', []), target['licenseRows']):
        assert {k:v for k,v in parsed.items() if k != 'provenance'} == parse_nola_license(
            original, target_address=target['address'], target_unit=target['unit'])
        assert parsed['currentRenovationTenant'] == parsed['buyerAuthority'] == parsed['reachability'] == parsed['supplierSelection'] == 'UNKNOWN'
        assert parsed['confidenceCalculated'] is False
        matches = [i for i, row in enumerate(old_rows) if row == original]
        assert len(matches) == 1
        parsed['provenance'] = {**target['originalProvenance'], 'rowSelector': f'$[{matches[0]}]',
                                'sourceRecordId': parsed['sourceRecordId'],
                                'independenceKey': 'city-of-new-orleans-official-license'}
        for field in ('businessname','ownername','phonenumber'):
            if isinstance(original.get(field),str) and original[field]:
                all_values.append(original[field])
        for contact in parsed['contactCandidates']:
            assert contact['publicationStatus'] == 'CANDIDATE_NOT_VERIFIED'
            assert contact['whatsappStatus'] == contact['linkedinStatus'] == 'NOT_RUN'
            assert contact['contactValue'] == original['phonenumber']
            phones.add(re.sub(r'\D','',contact['contactValue'])); contact_count += 1
        checks.append({'rowSelector': parsed['provenance']['rowSelector'],
                       'sourceHash': target['originalProvenance']['rawHash'], 'sourceObservationPreserved': True})
    target_checks.append({'recordId':target['recordId'], 'rows':len(target['licenseRows']), 'rowProofs':checks,
                          'unselectedFields': [f for f,v in target['fieldAvailability'].items() if v != 'SELECTED']})
assert contact_count == 3
with open(PRIVATE/'result.private.json', 'w') as handle:
    json.dump(result,handle,indent=2);handle.write('\n')
for path in PRIVATE.iterdir():
    if path.is_file():
        path.chmod(0o600)

checks = []
for label, pattern in (('targeted','test_nola_license_fields.py'), ('contacts','test_*.py')):
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    run=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,
                       env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    log=Path(str(BASE)+'.'+label+'.txt');log.write_text(run.stdout+run.stderr)
    checks.append({'command':command,'exitCode':run.returncode,'log':str(log.relative_to(ROOT))})
sources=[]
for name in ('nola_license_fields.py','test_nola_license_fields.py'):
    path=ROOT/'scripts/contacts'/name;text=path.read_text();ast.parse(text)
    assert text.endswith('\n') and all(line.rstrip()==line for line in text.splitlines())
    sources.append({'path':str(path.relative_to(ROOT)),'hash':'sha256:'+sha256(path.read_bytes()).hexdigest()})
safe_files=[ROOT/'scripts/contacts'/name for name in ('nola_license_fields.py','test_nola_license_fields.py')]
safe_files+=list((ROOT/'.scratch/discovery-task-150').glob('nola-license-three-20261211.*'))
assert all(not any(v in path.read_text() for v in all_values)for path in safe_files if path.is_file())
proof={'evidenceLabel':'OBSERVED / fixed official-license lookup and local tests',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'requests':3,'requestLimit':5,
       'savedResponseHash':'sha256:'+sha256(old_body).hexdigest(),'savedResponseRows':4,
       'businessPhoneFields':contact_count,'uniquePhoneValues':len(phones),'targetChecks':target_checks,
       'checks':checks,'sourceHashes':sources,'privateValuesInSourceOrSafeEvidence':False,
       'rowsBoundToOriginalResponseSelectors':True,'allPhoneCandidatesStillUnverified':True,
       'currentRenovationTenant':'UNKNOWN','whatsapp':'NOT_RUN','linkedin':'NOT_RUN',
       'externalIndependentComparison':'NOT_RUN','databaseCalls':0,'gitCalls':0,'networkCallsByThisVerifier':0,
       'contactsPublished':0,'oneStopAttachmentStatus':'NOT_RUN_INCOMPLETE_DOCUMENT'}
Path(str(BASE)+'.verification.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'targetedExit':checks[0]['exitCode'],'contactsExit':checks[1]['exitCode'],
                  'businessPhoneFields':contact_count,'uniquePhoneValues':len(phones),'rows':4,
                  'requests':3,'publishedContacts':0,'privateValueLeaks':0},sort_keys=True))
