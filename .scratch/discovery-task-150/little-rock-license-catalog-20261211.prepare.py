"""Prepare bounded INSERT-only reference catalogue SQL; never executes it."""
import base64
from hashlib import sha256
import json,os,sys
from pathlib import Path
sys.path.insert(0,str(Path('scripts/contacts').resolve()))
from little_rock_license_fields import CSV_URL,SOURCE_KEY,RULE_VERSION,FIELDS,_PROJECTED,parse_license_csv

WORK=Path('.scratch/discovery-task-150')
OUT=Path('private/discovery-contact-review-20261205/little-rock-license-catalog-20261211')
CAPTURES=Path('private/discovery-contact-review-20261205/little-rock-license-csv-20261211')
PROJECT='cqgahycxekkmjgowwldo'
REGION='US:AR:CITY:LITTLE_ROCK'
ACTOR='system:task150:little-rock-license-catalog:20261211'
INTENT='task150:little-rock-license-catalog:20261211:v1'
preflight=json.loads((WORK/'little-rock-license-catalog-20261211.preflight.json').read_text())['rows'][0]['metadata']
assert preflight['projectRef']==PROJECT and preflight['region']=={'id':9,'key':REGION,'type':'CITY','stateCode':'AR'}
assert preflight['existingSources']==[]
report=json.loads((WORK/'little-rock-license-csv-20261211.json').read_text())
capture=next(r for r in report['requests'] if r['kind']=='licenses')
body=(CAPTURES/capture['rawFile']).read_bytes();parsed=parse_license_csv(body,capture)
assert parsed['rowCount']==14751 and parsed['repeatedLicenseNumberCount']==120
robot=next(r for r in report['requests'] if r['kind']=='robots')
robots=(CAPTURES/robot['rawFile']).read_bytes()
assert robot['httpStatus']==200 and robot['complete'] and robot['rawHash']=='sha256:'+sha256(robots).hexdigest()
parser=Path('scripts/contacts/little_rock_license_fields.py')
parser_hash='sha256:'+sha256(parser.read_bytes()).hexdigest()
column_map={'licenseType':'license_type','licenseClassification':'license_classification',
 'licenseCategory':'license_category','licenseNumber':'license_number','businessSubject':'business_subject_name',
 'address':'address','city':'city','stateCode':'state_code','postalCode':'postal_code',
 'recordedContactName':'license_recorded_contact_name','businessStartSourceText':'business_started_on'}
configuration={'reviewIntent':INTENT,'ruleVersion':'fixed-source-candidate-registration-v1',
 'discoveredRegionKey':REGION,'discoveredLeadKey':None,'originalPublisher':'City of Little Rock',
 'originalPublisherUrl':'https://littlerock.gov/','independenceKey':'publisher:littlerock.gov',
 'discoveredVia':'Official City of LR Data page and complete normal anonymous linked CSV read',
 'discoveryEntryUrl':'https://littlerock.gov/government/mayors-office/initiatives/city-of-lr-data/',
 'channelCategory':'OFFICIAL_BUSINESS_LICENSE_IDENTITY_SUPPLEMENT','newContactPlatform':False,
 'mirrorNotIndependentEvidence':True,'autoRefresh':False,'permissionReviewPending':True,
 'metadataLicenseId':None,'readyForLeadPublication':False,'primaryPermitExemptionApplies':False,
 'verificationMethodForSupplementedContacts':'EXTERNAL_MULTISOURCE',
 'externalMultiSourceAndVersionedScoreRequired':True,'currentRenovationTenant':'UNKNOWN',
 'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN',
 'externalVerificationStatus':'NOT_RUN','whatsappStatus':'NOT_RUN','linkedinStatus':'NOT_RUN',
 'noBusinessHistory30DayCutoff':True,'businessStartNeverRefreshesRenovation':True,
 'sourceDateSemantics':'BUSINESS_ACCOUNT_START_DAY_NOT_RENOVATION_APPLICATION',
 'rawCapturePermissionScope':'Public robots response only. CSV reuse/license review pending; no original license rows, contact promotion or outreach authorized.',
 'csvCaptureMetadata':{k:capture[k] for k in ('url','httpStatus','complete','rawHash','observedAt','bytes','lastModified')},
 'completeSnapshotRowCount':parsed['rowCount'],'latestBusinessStart':'2026-04-29',
 'snapshotDoesNotProveCurrentTenant':True,'licenseNumberUnique':False,
 'originalCsvArchivedInDatabase':False,'originalCsvRetainedPrivateOnly':True,
 'metadataSchema':{'format':'DERIVED_CSV_HEADER_PROJECTION','originalRawHash':capture['rawHash'],
  'sourceFields':list(_PROJECTED.values()),'omittedColumns':['GENDER','ETHNICITY','LOCATION']},
 'researchOnlyRecipe':{'version':1,'format':'LITTLE_ROCK_LICENSE_CSV_V1','method':'GET','endpoint':CSV_URL,
  'header':list(FIELDS),'maxBytes':16_000_000,'maxRows':100_000,
  'parser':{'path':str(parser),'sha256':parser_hash,'ruleVersion':RULE_VERSION,
    'function':'lookup_license_csv'},'duplicateHandling':'PRESERVE_ALL_ROWS_WITH_RAW_HASH_AND_ROW_INDEX',
  'businessHistoryDateCutoff':None,'currentTenantAndExternalVerificationRequired':True,
  'automaticExecutionEnabled':False}}

