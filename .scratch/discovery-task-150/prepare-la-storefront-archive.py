"""Prepare bounded non-personal LA research facts. Does not execute SQL."""
from pathlib import Path
from datetime import date
from hashlib import sha256
import base64
import json
import math
import os
import re
import sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from los_angeles_storefront import review_storefront_application,permit_address
P=ROOT/'private/discovery-contact-review-20261205';W=ROOT/'.scratch/discovery-task-150'
registry=json.loads((P/'task150-registry-after-seattle-recipe-20261207.json').read_text())['rows'][0]['registry']
region=next(row for row in registry['regions'] if row['key']=='US:CA:CITY:LOS_ANGELES');assert region['type']=='CITY' and region['stateCode']=='CA'
ohio=next(row for row in registry['regions'] if row['key']=='US:OH:CITY:COLUMBUS')
man=json.loads((P/'task150-additional-city-review-20261207/la/requests.json').read_text());entries={row['name']:row for row in man};assert len(man)==12
def raw(entry):
    data=(ROOT/entry['rawPath']).read_bytes();assert entry['rawHash']=='sha256:'+sha256(data).hexdigest();return data
def decoded(label):return json.loads(raw(entries[label]))
assert decoded('active-business-identity-metadata')['licenseId']=='CC0_10'
assert decoded('source-metadata')['id']=='gwh9-jnip'
cohort=[]
for entry in man:
    if entry['name'].startswith('commercial-cohort-page-'):
        for index,row in enumerate(json.loads(raw(entry))):cohort.append((row,entry,index))
assert len(cohort)==260
qualified=[(row,entry,index,review_storefront_application(row,date(2026,11,8),date(2026,12,8))) for row,entry,index in cohort]
qualified=[item for item in qualified if item[3]];assert len(qualified)==17
assert not any(re.search(r'[^\s@]+@[^\s@]+\.[^\s@]+|\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}',row.get('work_desc','')) for row,_,_ in cohort)
signs=decoded('candidate-sign-exact-address-groups');assert len(signs)<100
oh_attempt=json.loads((P/'task150-additional-city-review-20261207/columbus/requests.json').read_text())[0];assert oh_attempt['status']==522
ACTOR='system:task150:la-submitted-reviewed:20261207';INTENT='task150:la-submitted-reviewed-v1:20261207'
APP='us-ca-los-angeles-submitted-building';SIGN='us-ca-los-angeles-submitted-signs';IDENTITY='contact:la-business-registration';OH='OH-COLUMBUS-GIS-PERMIT-CATALOG'
def q(value):return 'null' if value is None else "'"+str(value).replace("'","''")+"'"
def j(value):return q(json.dumps(value,sort_keys=True,separators=(',',':')))+'::jsonb'
def sid(key):return '(select id from private.discovery_source_catalog where source_key='+q(key)+' and source_version=1)'
def rid(key,record_id,raw_hash):return '(select id from private.discovery_records where source_id='+sid(key)+' and source_record_id='+q(record_id)+' and raw_hash='+q(raw_hash)+')'
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='45s';",'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));'];counts={}
def insert(table,values):
    counts[table]=counts.get(table,0)+1
    sql.append('insert into private.discovery_'+table+' ('+','.join(values)+') values ('+','.join(values.values())+') on conflict do nothing;')
for key in [APP,SIGN,IDENTITY,OH]:
    sql.append('do $$ begin if exists(select 1 from private.discovery_source_catalog where source_key='+q(key)+' and (source_version<>1 or actor_key<>'+q(ACTOR)+")) then raise exception 'LA_SOURCE_VERSION_CONFLICT'; end if; end; $$;")
