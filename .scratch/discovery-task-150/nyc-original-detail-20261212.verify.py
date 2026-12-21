"""Offline safe evidence verification for the bounded lead40 official route review."""
from datetime import datetime,timezone
from hashlib import sha256
from html.parser import HTMLParser
import json,os
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'private/discovery-contact-review-20261205/nyc-original-detail-20261212'
LIVE=ROOT/'private/discovery-contact-review-20261205/nyc-live-primary-20261211'
OUT=ROOT/'.scratch/discovery-task-150/nyc-original-detail-20261212.json'
def digest(data):return 'sha256:'+sha256(data).hexdigest()
def read(path):return json.loads(path.read_bytes())
manifest_path=LIVE/'lead40.manifest.private.json';manifest=read(manifest_path);binding=manifest['binding']
assert binding['leadId']==40 and binding['sourceId']==345 and binding['sourceVersion']==4
assert binding['renovationRecordId']==binding['parentRecord']['id']==141
source=next(s for s in manifest['registry']['sources'] if s['id']==345 and s['version']==4)
assert source['permission']=='PUBLIC_READ' and source['status']=='VERIFIED'
actual_path=ROOT/'.scratch/discovery-task-150/nyc-live-primary-20261211.actual.json';actual=read(actual_path)
original=next(x for x in actual['originals'] if x['leadId']==40)
assert original['rawRecordId']==157 and original['parentRecordId']=='141' and original['subjects']==3
assert original['hashValid'] and original['contacts']==0 and original['confidenceCalculated'] is False
assert all(original[k]=='NOT_RUN' for k in ('detailsStatus','contactsStatus','attachmentsStatus'))
original_body=LIVE/'lead40-read'/ (original['rawHash'][7:]+'.response')
assert digest(original_body.read_bytes())==original['rawHash']
rows=read(original_body)
assert len(rows)==1 and rows[0]['job_filing_number']==binding['parentRecord']['recordId']
directory=ROOT/'private/discovery-contact-review-20261205/task150-nyc-policy/dob-official-dataset-directory.response'
directory_bytes=directory.read_bytes()
assert digest(directory_bytes)=='sha256:cf99ef73866ff9b5aa7b88ebb0b3c18902bc1034af0aa8fce8179950d9f67714'
assert b'http://www.nyc.gov/dobnow' in directory_bytes
items=read(BASE/'requests.private.json')
assert len(items)==5 and len(items)<=8
responses=[i for i in items if 'status' in i]
assert len(responses)==4
for item in responses:
    path=BASE/item['file'];body=path.read_bytes()
    assert digest(body)==item['storedHash']==item['rawHash'] and item['rawProofReady'] and not item['redacted']
    assert path.stat().st_mode&0o777==0o600
assert responses[0]['url']=='https://www.nyc.gov/robots.txt' and responses[0]['status']==200
assert responses[1]['url']=='https://www.nyc.gov/dobnow' and responses[1]['status']==301
assert responses[1]['location']==responses[2]['url']
assert responses[2]['url']=='https://www.nyc.gov/assets/buildings/redirects/dobnow.html' and responses[2]['status']==200
redirect_bytes=(BASE/responses[2]['file']).read_bytes()
assert b'https://a810-dobnow.nyc.gov/publish' in redirect_bytes
assert responses[-1]['url']=='https://a810-dobnow.nyc.gov/robots.txt' and responses[-1]['status']==403
assert not any(i['url']=='https://a810-dobnow.nyc.gov/publish' for i in items)
assert BASE.stat().st_mode&0o777==0o700
private_proof={'leadId':40,'sourceId':345,'sourceVersion':4,'parentRecordId':141,
               'archivedOriginalRecordId':157,'archivedOriginalHash':original['rawHash'],
               'sourceManifestHash':digest(manifest_path.read_bytes()),'actualArchiveEvidenceHash':digest(actual_path.read_bytes()),
               'applicationRecordIdHash':digest(binding['parentRecord']['recordId'].encode()),
               'addressNeedleHash':digest(binding['addressNeedle'].encode()),
               'unitNeedleHash':digest(binding['unitNeedle'].encode()) if binding['unitNeedle'] is not None else None,
               'relationshipVerified':'EXACT_EXISTING_ORIGINAL_ROW_AND_PRIVATE_MANIFEST',
               'currentReviewTargetJobSubmitted':False}