def q(value):
 if value is None:return 'null'
 if type(value) is bool:return 'true' if value else 'false'
 if type(value) is int:return str(value)
 return "'"+str(value).replace("'","''")+"'"
def literal(value):return q(json.dumps(value,separators=(',',':')))+'::jsonb' if isinstance(value,dict) else q(value)
sid='(select id from private.discovery_source_catalog where source_key='+q(SOURCE_KEY)+' and source_version=1)'
def ensure(condition,code):return "do $$ begin if not ("+condition+") then raise exception '"+code+"'; end if; end; $$;"
def insert_exact(table,data,conflict):
 vals={k:(sid if k=='source_id' else literal(v)) for k,v in data.items()}
 return ['insert into private.discovery_'+table+'('+','.join(vals)+') values ('+','.join(vals.values())+') on conflict('+conflict+') do nothing;',
  ensure('exists(select 1 from private.discovery_'+table+' where '+' and '.join(k+' is not distinct from '+v for k,v in vals.items())+')',
         'LITTLE_ROCK_LICENSE_'+table.upper()+'_REPLAY_DRIFT')]
source={'source_key':SOURCE_KEY,'source_version':1,'source_kind':'IDENTITY','channel_key':None,
 'provider_platform':'OFFICIAL_CSV','name':'Little Rock official historical business licenses - identity supplement',
 'source_url':CSV_URL,'api_endpoint':CSV_URL,'access_method':'ANONYMOUS_HTTPS_GET; complete bounded CSV, research only',
 'publication_stage':'HISTORICAL_BUSINESS_LICENSE_ACCOUNT_START_NOT_RENOVATION_APPLICATION',
 'update_frequency':'STATIC_PUBLISHED_FILE_FUTURE_REVISION_UNVERIFIED','verification':'SAMPLE_READ',
 'status':'DISCOVERED','permission_status':'REVIEW_REQUIRED','permission_url':None,
 'sample_readable':True,'early_lead_ready':False,
 'limitations':'Complete published CSV has recorded contact names but no phone/email columns. Latest account start 2026-04-29; current renovation tenant unverified. License numbers repeat. Permission, current merchant and external multi-source gates pending. No publication/activation/outreach.',
 'configuration':configuration,'checked_at':capture['observedAt'],'actor_key':ACTOR}
route={'region_id':9,'source_id':None,'purpose':'CONTACT','priority':20,
 'coverage_scope':'Little Rock historical business identity/name supplement only; no current tenant, buyer or phone/email proof.',
 'actor_key':ACTOR}
payload={'format':'HTTP_RESPONSE_BODY_BASE64_V1','kind':'ROBOTS','method':'GET','httpStatus':200,
 'body':base64.b64encode(robots).decode(),'bytes':len(robots),'captureOnly':True,
 'reviewIntent':INTENT,'sourcePermissionStatus':'REVIEW_REQUIRED','datasetActivationAuthorized':False,
 'permissionBasis':configuration['rawCapturePermissionScope']}
raw={'source_id':None,'source_record_id':'CATALOG:ROBOTS:little-rock-business-licenses:20261211',
 'source_url':robot['url'],'observed_at':robot['observedAt'],'raw_hash':robot['rawHash'],
 'permission_status':'PUBLIC_READ','permission_url':robot['url'],
 'source_status':'PUBLIC_ROBOTS_CAPTURE_DATASET_REUSE_REVIEW_REQUIRED','raw_payload':payload,'actor_key':ACTOR}