sql.append('do $$ begin if not exists(select 1 from private.discovery_regions where id='+str(region['id'])+" and region_key='US:CA:CITY:LOS_ANGELES' and state_code='CA') then raise exception 'LA_REGION_CHANGED'; end if; end; $$;")
common={'reviewIntent':INTENT,'autoRefresh':False,'declaredLicense':'APPROVED','readPermissionNotCopyrightClaim':True,'supplierSelection':'UNKNOWN','buyerAuthority':'UNKNOWN','sourceUpdatedThrough':'2026-11-28','sourceDelayed':True,'sameStoreSignNeverExcludes':True}
recipe={'version':1,'platform':'SOCRATA','stream':'APPLICATIONS','idField':'permit_nbr','dateField':'submitted_date','dateMode':'NOMINAL_ISO','idMode':'TEXT',
 'select':['permit_nbr','primary_address','zip_code','pin_nbr','apn','permit_type','permit_sub_type','use_desc','submitted_date','issue_date','cofo_date','status_desc','lat','lon','work_desc','refresh_time'],
 'baseWhere':"permit_type = 'Bldg-Alter/Repair' AND permit_sub_type = 'Commercial'"}
sources=[
 (APP,'APPLICATION',None,'Los Angeles Department of Building and Safety','https://data.lacity.org/d/gwh9-jnip','https://data.lacity.org/resource/gwh9-jnip.json','SUBMITTED_APPLICATIONS_MIXED_LIFECYCLE','VERIFIED','PUBLIC_READ',{'scanRecipe':recipe,'sourceDateSemantics':'SOURCE_SUBMITTED_APPLICATION_DAY','scanRecipeMode':'REVIEW_ONLY','capturedCommercialCohort':260,'candidateCount':17,'datasetLicenseId':None,'permissionBasis':'Official public dataset and https://data.lacity.org/terms-of-use; non-personal commercial permit facts only.'}),
 (SIGN,'SIGN_APPLICATION',None,'Los Angeles Department of Building and Safety','https://data.lacity.org/d/gwh9-jnip','https://data.lacity.org/resource/gwh9-jnip.json','SUBMITTED_SIGNS_PENDING_AND_ISSUED_FROM_2020','VERIFIED','PUBLIC_READ',{'signHistoryScope':'ALL_PUBLISHED_2020_PLUS','exactAddressNotSameTenant':True,'sourceDateSemantics':'SOURCE_SUBMITTED_APPLICATION_DAY'}),
 (IDENTITY,'IDENTITY','BUSINESS_REGISTRY','Los Angeles Office of Finance active business registrations','https://data.lacity.org/d/6rrh-rzua','https://data.lacity.org/resource/6rrh-rzua.json','REGISTERED_BUSINESS_NOT_CONFIRMED_CURRENT_NEW_TENANT','VERIFIED','PUBLIC_READ',{'declaredLicense':'CC0_10','sourceUpdatedThrough':'2026-11-16','activeDoesNotProveStillTrading':True,'personalIdentityOrContactPublicationApproved':False,'identityLookupTruncated':True,'contactValuesArchived':0}),
 (OH,'CATALOG',None,'City of Columbus GIS permit layer catalogue','https://gis.columbus.gov/arcgis/rest/services/Applications/Neighborhood/MapServer/layers',None,'UNCONFIRMED_UNAVAILABLE_BEFORE_RECORD_READ','PAUSED','REVIEW_REQUIRED',{'readStatus':'UNAVAILABLE','httpStatus':522,'requestUrl':oh_attempt['url'],'responseHash':oh_attempt['rawHash'],'recordsRequested':False})]
for key,kind,channel,name,url,api,stage,status,permission,extra in sources:
    insert('source_catalog',dict(source_key=q(key),source_version='1',source_kind=q(kind),channel_key=q(channel),provider_platform=q('SOCRATA' if key!=OH else 'ARCGIS_MAPSERVER'),name=q(name),source_url=q(url),api_endpoint=q(api),access_method=q('Fixed official read-only source; bounded saved HTTP responses, reviewed fields. No person/contact fields published.'),publication_stage=q(stage),update_frequency=q('MONTHLY' if key==IDENTITY else 'UNKNOWN'),verification=q('URL_ONLY' if key==OH else 'SAMPLE_READ'),status=q(status),permission_status=q(permission),permission_url=q('https://data.lacity.org/terms-of-use' if key in (APP,SIGN) else url),sample_readable='false' if key==OH else 'true',early_lead_ready='false',limitations=q('Published snapshot is delayed; parcel/address matching does not establish a new tenant, an open supplier decision, future sign requirements, or a buyer contact. Identity prefix read was truncated; do not report NOT_FOUND.' if key!=OH else 'Robots request HTTP522. No record read. Not zero opportunities.'),configuration=j({**common,**extra}),checked_at=q(oh_attempt['observedAt'] if key==OH else entries['candidate-sign-exact-address-groups']['observedAt']),actor_key=q(ACTOR)))
