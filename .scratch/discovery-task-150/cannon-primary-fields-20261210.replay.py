"""Replay saved Cannon PR rows, retaining private original subjects, no network."""
import base64
import csv
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from austin_primary_fields import parse_austin_primary_row, RULE_VERSION, SOURCE_KEY
from primary_backfill import normalize

BASE=ROOT/'private/discovery-contact-review-20261205'
OUT=BASE/'task150-cannon-primary-fields-20261210'
PREFIX=Path(__file__).with_name('cannon-primary-fields-20261210')
LEAD='US:TX:AUSTIN:PR:13812621'
raw=(BASE/'cannon-pr-full.response').read_bytes();digest='sha256:'+sha256(raw).hexdigest()
original=[]
for line in (BASE/'cannon-full-import.local.sql').read_text().splitlines():
    if line.startswith('insert into private.discovery_records') and digest in line:
        match=re.search(r'private.discovery_records\s*\(([^)]+)\) values \(',line)
        assert match
        columns=match[1].split(',')
        values=next(csv.reader([line[match.end():].rsplit(') on conflict',1)[0]],delimiter=',',quotechar="'",doublequote=True))
        assert len(columns)==len(values)
        item=dict(zip(columns,values))
        payload=json.loads(item['raw_payload'].removesuffix('::jsonb'))
        assert base64.b64decode(payload['body'])==raw
        original.append({'rawFile':'cannon-pr-full.response','url':item['source_url'],
            'observedAt':item['observed_at'],'rawHash':digest,'status':payload.get('httpStatus'),
            'permissionStatus':item['permission_status'],'permissionUrl':item['permission_url'],
            'metadataBasis':'EXISTING_REVIEWED_IMPORT_SQL_NOT_LIVE_READBACK'})
assert len(original)==1

manifest_dir=BASE/'task150-cannon-current-identity-20261208'
requests=json.loads((manifest_dir/'requests.json').read_text())
current=[r for r in requests if r['kind']=='current-pr']
assert len(current)==1
entry=current[0]
recent={'rawFile':str((manifest_dir/entry['rawFile']).relative_to(BASE)),
    'url':entry['url'],'observedAt':entry['observedAt'],
    'rawHash':'sha256:'+entry['rawHash'].removeprefix('sha256:'),'status':entry['status'],
    'permissionStatus':'REQUIRES_CURRENT_SOURCE_PERMISSION_PREFLIGHT',
    'permissionUrl':None,'metadataBasis':'SAVED_REAL_HTTP_REQUEST_MANIFEST'}

OUT.mkdir(mode=0o700,exist_ok=True)
assert OUT.stat().st_mode & 0o777==0o700
snapshots=[];safe=[]
for metadata in [*original,recent]:
    body=(BASE/metadata['rawFile']).read_bytes()
    assert metadata['rawHash']=='sha256:'+sha256(body).hexdigest()
    rows=json.loads(body);assert isinstance(rows,list) and len(rows)==1
    row=rows[0];assert row['folderrsn']=='13812621'
    assert re.search(r'(?<!\w)4410 e william cannon(?: dr)?(?!\w)',normalize(row['project_name']))
    extracted=parse_austin_primary_row(row)
    for subject in extracted['subjects']:
        subject['provenance']={**metadata,'rowSelector':'$[0]','sourceKey':SOURCE_KEY,
            'sourceVersion':None,'sourceRecordId':row['folderrsn'],'leadKey':LEAD,
            'nameSelector':'$[0].'+subject['sourceRoleGroup']+'_full_name',
            'businessNameSelector':'$[0].'+subject['sourceRoleGroup']+'_organization_name'}
    snapshots.append({'source':metadata,'sourceKey':SOURCE_KEY,'sourceVersion':None,
        'leadKey':LEAD,'applicationRecordId':row['folderrsn'],'rowSelector':'$[0]',
        'originalAddressField':{'selector':'$[0].project_name','value':row['project_name']},
        'rawBodyBase64':base64.b64encode(body).decode(),'primaryExtraction':extracted})
    safe.append({'rawHash':metadata['rawHash'],'observedAt':metadata['observedAt'],
        'status':metadata['status'],'recordBinding':True,'streetBinding':True,
        'subjectCount':len(extracted['subjects']),'roles':[s['role'] for s in extracted['subjects']],
        'sourceRoleGroups':[s['sourceRoleGroup'] for s in extracted['subjects']],
        'nameCount':sum(bool(s['name']) for s in extracted['subjects']),
        'businessNameCount':sum(bool(s['businessName']) for s in extracted['subjects']),
        'phoneEmailFieldCount':sum(bool(re.search('phone|email',k,re.I)) for k in row),
        'phoneCount':0,'emailCount':0,'publishedDetailLinkCount':len(extracted['links']),
        'ownerOtherSameName':row['owner_full_name']==row['other_full_name'],
        'ownerOtherSameOrganization':row['owner_organization_name']==row['other_organization_name'],
        'detailsStatus':extracted['detailsStatus'],'contactsStatus':extracted['contactsStatus'],
        'attachmentsStatus':extracted['attachmentsStatus']})

