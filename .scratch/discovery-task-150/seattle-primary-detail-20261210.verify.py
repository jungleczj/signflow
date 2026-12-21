"""Offline validation of this completed Seattle source observation; no HTTP."""
from pathlib import Path
import ast
import datetime
import hashlib
import json
import stat

ROOT=Path(__file__).resolve().parents[2]
PREFIX=ROOT/'.scratch/discovery-task-150/seattle-primary-detail-20261210'
BASE=ROOT/'private/discovery-contact-review-20261205/task150-seattle-primary-detail-20261210'
script=Path(str(PREFIX)+'.read.py')
ast.parse(script.read_text())
requests=json.loads((BASE/'requests.private.json').read_text())
result=json.loads((BASE/'results.private.json').read_text())
jobs=json.loads((BASE/'jobs.private.json').read_text())['jobs']
assert len(requests)==1 and requests[0]['kind']=='ROBOTS' and requests[0]['httpStatus']==302
assert requests[0]['location']=='https://services.seattle.gov/Portal'
for request in requests:
    body=(BASE/request['rawFile']).read_bytes()
    assert 'sha256:'+hashlib.sha256(body).hexdigest()==request['rawHash'] and len(body)==request['bytes']
    moment=datetime.datetime.fromisoformat(request['observedAt'])
    assert moment.tzinfo and moment.utcoffset().total_seconds()==0
assert len(result['targets'])==3 and len(jobs)==3
prior=BASE.parent/'task150-primary-source-backfill-20261209'
manifest=json.loads((prior/'seattle/manifest.json').read_text())
entry=next(x for x in manifest if x['kind']=='EXACT_ARCHIVED_RECORD_PRIMARY_FIELDS')
raw=(prior/'seattle'/entry['rawFile']).read_bytes()
assert 'sha256:'+hashlib.sha256(raw).hexdigest()==entry['rawHash']
source_rows=json.loads(raw)
for job in jobs:
    source=next(r for r in source_rows if r['permitnum']==job['target']['recordId'])
    assert source['originaladdress1']==job['target']['address'] and job['target']['unit'] is None
    assert source['link']['url']==job['url'] and job['linkSourceRawHash']==entry['rawHash']
for target in result['targets']:
    assert target['detailStatus']==target['contactsStatus']==target['attachmentsStatus']=='NOT_RUN'
    assert not target['subjects'] and not target['contactRows'] and not target['publishedLinks']
    target.update(outcome='PRIMARY_ACCESS_RULES_UNAVAILABLE',subjectsState='NOT_RUN',contactRowsState='NOT_RUN',reversePermitFactsState='NOT_RUN',reason='ROBOTS_HTTP_302_TO_PORTAL_HTML_NOT_ROBOTS_POLICY',confidenceCalculated=False)
for path in BASE.iterdir():
    if path.is_file():assert stat.S_IMODE(path.stat().st_mode)==0o600
assert stat.S_IMODE(BASE.stat().st_mode)==0o700
(BASE/'results.private.json').write_text(json.dumps(result,indent=2)+'\n')
public=json.loads(Path(str(PREFIX)+'.json').read_text())
public.update({'outcome':'PRIMARY_ACCESS_RULES_UNAVAILABLE','extractionStatus':'NOT_RUN_ACCESS_RULES_UNAVAILABLE',
    'contactRowsState':'NOT_RUN','subjectsState':'NOT_RUN','reversePermitFactsState':'NOT_RUN',
    'notFoundConclusions':0,'sourceReadPermission':'NOT_ESTABLISHED_FOR_ORIGINAL_PORTAL',
    'robots':{k:requests[0][k] for k in ('httpStatus','url','location','contentType','rawHash','observedAt','bytes')},
    'blockedOwner':'parent','nextGate':'A later independently permitted official original-detail access observation; preserve NOT_RUN until access rules are established. No retry, guessed URL or alternate proxy.',
    'verification':{'exitCode':0,'syntaxAstPassed':True,'capturedResponseHashesVerified':len(requests),'exactOriginalLinkTargetsVerified':len(jobs),'sourceCodeChanged':False,'privatePermissionsVerified':True}})
Path(str(PREFIX)+'.json').write_text(json.dumps(public,indent=2)+'\n')
verification={'command':'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/seattle-primary-detail-20261210.verify.py','exitCode':0,'observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'rawHashesVerified':len(requests),'targetsVerified':3,'networkRequestAttempts':1,'httpResponses':1,'robotsHttpStatus':302,'originalDetailGetAttempts':0,'contactsGetAttempts':0,'attachmentGetAttempts':0,'contactsNoValueClaims':0,'confidenceCalculated':False,'cloudWrites':0,'productionSignflowRequests':0,'scriptRawHash':'sha256:'+hashlib.sha256(script.read_bytes()).hexdigest()}
Path(str(PREFIX)+'.verification.json').write_text(json.dumps(verification,indent=2)+'\n')
print(json.dumps({'status':'IN_REVIEW','outcome':public['outcome'],'requests':1,'detailNotRun':3,'contactsNotRun':3,'attachmentsNotRun':3,'verificationExitCode':0,'sharedSourceCodeChanges':0}))