private_path=BASE/'binding-proof.private.json';body=(json.dumps(private_proof,indent=2)+'\n').encode()
if private_path.exists():assert private_path.read_bytes()==body
else:
    with os.fdopen(os.open(private_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(body)
report={'evidenceLabel':'OBSERVED / bounded official published path review; stopped at robots HTTP403',
        'verifiedAt':datetime.now(timezone.utc).isoformat(),'leadId':40,'sourceId':345,'sourceVersion':4,'parentRecordId':141,
        'archivedPrimaryFields':{'alreadyArchived':True,'rawRecordId':157,'rawHash':original['rawHash'],
            'subjects':3,'contactsIn23FieldCapture':0,'confidenceCalculated':False,
            'proof':'.scratch/discovery-task-150/nyc-live-primary-20261211.actual.json'},
        'requestBudget':8,'requestAttempts':5,'httpResponses':4,'beforeHttpSandboxFailures':1,
        'officialPublishedRoute':[{'origin':'CACHED_OFFICIAL_DOB_DIRECTORY','url':'https://www.nyc.gov/site/buildings/dob/building-applications-permits.page',
            'observedAt':'2026-12-06T14:38:44.733043+00:00','rawHash':digest(directory_bytes),
            'publishedHref':'http://www.nyc.gov/dobnow','reviewScheme':'HTTPS'},
            *[{k:i[k] for k in ('url','status','observedAt','rawHash','bytes','contentType')}
              |({'location':i['location']} if 'location' in i else {}) for i in responses]],
        'publicPortalUrl':'https://a810-dobnow.nyc.gov/publish','portalLinkEvidence':'HTML_META_REFRESH_EXPLICIT_OFFICIAL_REDIRECT',
        'portalUrlRequested':False,'originalJobQuerySubmitted':False,
        'routeOutcome':'NOT_ALLOWED','blocker':'OFFICIAL_PUBLIC_PORTAL_ROBOTS_HTTP403',
        'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN',
        'surfaceBlockReason':'Portal robots preflight was denied before any lead-specific detail/Contacts/attachment request.',
        'newOriginalContactsExtracted':0,'originalContactAbsenceClaimed':False,
        'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN',
        'externalLookupRun':False,'aiRun':False,'paidCalls':0,'cloudWrites':0,'gitWrites':0,'outreachWrites':0,
        'runtimeSourceChanges':0,'newSourceVersions':0,'sharedFilesChanged':0,
        'privateDirectory':str(BASE.relative_to(ROOT)),'bindingProofHash':digest(body),
        'commands':[{'command':'python3 .scratch/discovery-task-150/nyc-original-detail-20261212.fetch.py <official URL>',
                     'processExitCode':0,'fetchOutcome':'HTTP403_STOP_RECORDED'},
                    {'command':'python3 .scratch/discovery-task-150/nyc-original-detail-20261212.verify.py','processExitCode':0}],
        'nextAction':{'owner':'root','action':'Retain immutable archive and this blocked official route. Resume only when this normal public route is permitted; do not retry/alternate around the observed403.',
                      'releaseCondition':'Allowed official portal robots and documented public exact job/detail/attachment path with permission and record/site/unit proof.'},
        'limitations':['The live portal publish page itself was not requested after robots403.',
            'The archived API role/name fields remain valid; this review does not undo or repeat their completed archive.',
            'No cross-system BIS job equivalence or other building/unit contact was inferred.',
            'Absence of a phone/email in fixed23fields does not prove absence in unread original surfaces.']}
OUT.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('leadId','requestAttempts','httpResponses','routeOutcome','blocker','detailsStatus','contactsStatus','attachmentsStatus','originalContactAbsenceClaimed','cloudWrites')}))
