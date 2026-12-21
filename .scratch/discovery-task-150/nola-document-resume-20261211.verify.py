"""Safe offline verification of terminal Range probe; no network or Git."""
from datetime import datetime,timezone
from hashlib import sha256
import ast
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'.scratch/discovery-task-150/nola-document-resume-20261211'
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-nola-document-resume-20261211'
OLD=ROOT/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
requests=json.loads((PRIVATE/'requests.private.json').read_bytes())
responses=json.loads((PRIVATE/'responses.private.json').read_bytes())
result=json.loads((PRIVATE/'result.private.json').read_bytes())
assert len(requests)==len(responses)==2
assert requests[0]['status']==404 and requests[1]['status']==200
assert requests[1]['requestRange']=='bytes=0-65535'
assert requests[1]['bodyComplete']is False and requests[1]['errorType']=='ClientReadLimit'
assert requests[1]['bytes']==65_537
assert result['reason']=='RANGE_UNSUPPORTED_HTTP_200' and result['rawProofReady']is False
assert 'documentHash'not in result and 'documentFile'not in result
assert result['requests']==2 and result['receivedBytes']==66_782
assert result['elapsedSeconds']<90
assert len(result['chunks'])==0
for response in responses:
    path=PRIVATE/response['bodyFile'];body=path.read_bytes()
    assert 'sha256:'+sha256(body).hexdigest()==response['storedBodyHash']
    assert path.stat().st_mode&0o777==0o600
assert responses[1]['responseBodyHash']is None
assert responses[1]['partialBodyHash']==responses[1]['storedBodyHash']
old=next(c for c in json.loads((OLD/'captures.private.json').read_bytes())if c['kind']=='ATTACHMENT')
old_prefix=(OLD/old['bodyFile']).read_bytes()
assert len(old_prefix)==4_000_001 and 'sha256:'+sha256(old_prefix).hexdigest()==old['storedBodyHash']
new_prefix=(PRIVATE/responses[1]['bodyFile']).read_bytes()
prefix_match=new_prefix==old_prefix[:len(new_prefix)]
checks=[]
for label,pattern in(('targeted','test_public_document_fetch.py'),('contacts','test_*.py')):
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    run=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,
                       env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    log=Path(str(BASE)+'.'+label+'.txt');log.write_text(run.stdout+run.stderr)
    checks.append({'command':command,'exitCode':run.returncode,'log':str(log.relative_to(ROOT))})
sources=[]
for name in('public_document_fetch.py','test_public_document_fetch.py'):
    path=ROOT/'scripts/contacts'/name;text=path.read_text();ast.parse(text)
    assert text.endswith('\n')and all(line.rstrip()==line for line in text.splitlines())
    sources.append({'path':str(path.relative_to(ROOT)),'hash':'sha256:'+sha256(path.read_bytes()).hexdigest()})
private_url=json.loads((PRIVATE/'input.private.json').read_bytes())['url']
query=__import__('urllib.parse',fromlist=['urlsplit']).urlsplit(private_url).query
for path in [ROOT/'scripts/contacts'/name for name in('public_document_fetch.py','test_public_document_fetch.py')]+list((ROOT/'.scratch/discovery-task-150').glob('nola-document-resume-20261211.*')):
    if path.is_file():
        assert private_url not in path.read_text() and query not in path.read_text()
proof={'evidenceLabel':'OBSERVED / single terminal public Range strategy',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'requests':2,'rangeResponses':1,
       'statuses':[404,200],'reason':'RANGE_UNSUPPORTED_HTTP_200','receivedBytes':66_782,
       'elapsedSeconds':result['elapsedSeconds'],'validatedChunks':0,'documentHashPresent':False,
       'rawProofReady':False,'newPrefixMatchesOldPrefix':prefix_match,'oldPrefixUnchanged':True,
       'prefixIsTrustedCache':False,'prefixHash':responses[1]['partialBodyHash'],
       'fullPdfAvailable':False,'pdfRolePhoneEmailExtraction':'NOT_RUN_NO_COMPLETE_VALIDATED_DOCUMENT',
       'checks':checks,'sourceHashes':sources,'privateDocumentUrlInOwnedSourceOrSafeEvidence':False,
       'captureMode0600':True,'privateDirectory0700':PRIVATE.stat().st_mode&0o777==0o700,
       'networkCallsByVerifier':0,'priorJobRestarted':False,'databaseCalls':0,'gitCalls':0,
       'paidCalls':0,'outreach':0,'archiveCommitted':False,'contactsPublished':0}
Path(str(BASE)+'.verification.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'targetedExit':checks[0]['exitCode'],'contactsExit':checks[1]['exitCode'],
                  'requests':2,'rangeResponses':1,'rangeUnsupported':True,'rawProofReady':False,
                  'oldPrefixUnchanged':True,'newPrefixMatchesOldPrefix':prefix_match}))
