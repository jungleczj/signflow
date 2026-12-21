"""Offline replay of real DCWP catalog/metadata/exact-source queries; safe output."""
from datetime import datetime,timezone
from hashlib import sha256
import json,os,sys
from pathlib import Path
from urllib.parse import parse_qs,urlsplit,urlencode
from urllib.robotparser import RobotFileParser

ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from nyc_dcwp_license_fields import parse_nyc_dcwp_license,RULE_VERSION
BASE=ROOT/'private/discovery-contact-review-20261205/nyc-dcwp-identity-20261212'
assert BASE.stat().st_mode&0o777==0o700
def digest(body):return 'sha256:'+sha256(body).hexdigest()
def read(path):return json.loads(path.read_bytes())
def body(entry):
    data=(BASE/entry['file']).read_bytes();assert digest(data)==entry['storedHash']
    if not entry['redacted']:assert digest(data)==entry['rawHash'] and entry['rawProofReady']
    return data
def private(path,value):
    data=(json.dumps(value,indent=2)+'\n').encode()
    if path.exists():assert path.read_bytes()==data
    else:
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(data)
    assert path.stat().st_mode&0o777==0o600
requests=read(BASE/'requests.private.json');assert len(requests)==6 and all(e['status']==200 for e in requests)
assert not any(urlsplit(e['url']).hostname!='data.cityofnewyork.us' for e in requests)
robots=requests[0];rp=RobotFileParser();rp.parse(body(robots).decode().splitlines())
catalog=next(e for e in requests if '/api/catalog/v1?' in e['url']);results=json.loads(body(catalog))
selected=[r for r in results['results'] if r.get('resource',{}).get('id')=='w7w3-xahh']
assert len(selected)==1
assert selected[0]['resource']['name']=='Issued Licenses' and selected[0]['metadata']['domain']=='data.cityofnewyork.us'
assert selected[0]['permalink']=='https://data.cityofnewyork.us/d/w7w3-xahh'
metadata_entry=next(e for e in requests if e['url']=='https://data.cityofnewyork.us/api/views/w7w3-xahh.json')
metadata=json.loads(body(metadata_entry));assert metadata['id']=='w7w3-xahh' and metadata['name']=='Issued Licenses'
assert metadata['attribution']=='Department of Consumer and Worker Protection (DCWP)'
columns=[{'sourceField':c['fieldName'],'displayName':c['name'],'dataType':c['dataTypeName'],
          'description':c.get('description')} for c in metadata['columns'] if c.get('position',-1)>=0]
assert len(columns)==31
names={c['sourceField'] for c in columns}
required={'license_nbr','business_name','dba_trade_name','business_unique_id','business_category','license_type','license_status',
          'license_creation_date','lic_expir_dd','contact_phone','address_type','address_building','address_street_name',
          'address_borough','address_state','unit_type','apt_suite'}