first,last=[s['primaryExtraction']['subjects'] for s in snapshots]
stable=[{k:s[k] for k in ('role','name','businessName','phone','email','sourceRoleGroup')} for s in first]==[
    {k:s[k] for k in ('role','name','businessName','phone','email','sourceRoleGroup')} for s in last]
assert stable
private={'kind':'OFFLINE_STRUCTURED_PRIMARY_ARCHIVE_MANIFEST','ruleVersion':RULE_VERSION,
    'actorKey':'system:reviewed-public-discovery:20261210:cannon-primary',
    'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','leadKey':LEAD,
    'sourceVersion':None,'candidateIds':[],'snapshots':snapshots,
    'subjectObservationCount':4,'distinctRoleSubjectCount':2,'contactCandidates':[],
    'archiveIntent':'PRESERVE_NAME_ONLY_ORIGINAL_ROLE_SUBJECTS_IN_IMMUTABLE_DERIVED_EXTRACTION',
    'archiveStatus':'NOT_EXECUTED_PENDING_ROOT_SOURCE_VERSION_AND_EXACT_RECORD_READBACK',
    'notes':['Original row has OWNER/OTHER field groups, no explicit role-label value.',
        'OWNER and OTHER name/business values are equal, roles retained separately, not independent corroboration.',
        'No dedicated phone/email columns in captured rows; detail/Contacts/attachments remain NOT_RUN.',
        'Do not mutate existing immutable records or invent PHONE/EMAIL candidates from subjects.',
        'Only follow the exact published record link after separate permitted-origin/robots/access review.']}
target=OUT/'primary-subjects-archive-manifest.private.json'
content=json.dumps(private,ensure_ascii=False,indent=2)+'\n'
if target.exists():assert target.read_text()==content
else:
    with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:handle.write(content)
summary={'label':'OBSERVED_OFFLINE_SAVED_ORIGINALS','ruleVersion':RULE_VERSION,'sourceKey':SOURCE_KEY,
    'recordId':'13812621','snapshots':safe,'sameOriginalRoleValuesAcrossSnapshots':stable,
    'distinctRoleSubjectCount':2,'phoneCount':0,'emailCount':0,
    'fieldAbsenceScope':'NO_DEDICATED_PHONE_EMAIL_FIELDS_IN_CAPTURED_API_ROW',
    'primaryContactAbsenceConclusion':'NOT_ESTABLISHED_DETAILS_CONTACTS_ATTACHMENTS_NOT_RUN',
    'publishedDetailUrl':snapshots[0]['primaryExtraction']['links'][0]['url'],
    'detailAccessStatus':'NOT_RUN_IN_REVIEWED_MANIFESTS',
    'otherSourceRestriction':{'source':'TRAVIS_DBA_INDEX','observedStatus':403,
        'isAustinPermitDetailRestriction':False},
    'missingFields':[],'needsExternalLookup':False,'aiFallbackAllowed':False,
    'privateArchiveManifest':str(target.relative_to(ROOT)),
    'sourceVersionAndRecordReadbackPending':True,'confidenceCalculated':False,
    'networkRequests':0,'cloudWrites':0,'gitOperations':0}
PREFIX.with_suffix('.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