sql=['-- REVIEWED REFERENCE CANDIDATE ONLY. Target project cqgahycxekkmjgowwldo.',
 '-- organization=NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE. No tenant/Auth/lead/contact value writes.',
 'begin;','set local role service_role;',"set local statement_timeout='30s';","set local lock_timeout='5s';",
 'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));',
 ensure("exists(select 1 from private.discovery_regions where id=9 and region_key="+q(REGION)+" and state_code='AR' and region_type='CITY')",'LITTLE_ROCK_LICENSE_REGION_DRIFT'),
 ensure('not exists(select 1 from private.discovery_source_catalog where source_key='+q(SOURCE_KEY)+' and (source_version<>1 or actor_key<>'+q(ACTOR)+" or configuration->>'reviewIntent' is distinct from "+q(INTENT)+'))','LITTLE_ROCK_LICENSE_INTENT_CONFLICT'),
 ensure('not exists(select 1 from private.discovery_source_catalog where source_key<>'+q(SOURCE_KEY)+' and (source_url='+q(CSV_URL)+' or api_endpoint='+q(CSV_URL)+'))','LITTLE_ROCK_LICENSE_DUPLICATE_DATASET')]
sql+=insert_exact('source_catalog',source,'source_key,source_version')
sql+=insert_exact('region_source_routes',route,'region_id,source_id,purpose')
for key,field in _PROJECTED.items():
 semantics=('Original published license field; external identity supplement only. '
  'Never current renovation tenant, buyer authority, reachability or supplier selection proof.')
 if key=='licenseNumber':semantics+=' NONUNIQUE: preserve distinct capture row locators, never overwrite by license number.'
 if key=='recordedContactName':semantics+=' CONTACT NAME is a source label only, not owner/permit applicant.'
 if key=='businessStartSourceText':semantics+=' Nominal historical account start, never renovation application recency; no30-day identity cutoff.'
 data={'source_id':None,'source_field':field,'canonical_field':column_map[key],
  'data_type':'date' if key=='businessStartSourceText' else 'text','semantics':semantics,'actor_key':ACTOR}
 sql+=insert_exact('field_mappings',data,'source_id,source_field')
sql+=insert_exact('records',raw,'source_id,source_record_id,raw_hash')
sql.append(ensure('exists(select 1 from private.discovery_records where source_id='+sid+" and raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex'))",'LITTLE_ROCK_LICENSE_ROBOTS_HASH'))
sql.append('commit;')
content='\n'.join(sql)+'\n'
def save(name,value):
 with os.fdopen(os.open(OUT/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(value)
save('candidate-reviewed.private.sql',content)
readback="""-- READ ONLY. Safe metadata; no raw business/person rows.
set time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
 'source',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,
 'status',s.status,'permission',s.permission_status,'permissionUrl',s.permission_url,'actor',s.actor_key,
 'autoRefresh',s.configuration->'autoRefresh','primaryPermitExemptionApplies',s.configuration->'primaryPermitExemptionApplies',
 'verificationMethod',s.configuration->>'verificationMethodForSupplementedContacts',
 'parserHash',s.configuration#>>'{researchOnlyRecipe,parser,sha256}',
 'rawCsvHash',s.configuration#>>'{csvCaptureMetadata,rawHash}',
 'originalCsvArchived',s.configuration->'originalCsvArchivedInDatabase',
 'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'))
 from private.discovery_source_catalog s where s.source_key='us-ar-little-rock-business-licenses-csv' and source_version=1),
 'routes',(select count(*) from private.discovery_region_source_routes where source_id=SOURCE_ID),
 'mappings',(select count(*) from private.discovery_field_mappings where source_id=SOURCE_ID),
 'rawRecords',(select count(*) from private.discovery_records where source_id=SOURCE_ID),
 'rawHashVerified',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records where source_id=SOURCE_ID),
 'counts',jsonb_build_object('sourceVersions',(select count(*) from private.discovery_source_catalog),'leads',(select count(*) from private.discovery_leads),'contactCandidates',(select count(*) from private.discovery_contact_candidates))
) as metadata;
""".replace('SOURCE_ID',sid)
save('readback.readonly.sql',readback)
plan={'status':'PREPARED_NOT_EXECUTED','projectRef':PROJECT,'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
 'actor':ACTOR,'idempotency':INTENT,'sourceKey':SOURCE_KEY,'regionKey':REGION,
 'counts':{'source_catalog':1,'region_source_routes':1,'field_mappings':len(_PROJECTED),'records':1},
 'sqlPath':str(OUT/'candidate-reviewed.private.sql'),'sqlHash':'sha256:'+sha256(content.encode()).hexdigest(),
 'readbackPath':str(OUT/'readback.readonly.sql'),'readbackHash':'sha256:'+sha256(readback.encode()).hexdigest(),
 'originalCsvRowsExcluded':True,'onlyRawBody':'ROBOTS','sourceActivated':False,'contactsPublished':0,
 'sourcePermission':'REVIEW_REQUIRED','parserHash':parser_hash,'cloudWrites':0}
(WORK/'little-rock-license-catalog-20261211.plan.json').write_text(json.dumps(plan,indent=2)+'\n')
print(json.dumps(plan))
