"""Offline applicability gate for the proposed NYC restaurant identity lookup.

No HTTP, cloud, Git, personal-value stdout or shared runtime changes. Preserve
the actual source331/v3 parent bytes and current345/v4 binding separately.
"""
from datetime import date,datetime,timezone
from hashlib import sha256
import json,os,re,sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from nyc_storefront import review_storefront_application
PRIVATE=ROOT/'private/discovery-contact-review-20261205/nyc-health-identity-20261212'
PRIVATE.mkdir(mode=0o700,parents=True,exist_ok=True)
assert not PRIVATE.is_symlink() and PRIVATE.stat().st_mode&0o777==0o700
PACKET=ROOT/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211/packet.private.json'
packet=json.loads(PACKET.read_bytes())
assert 'sha256:'+sha256(PACKET.read_bytes()).hexdigest()=='sha256:614c9e48721a63d5ad31e632e264464391d897cbe82860d0f12579df868ec725'
actual=json.loads((ROOT/'.scratch/discovery-task-150/nyc-live-primary-20261211.actual.json').read_bytes())
food_terms=('restaurant','coffee','cafe','bakery','deli','food','kitchen','cooking','bar','grocery')
category_terms=food_terms+('retail','storefront','office')
summary=[];proof=[]
def digest(body):return 'sha256:'+sha256(body).hexdigest()
for lead_id,parent_id in ((40,141),(39,140)):
    manifest=ROOT/f'private/discovery-contact-review-20261205/nyc-live-primary-20261211/lead{lead_id}.manifest.private.json'
    current=json.loads(manifest.read_bytes());binding=current['binding']
    assert binding['leadId']==lead_id and binding['sourceId']==345 and binding['sourceVersion']==4
    assert binding['parentRecord']['id']==binding['renovationRecordId']==parent_id
    record=next(r for r in packet['records'] if r['recordId']==binding['parentRecord']['recordId'])
    row=record['rawPayload'];provenance=record['provenance']
    assert provenance['sourceId']==331 and provenance['sourceVersion']==3
    assert provenance['rawHash']=='sha256:0402999d8ebf200a4755d1c819b3783348ef74507703dcab583109b2ac183654'
    body=next(p for p in packet['responses'] if p['rawHash']==provenance['rawHash'])
    import base64
    raw=base64.b64decode(body['bodyBase64'],validate=True)
    assert digest(raw)==provenance['rawHash'] and body['status']==200
    original_rows=json.loads(raw)
    matches=[r for r in original_rows if r.get('job_filing_number')==row['job_filing_number']]
    assert matches==[row]
    description=row['job_description']
    observed=[t for t in category_terms if re.search(r'\b'+t+r'\b',description,re.I)]
    food=[t for t in food_terms if t in observed]
    facts=review_storefront_application(row,date(2026,11,12),date(2026,12,12))
    assert facts and facts['ruleVersion']=='nyc-initial-storefront-v2'
    assert 'retail' in observed and not food
    assert facts['plannedUse'] in ('New retail store tenant interior renovation','Retail storefront replacement')
    archived=next(o for o in actual['originals'] if o['leadId']==lead_id)
    assert archived['subjects']==3 and archived['hashValid'] and archived['contacts']==0
    item={'leadId':lead_id,'parentRecordId':parent_id,'currentSourceId':345,'currentSourceVersion':4,
          'parentCaptureSourceId':331,'parentCaptureSourceVersion':3,'parentPageRawHash':provenance['rawHash'],
          'observedAt':provenance['observedAt'],'descriptionHash':digest(description.encode()),
          'descriptionCharacters':len(description),'categoryTermsObserved':observed,
          'foodServiceTermsObserved':food,'existingRule':facts['ruleVersion'],'existingPlannedUse':facts['plannedUse'],
          'applicability':'NOT_ESTABLISHED_FOR_RESTAURANT_IDENTITY_SOURCE',
          'channelOutcome':'NOT_RUN_SCOPE_NOT_RESTAURANT_EVIDENCED',
          'currentRenovationTenant':'UNKNOWN','addressBoroughUnitComparison':'NOT_RUN_NO_IDENTITY_QUERY',
          'contactCandidateCount':0,'originalSubjectsAlreadyArchived':3,
          'originalDetailStatus':'NOT_RUN','originalContactsStatus':'NOT_RUN','originalAttachmentsStatus':'NOT_RUN'}
    summary.append(item)
    proof.append({'leadId':lead_id,'parentRecordId':parent_id,'manifestHash':digest(manifest.read_bytes()),
                  'sourceRecordIdHash':digest(binding['parentRecord']['recordId'].encode()),
                  'addressHash':digest(binding['addressNeedle'].encode()),
                  'unitHash':digest(binding['unitNeedle'].encode()) if binding['unitNeedle'] is not None else None,
                  'descriptionHash':item['descriptionHash'],'parentPageRawHash':provenance['rawHash'],
                  'rowInHashedRawPageVerified':True})
