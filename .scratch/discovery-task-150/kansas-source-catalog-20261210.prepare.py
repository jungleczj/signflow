"""Prepare only: bounded immutable DataKC catalogue DML, no DB/network access."""
import base64
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[2]
WORK=ROOT/'.scratch/discovery-task-150'
BASE=ROOT/'private/discovery-contact-review-20261205/task150-next-city-fixed-20261210'
OUT=ROOT/'private/discovery-contact-review-20261205/task150-kansas-source-catalog-20261210'
KEY='us-mo-kansas-city-open-data-cpd'
REGION='US:MO:CITY:KANSAS_CITY'
ACTOR='system:reviewed-public-discovery:20261210:kansas-catalog'
INTENT='task150:kansas-datakc-catalog:20261210:v1'
PROPOSAL=json.loads((WORK/'next-city-fixed-20261210.source-proposal.json').read_text())
REGISTRY=json.loads((WORK/'source-config-current-20261210.json').read_text())['rows'][0]['registry']
assert REGISTRY['projectRef']=='cqgahycxekkmjgowwldo'
regions=[r for r in REGISTRY['regions'] if r['key']==REGION]
assert len(regions)==1 and regions[0]['stateCode']=='MO' and regions[0]['type']=='CITY'
region_id=regions[0]['id']
assert not any(s['key']==KEY or s.get('endpoint')==PROPOSAL['apiEndpoint'] for s in REGISTRY['sources'])
compass=[s for s in REGISTRY['sources'] if s['key']=='us-mo-kansas-city-compasskc']
assert len(compass)==1
assert PROPOSAL['sourceKey']==KEY and PROPOSAL['regionKey']==REGION
manifest=json.loads((BASE/'requests.json').read_text())
chosen=[PROPOSAL['permissionEvidence']['robotsRequest'],PROPOSAL['permissionEvidence']['termsRequest'],
    PROPOSAL['metadataEvidence'],PROPOSAL['freshnessEvidence']]
captures=[]
for entry in chosen:
    assert entry in manifest and entry['status']==200 and entry['truncated'] is False
    path=(BASE/entry['bodyFile']).resolve();assert path.is_relative_to(BASE.resolve())
    body=path.read_bytes()
    assert len(body)==entry['bytes'] and entry['rawHash']=='sha256:'+sha256(body).hexdigest()
    observed=datetime.fromisoformat(entry['observedAt'])
    assert observed.tzinfo is not None and observed.utcoffset().total_seconds()==0 and observed<=datetime.now(timezone.utc)
    assert urlsplit(entry['url']).netloc=='data.kcmo.org'
    captures.append((entry,body))
metadata=json.loads(captures[2][1]);fresh=json.loads(captures[3][1])
assert metadata['id']=='ntw8-aacc' and metadata['attribution']==PROPOSAL['sourcePublisher']
assert fresh==[{'latest_application':'2025-05-09T00:00:00.000','total_records':'681036'}]
columns={c['fieldName']:c for c in metadata['columns']}
mappings=[('permitnum','record_id','text','Original stable PermitNum; no lead qualification implied.'),
    ('applieddate','application_date','timestamp','Original AppliedDate floating calendar timestamp; no timezone invented; never substitute issue/status dates.'),
    ('description','description','text','Original scope text, no storefront/tenant/buyer inference.'),
    ('originaladdress1','address','text','OriginalAddress1, retain original site wording.'),
    ('originaladdress2','address_line2','text','OriginalAddress2, not automatically a suite/unit identifier.'),
    ('originalcity','city','text','Original site city, not source jurisdiction inference.'),
    ('originalstate','state_code','text','Original state string.'),
    ('originalzip','postal_code','text','Original ZIP, retain formatting and unknowns.'),
    ('link','detail_url','text','Published original detail link; detail/Contacts/attachments not inspected.'),
    ('contractorcompanyname','contractor_company_name','text','Original CONTRACTOR company, not tenant or buying authority.'),
    ('contractorlicnum','contractor_license_number','text','Original license string, no identity/contact inference.'),
    ('contractorstatelic','contractor_state_license','text','Original state license string.'),
    ('contractortrade','contractor_trade','text','Original trade label, no role promotion.'),
    ('businesslicensecontractor','contractor_business_license','text','Original contractor business-license field; not a phone/email.')]
