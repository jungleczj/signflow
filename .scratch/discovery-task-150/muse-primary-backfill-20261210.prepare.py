"""Offline Muse primary-contact planning; no SQL execution, network or PII logs."""
import base64
import csv
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document, extract_application_fields, RULE
from primary_backfill import normalize

PRIVATE = ROOT / 'private/discovery-contact-review-20261205'
OUT = PRIVATE / 'task150-muse-primary-backfill-20261210'
PREFIX = Path(__file__).with_suffix('').with_name('muse-primary-backfill-20261210')
SOURCE = 'contact:tdlr-tenant'
APPLICATION = 'TABS2027003554'
LEAD = 'US:TX:AUSTIN:PR:13803182'
URL = 'https://www.tdlr.texas.gov/TABS/Projects/' + APPLICATION
rawpath = PRIVATE / 'muse-tabs.response'
raw = rawpath.read_bytes()
rawhash = 'sha256:' + sha256(raw).hexdigest()
assert rawhash == 'sha256:5bd0a46645377a138e529502672dcca84f2228ac33173d4fef2206caf81ecf02'
extracted = extract_application_fields(raw, page_url=URL, kind='TDLR_TABS')
assert [s['role'] for s in extracted['subjects']] == ['TENANT','PROPERTY_OWNER','APPLICANT','RAS','DESIGNER']
assert sum(bool(s['phone']) for s in extracted['subjects']) == 4
assert sum(bool(s['email']) for s in extracted['subjects']) == 0

# Read the original generated import as data, never execute/import the builder.
originals = []
for line in (PRIVATE / 'archive-import.local.sql').read_text().splitlines():
    if line.startswith('insert into private.discovery_records ') and APPLICATION in line and rawhash in line:
        columns = line.split('(',1)[1].split(')',1)[0].split(',')
        values = next(csv.reader([line.split(' values (',1)[1].rsplit(') on conflict ',1)[0]],
            delimiter=',', quotechar="'", doublequote=True))
        assert len(columns) == len(values)
        row = dict(zip(columns, values))
        payload = json.loads(row['raw_payload'].removesuffix('::jsonb'))
        assert base64.b64decode(payload['body']) == raw
        assert row['source_record_id'] == APPLICATION and row['source_url'] == URL
        assert row['permission_status'] == 'PUBLIC_READ'
        assert "source_key='contact:tdlr-tenant' and source_version=1" in row['source_id']
        observed = datetime.fromisoformat(row['observed_at'])
        assert observed.utcoffset().total_seconds() == 0
        originals.append((row, payload))
assert len(originals) == 1
original, envelope = originals[0]

nodes = list(Document(raw).root.walk())
identity = {}
for index, node in enumerate(nodes):
    label = node.text().rstrip(':')
    if node.tag == 'dt' and label in ('Project Number','Project Name','Location Address'):
        following = next((n for n in nodes[index+1:] if n.tag in ('dt','dd')), None)
        if following is not None and following.tag == 'dd':
            identity[label] = following.text()
location = identity['Location Address']
bindings = {'projectNumberMatches':identity['Project Number']==APPLICATION,
    'streetMatches':bool(re.search(r'\b1212\s+(?:e|east)\s+7th\s+(?:st|street)\b', normalize(location))),
    'unit101Matches':bool(re.search(r'(?:#|unit\s*|suite\s*)101\b', location, re.I))}
assert all(bindings.values())

registry_path = PRIVATE / 'task150-runtime-registry-194-20261209.json'
registry = json.loads(registry_path.read_text())['rows'][0]['registry']
sources = [s for s in registry['sources'] if s['key']==SOURCE]
assert sources and max(s['version'] for s in sources)==1
legacy = json.loads((PRIVATE / 'seventh-candidates.json').read_text())['candidates'][0]
tenant = next(s for s in extracted['subjects'] if s['role']=='TENANT')
legacy_matches = {'sameName':tenant['name']==legacy['name'], 'samePhone':tenant['phone']==legacy['phone']}
assert all(legacy_matches.values())

contacts = []
for index, subject in enumerate(extracted['subjects']):
    for channel, field in (('PHONE','phone'),('EMAIL','email')):
        if subject.get(field):
            contacts.append({'subjectIndex':index,'role':subject['role'],'name':subject['name'],
                'channel':channel,'contactValue':subject[field],'fieldSelector':subject['fieldSelectors'][field],
                'nameSelector':subject['fieldSelectors'].get('name'),'verificationMethod':'PRIMARY_APPLICATION_RECORD',
                'sourceKey':SOURCE,'sourceRecordId':APPLICATION,'url':URL,
                'observedAt':original['observed_at'],'rawHash':rawhash,
                'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','candidateId':None,
                'plannedAction':'PENDING_EXACT_CURRENT_DATABASE_MATCH',
                'legacyCandidateKeyHint':'US:TX:AUSTIN:13803182:TABS:TENANT:PHONE' if subject['role']=='TENANT' else None})