for key,region_id,purpose in [(APP,region['id'],'DISCOVER'),(SIGN,region['id'],'SIGN_EXCLUSION'),(IDENTITY,region['id'],'IDENTITY'),(OH,ohio['id'],'DIRECTORY')]:
    insert('region_source_routes',dict(region_id=str(region_id),source_id=sid(key),purpose=q(purpose),priority='10',coverage_scope=q('Exact saved city scope only; sign matching lowers priority and never excludes. Not complete current city coverage.'),actor_key=q(ACTOR)))
for key,fields in [(APP,[('permit_nbr','permit_number'),('submitted_date','applied_on'),('primary_address','address'),('work_desc','source_scope'),('status_desc','source_status'),('issue_date','issued_on')]),(SIGN,[('permit_nbr','source_record_id'),('submitted_date','applied_on'),('primary_address','address'),('status_desc','source_status')]),(IDENTITY,[('location_account','source_record_id'),('dba_name','business_name'),('street_address','address'),('location_start_date','registered_start_day')])]:
    for field,canonical in fields:insert('field_mappings',dict(source_id=sid(key),source_field=q(field),canonical_field=q(canonical),data_type=q('text'),semantics=q('Actual published field; application day remains nominal. Company/address data is not a personal buyer identity.'),actor_key=q(ACTOR)))