assert all(f in columns for f,*_ in mappings)
assert columns['applieddate']['dataTypeName']=='calendar_date'
assert all(columns[f]['dataTypeName']=='text' for f,*_ in mappings if f!='applieddate')
evidence=[{k:e[k] for k in ('kind','url','observedAt','rawHash','status','bytes')} for e,_ in captures]
configuration={'reviewIntent':INTENT,'ruleVersion':'fixed-source-candidate-registration-v1',
    'discoveredRegionKey':REGION,'discoveredLeadKey':None,'discoveredVia':'Bounded ordinary web search followed by official robots/terms/metadata/aggregate GET; previous Compass denial not retried.',
    'channelCategory':'OFFICIAL_APPLICATION_DATASET','entryUrl':PROPOSAL['sourceUrl'],
    'accessMethod':PROPOSAL['accessMethod'],'providerPlatform':'SOCRATA','originalPublisher':metadata['attribution'],
    'independenceKey':'CITY-OF-KANSAS-CITY:CPD:DATAKC','datasetId':'ntw8-aacc',
    'independentDistributionChannelFromCompass':True,'newContactPlatform':False,
    'permissionReviewStatus':'REVIEW_REQUIRED','permissionReviewPending':True,'disclaimerRequired':True,
    'permissionEvidenceUrl':PROPOSAL['permissionEvidence']['termsRequest']['url'],
    'permissionConditions':PROPOSAL['permissionEvidence']['conditions'],
    'metadataLicenseId':metadata.get('licenseId'),'publicationEvidence':evidence,
    'latestAppliedDate':'2025-05-09','latestAppliedDateTimestamp':fresh[0]['latest_application'],
    'historicalAggregateRecordCount':681036,'freshnessOutcome':'STALE_NOT_RECENT_COVERAGE',
    'claimedUpdateFrequency':'Daily/nightly metadata claim; actual latest application 2025-05-09',
    'sourceDateSemantics':PROPOSAL['dateSemantics'],'noIssuedOrUpdatedDateFreshnessSubstitution':True,
    'researchOnlyRecipe':PROPOSAL['researchOnlyRecipe'],'autoRefresh':False,'readyForLeadPublication':False,
    'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN',
    'sourceSnapshotActor':ACTOR,'rawCapturePermissionScope':'Public research capture of robots, terms, metadata and aggregate only; not dataset activation, broad reuse, contact publication or outreach authorization.'}

def q(value):
    if value is None:return 'null'
    if isinstance(value,bool):return 'true' if value else 'false'
    if isinstance(value,int):return str(value)
    return "'"+str(value).replace("'","''")+"'"
def j(value):return q(json.dumps(value,ensure_ascii=False,separators=(',',':')))+'::jsonb'
sid='(select id from private.discovery_source_catalog where source_key='+q(KEY)+' and source_version=1)'
source={'source_key':KEY,'source_version':1,'source_kind':'APPLICATION','channel_key':None,
    'provider_platform':'SOCRATA','name':metadata['name'],'source_url':PROPOSAL['sourceUrl'],
    'api_endpoint':PROPOSAL['apiEndpoint'],'access_method':'ANONYMOUS_HTTPS_GET; bounded research only',
    'publication_stage':'APPLICATION_DATE_WITH_MIXED_LIFECYCLE_STALE_SNAPSHOT',
    'update_frequency':'UNCONFIRMED_DAILY_CLAIM_ACTUAL_STALE','verification':'VERIFIED_CONTENT',
    'status':'DISCOVERED','permission_status':'REVIEW_REQUIRED','permission_url':'https://data.kcmo.org/terms',
    'sample_readable':True,'early_lead_ready':False,
    'limitations':'Latest AppliedDate is 2025-05-09 despite claimed daily/nightly refresh. Not current 30-day coverage. No recent storefront cohort, tenant/contact validation, sign matching or activation.',
    'configuration':configuration,'checked_at':captures[-1][0]['observedAt'],'actor_key':ACTOR}
def literal_fields(data):return {k:j(v) if isinstance(v,dict) else q(v) for k,v in data.items()}
def insert(table,data,conflict):
    values=literal_fields(data)
    if 'source_id' in values:values['source_id']=sid
    return 'insert into private.discovery_'+table+'('+','.join(values)+') values ('+','.join(values.values())+') on conflict('+conflict+') do nothing;'
def require(condition,code):return 'do $$ begin if not ('+condition+") then raise exception '"+code+"'; end if; end; $$;"