OUT.mkdir(mode=0o700, exist_ok=True)
assert OUT.stat().st_mode & 0o777 == 0o700
def private_write(name, value):
    target = OUT / name
    rendered = json.dumps(value, indent=2, ensure_ascii=False)+'\n'
    if target.exists():
        assert target.read_text()==rendered
        return
    with os.fdopen(os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'w') as handle:
        handle.write(rendered)

draft = {'status':'PLAN_ONLY_NOT_EXECUTABLE_DML','leadKey':LEAD,'leadId':None,
    'applicationRecordId':'13803182','officialRelatedApplication':APPLICATION,
    'rawPath':str(rawpath.relative_to(ROOT)),'rawHash':rawhash,'observedAt':original['observed_at'],
    'originalEnvelopeFormat':envelope['format'],'httpStatus':envelope.get('httpStatus'),
    'sourceVersion':None,'currentSourceVersionRequiresLivePreflight':True,
    'bindings':bindings,'originalIdentityFields':identity,'primaryExtraction':{
        'ruleVersion':RULE,'leadKey':LEAD,'applicationRecordId':'13803182',
        'subjects':extracted['subjects'],'contacts':contacts},
    'attachments':extracted['attachments'],'surfaceReview':{
        'DETAIL':'SAVED_BODY_READ','CONTACTS':'VISIBLE_ROLE_SECTIONS_READ',
        'ATTACHMENTS':'NO_VISIBLE_LINKS_IN_SAVED_BODY'},
    'jobDraft':{'leadId':None,'regionKey':'US:TX:CITY:AUSTIN','sourceKey':SOURCE,
        'sourceVersion':None,'applicationRecordId':'13803182','recordNeedle':APPLICATION,
        'addressNeedle':location,'url':URL,'kind':'TDLR_TABS','observedAt':original['observed_at'],
        'rawHash':rawhash,'surfaces':{'DETAIL':'READ','CONTACTS':'READ','ATTACHMENTS':'NO_VISIBLE_LINKS'}},
    'whyPrimaryBackfillNotRun':'No confirmed current database leadId/sourceVersion; no synthetic IDs supplied.',
    'legacyExactInputMatch':legacy_matches,'suppressionPolicy':'Preserve current value; new rows UNASSESSED; never set CLEAR from original readability.',
    'externalLookupStatus':'PRIMARY_PROOF_AND_SOURCE_REVIEW_PENDING; missing email in saved body is not fixed-source exhaustion or AI authorization.'}
private_write('primary-extraction-plan.private.json',draft)

summary = {'label':'OBSERVED_OFFLINE_SAVED_ORIGINAL_PLAN_ONLY','command':
    'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/muse-primary-backfill-20261210.prepare.py',
    'rawHash':rawhash,'observedAt':original['observed_at'],'originalUrl':URL,
    'subjectCount':len(extracted['subjects']),'phoneCount':len(contacts),'emailCount':0,
    'roles':[s['role'] for s in extracted['subjects']],'attachmentLinks':len(extracted['attachments']),
    'identityBindings':bindings,'legacyTenantInputExactNameAndPhoneMatch':all(legacy_matches.values()),
    'databaseCandidateIdsKnown':False,'liveDatabaseReadPerformed':False,
    'savedSourceSnapshot':{'path':str(registry_path.relative_to(ROOT)),'id':sources[0]['id'],
        'version':sources[0]['version'],'status':sources[0]['status'],
        'permission':sources[0]['permission'],'permissionUrl':sources[0]['permissionUrl'],
        'primaryContactRecipe':sources[0]['configuration'].get('primaryContactRecipe')},
    'originalEnvelope':{'format':envelope['format'],'hasHttpStatus':bool(envelope.get('httpStatus'))},
    'readiness':'PENDING_ROOT_READ_ONLY_PREFLIGHT_AND_REAL_HTTP_STATUS_PERMISSION_EVIDENCE',
    'writes':{'source':{'maxInsert':1,'maxUpdate':0},'records':{'maxInsert':1,'maxUpdate':0},
        'contactCandidates':{'totalOriginalPhoneTuples':4,'existingExactMatches':'reuse/update after preflight',
            'newRows':'only zero-match tuples; never duplicate legacy TENANT'},
        'contactEvidence':{'maxInsert':12,'maxDelete':0},'contactSearches':{'maxInsert':1},
        'regionRoutes':{'maxInsert':1,'purpose':'CONTACT','region':'US:TX:CITY:AUSTIN'},
        'tenantAuthProject':0},
    'privatePlanPath':str((OUT/'primary-extraction-plan.private.json').relative_to(ROOT)),
    'originalFileChanged':False,'confidenceComputed':False,'suppressionClearWrites':0,
    'networkRequests':0,'cloudWrites':0,'gitOperations':0}
PREFIX.with_suffix('.json').write_text(json.dumps(summary, indent=2)+'\n')
print(json.dumps(summary, indent=2))