sign_entry=entries['candidate-sign-exact-address-groups']
sign_id='EXACT_SOURCE_ADDRESS_SCOPE:17:20261108:20261208'
insert('records',dict(source_id=sid(SIGN),source_record_id=q(sign_id),source_url=q(sign_entry['url']),observed_at=q(sign_entry['observedAt']),raw_hash=q(sign_entry['rawHash']),permission_status=q('PUBLIC_READ'),permission_url=q('https://data.lacity.org/terms-of-use'),raw_payload=j({'format':'http-response-bytes-base64-v1','body':base64.b64encode(raw(sign_entry)).decode(),'byte_count':sign_entry['bytes']}),actor_key=q(ACTOR)))
for row,entry,index,facts in qualified:
    permit=row['permit_nbr'];address=permit_address(row['primary_address']);record_id=permit
    payload={'format':'http-response-bytes-base64-v1','body':base64.b64encode(raw(entry)).decode(),'byte_count':entry['bytes'],'selection':{'permit_nbr':permit,'jsonArrayIndex':index,'originalRequestRowCount':len(json.loads(raw(entry)))}}
    insert('records',dict(source_id=sid(APP),source_record_id=q(record_id),source_url=q(entry['url']),observed_at=q(entry['observedAt']),raw_hash=q(entry['rawHash']),permission_status=q('PUBLIC_READ'),permission_url=q('https://data.lacity.org/terms-of-use'),applied_on=q(facts['appliedOn']),issued_on=q(row.get('issue_date','')[:10] or None),source_status=q(row['status_desc']),address=q(row['primary_address']),unit=q(address['unit']),city=q('Los Angeles'),state_code=q('CA'),postal_code=q(row.get('zip_code')),source_time_text=q(row['submitted_date']),raw_payload=j(payload),actor_key=q(ACTOR)))
    reference=rid(APP,record_id,entry['rawHash']);matching=next((group for group in signs if group['primary_address']==row['primary_address']),None)
    evidence={'status':'DELAYED_EXACT_SOURCE_ADDRESS_SCOPE_SAME_TENANT_UNCONFIRMED','sign_construction_rows':int(matching['rows']) if matching else 0,'scopeHistory':'ALL_PUBLISHED_FROM_2020','sourceUpdatedThrough':'2026-11-28','sourceDelayed':True,'sameTenantSignMatch':'UNKNOWN','signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','sourceQueryUrl':sign_entry['url']}
    evidence_sql=j(evidence)+"||jsonb_build_object('recordRefs',jsonb_build_object('signScope',"+rid(SIGN,sign_id,sign_entry['rawHash'])+'))'
    def coordinate(key):
        try:value=float(row.get(key))
        except (TypeError,ValueError):return 'null'
        return str(value) if math.isfinite(value) and ((32<value<43) if key=='lat' else (-125<value<-113)) else 'null'
    insert('leads',dict(lead_key=q('US:CA:LOS_ANGELES:SUBMITTED:'+permit),region_id=str(region['id']),renovation_record_id=reference,business_name='null',identity_status=q('UNKNOWN'),address=q(row['primary_address']),unit=q(address['unit']),planned_use=q(facts['plannedUse']),applied_on=q(facts['appliedOn']),sign_check_status=q('AMBIGUOUS'),sign_checked_at=q(sign_entry['observedAt']),sign_check_evidence=evidence_sql,supplier_selection=q('UNKNOWN'),qualification_version=q(facts['ruleVersion']),actor_key=q(ACTOR),permit_number=q(permit),permit_type=q(row['permit_type']),work_class=q('Commercial interior alteration'),scope_description=q(facts['publicScope']+' Published source snapshot reports refresh through November 28, 2026; later filings may be missing.'),city=q('Los Angeles'),state_code=q('CA'),postal_code=q(row.get('zip_code')),postal_status=q('UNKNOWN'),postal_notes=q('Published permit ZIP and source address retained; no independent postal or new-tenant suite verification.'),latitude=coordinate('lat'),longitude=coordinate('lon'),industry_label=q(facts['industryLabel']),field_record_id=reference,address_record_id=reference))
sql.append("update private.discovery_regions set coverage_status='PARTIAL',coverage_notes='Published LA submitted application snapshot through2026-11-28, complete bounded recent commercial-alteration cohort260 and17 new storefront-use candidates. New tenant and buyer unconfirmed; sign scope delayed and ambiguous.',checked_at="+q(sign_entry['observedAt'])+',actor_key='+q(ACTOR)+' where id='+str(region['id'])+" and region_key='US:CA:CITY:LOS_ANGELES';")
for table,count in counts.items():sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(ACTOR)+')<>'+str(count)+" then raise exception 'LA_IMPORT_SCOPE_COUNTS'; end if; end; $$;")
sql.append('commit;');content='\n'.join(sql)+'\n'
out=P/'task150-la-reviewed-archive-20261207';out.mkdir(mode=0o700,exist_ok=True);path=out/'reviewed-import.local.sql'
if path.exists():assert path.read_text()==content
else:
    with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:handle.write(content)
plan={'projectRef':'cqgahycxekkmjgowwldo','actor':ACTOR,'idempotencyKey':INTENT,'organization':'NOT_APPLICABLE_SHARED_PUBLIC_RESEARCH',
 'insertCounts':counts,'regionUpdates':1,'newLeads':17,'newContactCandidates':0,'newQualifiedContacts':0,'newActiveSources':0,
 'actualCompanyNamesPublished':0,'allIdentityBuyerSupplierUnknown':True,'sameStoreSignNeverExcludes':True,'sourceDelayedThrough':'2026-11-28',
 'rawPagesValidated':3,'cohortRows':260,'originalSelectedPersonalColumns':0,'authTenantProjectSchemaOrOutreachWrites':False,'sqlSha256':sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
(W/'la-reviewed-archive-plan.json').write_text(json.dumps(plan,indent=2));print(json.dumps(plan))