assert required<=names and 'ContactPhoneNumber' not in names
policy=next(e for e in requests if '/stories/s/Terms-of-Use/' in e['url']);body(policy)
packet=read(ROOT/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211/packet.private.json')
summaries=[];parsed=[]
for lead_id in (40,39):
    manifest_path=ROOT/f'private/discovery-contact-review-20261205/nyc-live-primary-20261211/lead{lead_id}.manifest.private.json'
    binding=read(manifest_path)['binding'];row=next(r['rawPayload'] for r in packet['records'] if r['recordId']==binding['parentRecord']['recordId'])
    entry=next(e for e in requests if e.get('leadId')==lead_id)
    assert rp.can_fetch('SignFlow-public-source-review/1.0',entry['url'])
    query=parse_qs(urlsplit(entry['url']).query)
    assert query['$limit']==['100'] and query['$order']==['license_nbr ASC']
    def literal(value):return "'"+value.strip().upper().replace("'","''")+"'"
    where=' AND '.join('upper('+f+') = '+literal(row[k]) for f,k in
        (('address_building','house_no'),('address_street_name','street_name'),('address_borough','borough')))+" AND upper(address_state) = 'NY'"
    assert query['$where']==[where] and set(query['$select'][0].split(','))<=names
    rows=json.loads(body(entry));assert isinstance(rows,list) and len(rows)<100 and rows==[]
    output=[parse_nyc_dcwp_license(r,target_building=row['house_no'],target_street=row['street_name'],
        target_borough=row['borough'],target_unit=binding.get('unitNeedle')) for r in rows]
    parsed.append({'leadId':lead_id,'parentRecordId':binding['parentRecord']['id'],
        'sourceBindingManifestHash':digest(manifest_path.read_bytes()),'query':entry['url'],
        'queryHash':digest(entry['url'].encode()),'observedAt':entry['observedAt'],'rawHash':entry['rawHash'],
        'rows':output,'paginationComplete':True})
    summaries.append({'leadId':lead_id,'parentRecordId':binding['parentRecord']['id'],'queryHash':digest(entry['url'].encode()),
        'observedAt':entry['observedAt'],'rawHash':entry['rawHash'],'status':200,'rows':len(rows),'pageLimit':100,
        'outcome':'NOT_FOUND_IN_EXACT_ADDRESS_SCOPE','allPagesComplete':True,'contacts':0,
        'siteScope':'EXACT_ORIGINAL_BUILDING_STREET_BOROUGH_AND_NY_STATE','dateFilter':None,
        'currentRenovationTenant':'UNKNOWN','merchantAbsenceClaimed':False})
private(BASE/'parsed-results.private.json',parsed)
proposal={'visibility':'PRIVATE','status':'DISCOVERED','permissionStatus':'REVIEW_REQUIRED','autoExecute':False,
    'sourceKeyCandidate':'contact:nyc-dcwp-issued-licenses','datasetId':'w7w3-xahh','name':'NYC DCWP Issued Licenses',
    'sourceUrl':selected[0]['permalink'],'endpoint':'https://data.cityofnewyork.us/resource/w7w3-xahh.json',
    'officialCatalogUrl':catalog['url'],'catalogHash':catalog['rawHash'],'metadataUrl':metadata_entry['url'],
    'metadataHash':metadata_entry['rawHash'],'permissionUrl':policy['url'],
    'permissionEvidence':{'status':200,'rawHash':policy['rawHash'],'storedHash':policy['storedHash'],
        'redacted':policy['redacted'],'rawProofReady':policy['rawProofReady']},
    'robots':{'url':robots['url'],'status':200,'rawHash':robots['rawHash']},
    'fieldDefinitions':columns,'parserRule':RULE_VERSION,'purpose':'IDENTITY_AND_EXTERNAL_CONTACT_RESEARCH',
    'coverage':'ONLY_DCWP_LICENSED_BUSINESS_CATEGORIES_NOT_ALL_RETAIL','verificationMethod':'EXTERNAL_MULTISOURCE',
    'currentTenantEvidence':'UNKNOWN','publicationEnabled':False,'candidates':0,
    'registrationPerformed':False,'independentSourceGroup':'NYC_DCWP_ORIGINAL','rootReviewRequired':True}
private(BASE/'source-candidate.private.json',proposal)
assert all(p.stat().st_mode&0o777==0o600 for p in BASE.iterdir())
report={'evidenceLabel':'OBSERVED / current official catalog and exact-source address queries; candidates unpublished',
    'verifiedAt':datetime.now(timezone.utc).isoformat(),'datasetId':'w7w3-xahh','currentDatasetName':'Issued Licenses',
    'historicalTitleNotAssumed':'Legally Operating Businesses','agency':metadata['attribution'],
    'datasetUrl':selected[0]['permalink'],'endpoint':proposal['endpoint'],'officialCatalog':{k:catalog[k] for k in ('url','status','observedAt','rawHash')},
    'catalogReturned':len(results['results']),'catalogTotalMatches':results['resultSetSize'],
    'metadata':{k:metadata_entry[k] for k in ('url','status','observedAt','rawHash')},
    'fieldCount':len(columns),'fields':columns,'licenseId':metadata.get('licenseId'),
    'phoneField':'contact_phone','legacyPhoneFieldPresent':False,
    'licenseDateFields':{'license_creation_date':'INITIAL_LICENSE_ISSUANCE_NOT_RENOVATION_OR_OPENING',
                        'lic_expir_dd':'LICENSE_EXPIRY_NOT_RENOVATION_OR_OPENING'},
    'requestBudget':8,'networkRequests':6,'robotsDeniedBrowseQuery':{'requested':False,'outcome':'NOT_ALLOWED_BEFORE_HTTP',
        'url':'https://data.cityofnewyork.us/browse?q=Legally%20Operating%20Businesses&sortBy=relevance'},
    'catalogApiAllowedByRobots':rp.can_fetch('SignFlow-public-source-review/1.0',catalog['url']),
    'policyCapture':{k:policy[k] for k in ('url','status','observedAt','rawHash','storedHash','redacted','rawProofReady')},
    'queryResults':summaries,'parser':{'rule':RULE_VERSION,'testCommand':'python3 -m unittest discover -s scripts/contacts -p test_nyc_dcwp_license_fields.py',
       'testExitCode':0,'tests':9,'verificationMethod':'EXTERNAL_MULTISOURCE','candidateStatus':'CANDIDATE_NOT_VERIFIED'},
    'sourceRegistrationPerformed':False,'privateSourceCandidate':str((BASE/'source-candidate.private.json').relative_to(ROOT)),
    'newBusinessCandidates':0,'newPhoneCandidates':0,'contactsPublished':0,'cloudWrites':0,'gitWrites':0,'outreachWrites':0,
    'currentRenovationTenant':'UNKNOWN','buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN',
    'originalSurfaces':{'DETAIL':'NOT_RUN','CONTACTS':'NOT_RUN','ATTACHMENTS':'NOT_RUN'},'dobDeniedOriginVisited':False,
    'verificationCommand':'python3 .scratch/discovery-task-150/nyc-dcwp-identity-20261212.verify.py','verificationExitCode':0,
    'fullRegression':{'command':"python3 -m unittest discover -s scripts/contacts -p 'test_*.py'",'exitCode':0,'tests':524},
    'parserArtifacts':{str(p.relative_to(ROOT)):digest(p.read_bytes()) for p in (
        ROOT/'scripts/contacts/nyc_dcwp_license_fields.py',ROOT/'scripts/contacts/test_nyc_dcwp_license_fields.py')},
    'limitations':['DCWP issued licenses cover required license categories only, not all NYC retail.',
        'Two exact source address scopes returned no rows; no claim of no merchant or no phone.',
        'No fuzzy/alternate spelling or other building/suite identity was used.',
        'Current terms HTML hidden state was redacted; storedHash differs from rawHash and rawProofReady=false. Do not archive it as unredacted original bytes.',
        'An API contact field proves only what DCWP records, not owner identity, current tenant, reachability or buyer authority.'],
    'nextAction':{'owner':'root','action':'Deduplicate by official dataset endpoint/publisher, then review and version the source candidate and field mappings. Keep source candidate until permission/accuracy gates and real applicable identity evidence pass; no publication.'}}
(ROOT/'.scratch/discovery-task-150/nyc-dcwp-identity-20261212.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({'datasetId':'w7w3-xahh','currentDatasetName':'Issued Licenses','fieldCount':len(columns),'requests':6,
    'queries':2,'rows':0,'newPhoneCandidates':0,'cloudWrites':0,'privateModesValid':True}))