sql=['-- PREPARED ONLY: Root must verify unique project ref cqgahycxekkmjgowwldo before execution.',
    '-- PUBLIC_READ only records receipt of four public research HTTP responses; it grants no dataset reuse, activation, contact publication or outreach permission.',
    '-- Source remains DISCOVERED/REVIEW_REQUIRED, disclaimerRequired/permissionReviewPending true; all raw records stay private, never Data API.',
    'begin;',"set local statement_timeout='30s';","set local lock_timeout='5s';",
    'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));',
    require('exists(select 1 from private.discovery_regions where id='+q(region_id)+' and region_key='+q(REGION)+" and state_code='MO' and region_type='CITY')",'KANSAS_REGION_SCOPE_CHANGED'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key='+q(KEY)+' and (source_version<>1 or actor_key<>'+q(ACTOR)+" or configuration->>'reviewIntent' is distinct from "+q(INTENT)+'))','KANSAS_SOURCE_INTENT_CONFLICT'),
    require('not exists(select 1 from private.discovery_source_catalog where source_key<>'+q(KEY)+' and (source_url='+q(PROPOSAL['sourceUrl'])+' or api_endpoint='+q(PROPOSAL['apiEndpoint'])+'))','KANSAS_DUPLICATE_CHANNEL'),
    require('exists(select 1 from private.discovery_source_catalog where id='+q(compass[0]['id'])+' and source_key='+q(compass[0]['key'])+' and source_version='+q(compass[0]['version'])+')','KANSAS_COMPASS_IDENTITY_CHANGED'),
    insert('source_catalog',source,'source_key,source_version')]
source_checks=' and '.join(k+' is not distinct from '+v for k,v in literal_fields(source).items())
sql.append(require('exists(select 1 from private.discovery_source_catalog where '+source_checks+')','KANSAS_SOURCE_REPLAY_DRIFT'))
route={'region_id':region_id,'source_id':None,'purpose':'DISCOVER','priority':20,
    'coverage_scope':'Kansas City, Missouri official DataKC candidate catalogue only; stale 2025-05-09 latest application, not runnable or current coverage.','actor_key':ACTOR}
sql.append(insert('region_source_routes',route,'region_id,source_id,purpose'))
sql.append(require('exists(select 1 from private.discovery_region_source_routes where source_id='+sid+' and '+
    ' and '.join(k+' is not distinct from '+v for k,v in literal_fields(route).items() if k!='source_id')+')','KANSAS_ROUTE_REPLAY_DRIFT'))
for field,canonical,datatype,semantics in mappings:
    mapped={'source_id':None,'source_field':field,'canonical_field':canonical,'data_type':datatype,'semantics':semantics,'actor_key':ACTOR}
    sql.append(insert('field_mappings',mapped,'source_id,source_field'))
    sql.append(require('exists(select 1 from private.discovery_field_mappings where source_id='+sid+' and '+
        ' and '.join(k+' is not distinct from '+v for k,v in literal_fields(mapped).items() if k!='source_id')+')','KANSAS_MAPPING_REPLAY_DRIFT'))
records=[]
for entry,body in captures:
    rid='CATALOG:'+entry['kind']+':ntw8-aacc:20261210'
    payload={'format':'HTTP_RESPONSE_BODY_BASE64_V1','body':base64.b64encode(body).decode(),
        'bytes':len(body),'httpStatus':200,'method':'GET','kind':entry['kind'],
        'reviewIntent':INTENT,'sourcePermissionStatus':'REVIEW_REQUIRED','datasetActivationAuthorized':False,
        'captureOnly':True,'sourcePermissionReviewRequired':True,
        'permissionBasis':configuration['rawCapturePermissionScope']}
    data={'source_id':None,'source_record_id':rid,'source_url':entry['url'],'observed_at':entry['observedAt'],
        'raw_hash':entry['rawHash'],'permission_status':'PUBLIC_READ','permission_url':'https://data.kcmo.org/terms',
        'source_status':'PUBLIC_RESEARCH_RESPONSE_SOURCE_REUSE_REVIEW_REQUIRED','raw_payload':payload,'actor_key':ACTOR}
    sql.append(insert('records',data,'source_id,source_record_id,raw_hash'))
    conditions=' and '.join(k+' is not distinct from '+v for k,v in literal_fields(data).items() if k not in ('source_id','raw_payload'))
    sql.append(require('exists(select 1 from private.discovery_records where source_id='+sid+' and '+conditions+
        " and raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1' and raw_payload->>'httpStatus'='200'"+
        " and raw_payload->>'reviewIntent'="+q(INTENT)+" and raw_payload->>'sourcePermissionStatus'='REVIEW_REQUIRED'"+
        " and raw_payload->>'datasetActivationAuthorized'='false' and raw_payload->>'captureOnly'='true' and raw_payload->>'sourcePermissionReviewRequired'='true'"+
        " and raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')"+
        " and octet_length(decode(raw_payload->>'body','base64'))="+q(len(body))+')','KANSAS_RAW_REPLAY_DRIFT'))
    records.append({k:data[k] for k in ('source_record_id','source_url','observed_at','raw_hash')})