proof_path=PRIVATE/'scope-proof.private.json';content=(json.dumps(proof,indent=2)+'\n').encode()
if proof_path.exists():assert proof_path.read_bytes()==content
else:
    with os.fdopen(os.open(proof_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(content)
assert proof_path.stat().st_mode&0o777==0o600
report={'evidenceLabel':'OBSERVED original scope plus OUR DESIGN applicability gate; no external data queried',
        'verifiedAt':datetime.now(timezone.utc).isoformat(),'datasetId':'43nn-pn8j',
        'datasetCandidateUrl':'https://data.cityofnewyork.us/resource/43nn-pn8j.json',
        'datasetMetadataReviewedThisRound':False,'permissionReviewedThisRound':False,'networkRequests':0,'requestBudget':8,
        'leadOrder':[40,39],'leads':summary,'queryOutcome':'NOT_RUN_SCOPE_NOT_RESTAURANT_EVIDENCED',
        'rowsRead':0,'paginationStatus':'NOT_RUN','newContactCandidates':0,'contactsPublished':0,
        'verificationMethodForAnyFutureCandidate':'EXTERNAL_MULTISOURCE',
        'currentRenovationTenant':'UNKNOWN','buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN',
        'registrationDateFilter':None,'inspectionDateUsedAsOpeningDate':False,'inspectionDateUsedAsRenovationDate':False,
        'confidenceCalculated':False,'newParserAdded':False,'sharedRuntimeChanges':0,'cloudWrites':0,'gitWrites':0,'outreachWrites':0,
        'officialPortal403Unchanged':True,'originalSurfaceAbsenceClaimed':False,
        'privateProof':str(proof_path.relative_to(ROOT)),'privateProofHash':digest(content),'inputPacketHash':digest(PACKET.read_bytes()),
        'verificationCommand':'python3 .scratch/discovery-task-150/nyc-health-identity-20261212.verify.py','exitCode':0,
        'nextAction':{'owner':'root','condition':'Independent permitted evidence explicitly establishes food-service use for this renovation, or select an already confirmed restaurant lead.',
                      'action':'Then review official dataset robots/metadata and fixed exact address/borough/unit queries. Keep old/current establishments and multi-tenant matches separate; never publish solely from this source.'},
        'limitations':['This is a narrow restaurant-source applicability decision; it does not identify either current retailer.',
                       'No restaurant dataset query was run; NOT_RUN is not NOT_FOUND.',
                       'Absent restaurant words do not prove that the street address never held a restaurant.',
                       'Unread DOB detail, Contacts and attachments remain NOT_RUN; the earlier403 was not bypassed.']}
out=ROOT/'.scratch/discovery-task-150/nyc-health-identity-20261212.json'
out.write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:report[k] for k in ('leadOrder','queryOutcome','networkRequests','newContactCandidates','newParserAdded','cloudWrites')}))