counts={'source_catalog':1,'region_source_routes':1,'field_mappings':len(mappings),'records':4}
for table,count in counts.items():
    scope='source_key='+q(KEY) if table=='source_catalog' else 'source_id='+sid
    sql.append(require('(select count(*) from private.discovery_'+table+' where '+scope+')='+str(count),'KANSAS_EXACT_SCOPE_COUNT_'+table.upper()))
for table in ('leads','contact_candidates','contact_evidence','contact_searches'):
    sql.append(require('not exists(select 1 from private.discovery_'+table+' where actor_key='+q(ACTOR)+')','KANSAS_UNAUTHORIZED_'+table.upper()))
sql.append('commit;')
content='\n'.join(sql)+'\n'
OUT.mkdir(mode=0o700,exist_ok=True);assert OUT.stat().st_mode & 0o777==0o700
def save(name,content):
    path=OUT/name
    if path.exists():assert path.read_text()==content
    else:
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as h:h.write(content)
    return path
sqlpath=save('reviewed-import-v2.local.sql',content)
readback="""-- Read-only metadata/hashes only, no body, column samples or contact values.
select jsonb_build_object('source',jsonb_build_object('key',s.source_key,'version',s.source_version,
'status',s.status,'permission',s.permission_status,'earlyLeadReady',s.early_lead_ready,
'autoRefresh',s.configuration->'autoRefresh','latestAppliedDate',s.configuration->>'latestAppliedDate',
'disclaimerRequired',s.configuration->'disclaimerRequired','permissionReviewPending',s.configuration->'permissionReviewPending',
'reviewIntent',s.configuration->>'reviewIntent'),
'routeCount',(select count(*) from private.discovery_region_source_routes x where x.source_id=s.id and x.region_id="""+q(region_id)+""" and x.purpose='DISCOVER'),
'mappingCount',(select count(*) from private.discovery_field_mappings x where x.source_id=s.id),
'rawRecords',(select jsonb_agg(jsonb_build_object('key',r.source_record_id,'hash',r.raw_hash,
'observedAt',r.observed_at,'httpStatus',r.raw_payload->>'httpStatus','capturePermission',r.permission_status,
'captureOnly',r.raw_payload->'captureOnly','sourcePermissionReviewRequired',r.raw_payload->'sourcePermissionReviewRequired',
'hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')) order by r.source_record_id)
from private.discovery_records r where r.source_id=s.id)) as result
from private.discovery_source_catalog s where s.source_key="""+q(KEY)+" and s.source_version=1;\n"
save('readback-v2.sql',readback)
plan={'status':'PREPARED_NOT_EXECUTED','projectRef':REGISTRY['projectRef'],'sourceKey':KEY,'sourceVersion':1,
    'regionId':region_id,'regionKey':REGION,'registryCapturedAt':REGISTRY['capturedAt'],
    'actor':ACTOR,'idempotencyKey':INTENT,'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
    'counts':counts,'leadContactTenantAuthWrites':0,'existingCompassWrites':0,'sourcesActivated':0,
    'latestAppliedDate':'2025-05-09','historicalAggregateRecordCount':681036,
    'sourceLifecycle':'DISCOVERED','sourcePermission':'REVIEW_REQUIRED','autoRefresh':False,'earlyLeadReady':False,
    'rawPermissionScope':configuration['rawCapturePermissionScope'],'rawPermission':'PUBLIC_READ',
    'disclaimerRequired':True,'permissionReviewPending':True,'rawCaptureOnly':True,'sourcePermissionReviewRequired':True,
    'rawDataApiExposure':False,'datasetReuseOutreachPermissionGranted':False,
    'rawRecords':records,'mappingFields':[m[0] for m in mappings],
    'sqlPath':str(sqlpath.relative_to(ROOT)),'sqlSha256':'sha256:'+sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode()),
    'readbackPath':str((OUT/'readback-v2.sql').relative_to(ROOT)),
    'validation':'OFFLINE_HASH_METADATA_SCHEMA_STATIC_REVIEW_ONLY_NO_SQL_SERVER_EXECUTION',
    'networkRequests':0,'cloudWrites':0,'gitOperations':0}
save('reviewed-plan-v2.private.json',json.dumps(plan,indent=2)+'\n')
(WORK/'kansas-source-catalog-20261210.json').write_text(json.dumps(plan,indent=2)+'\n')
print(json.dumps(plan,indent=2))
