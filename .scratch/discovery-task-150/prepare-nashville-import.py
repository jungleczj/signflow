"""Prepare, do not execute, a three-lead scoped archive import.

Uses actual captured bytes. Source access now paused after a later robots403;
no new source requests, account enumeration, contacts or Projects are created.
"""
import base64,hashlib,json,sys,re
from pathlib import Path
from datetime import date,datetime,timezone
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from nashville_storefront import review_pending_storefront
WORK=ROOT/'.scratch/discovery-task-150';PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-nashville-archive'
ACTOR='system:task150:nashville-reviewed:20261206';REGION='US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY'
TERMS='https://www.nashville.gov/departments/government/terms-service'
def q(value):
 if value is None:return 'null'
 if isinstance(value,bool):return 'true' if value else 'false'
 if isinstance(value,(int,float)):return str(value)
 return "'"+str(value).replace("'","''")+"'"
def js(value):return q(json.dumps(value,ensure_ascii=False))+'::jsonb'
sql=['begin;',"set local statement_timeout='30s';","select pg_advisory_xact_lock(hashtextextended('task150-nashville-reviewed-20261206',0));"]
def insert(table,values):
 sql.append('insert into private.discovery_'+table+' ('+','.join(values)+') values ('+','.join(values.values())+') on conflict do nothing;')
def sid(key,version):return '(select id from private.discovery_source_catalog where source_key='+q(key)+' and source_version='+str(version)+')'
def region():return '(select id from private.discovery_regions where region_key='+q(REGION)+')'
def source(key,version,kind,name,url,endpoint,stage,permission_evidence):
 policy=PRIVATE/'official-terms-rendered.local.json'
 assert 'Excluding publicly available data' in policy.read_text() and 'Open Data Portal' in policy.read_text()
 insert('source_catalog',dict(source_key=q(key),source_version=str(version),source_kind=q(kind),provider_platform=q('ArcGIS FeatureServer' if endpoint else 'OFFICIAL_POLICY'),name=q(name),source_url=q(url),api_endpoint=q(endpoint),access_method=q('Reviewed saved anonymous public response; no background activation.'),publication_stage=q(stage),verification=q('SAMPLE_READ'),status=q('PAUSED'),permission_status=q('PUBLIC_READ'),permission_url=q(TERMS),sample_readable='true',early_lead_ready='false',checked_at=q(permission_evidence),limitations=q('Snapshot archive only. Subsequent services2.arcgis.com robots endpoint returned403; new automatic reads paused. Date_Entered is an entry day, not guaranteed submission time. No procurement claim.'),configuration=js({'rule':'nashville-new-storefront-v1','actor':ACTOR,'raw_snapshot_immutable':True,'auto_refresh':False,'permission_evidence_hash':'sha256:'+hashlib.sha256(policy.read_bytes()).hexdigest(),'permission_evidence_format':'web-tool-rendered-extraction-json-v1'}),actor_key=q(ACTOR)))
def record(key,version,record_id,meta,extras=None,kind='http-response-bytes-base64-v1'):
 raw=Path(meta['rawPath']).read_bytes();digest='sha256:'+hashlib.sha256(raw).hexdigest();assert digest==meta['rawHash']
 values=dict(source_id=sid(key,version),source_record_id=q(record_id),source_url=q(meta['url']),observed_at=q(meta['observedAt']),raw_hash=q(digest),permission_status=q('PUBLIC_READ'),permission_url=q(TERMS),raw_payload=js({'format':kind,'body':base64.b64encode(raw).decode(),'byte_count':len(raw)}),actor_key=q(ACTOR))
 values.update({k:q(v) for k,v in (extras or {}).items()});insert('records',values)
 return '(select id from private.discovery_records where source_id='+sid(key,version)+' and source_record_id='+q(record_id)+' and raw_hash='+q(digest)+')'
meta=json.loads((ROOT/'private/discovery-contact-review-20261205/task150-nashville-qualified/manifest.local.json').read_text())[0]
raw=json.loads(Path(meta['rawPath']).read_text());assert not raw.get('exceededTransferLimit')
parcel_metas=json.loads((ROOT/'private/discovery-contact-review-20261205/task150-nashville-parcels/manifest.local.json').read_text())
cohort={r['recordId']:r for r in json.loads((WORK/'nashville-review-summary.json').read_text())['items']}
parcel={r['recordId']:r for r in json.loads((WORK/'nashville-parcel-signs.json').read_text())['items']}
brand={'T2026100432':'Visionworks','T2026098509':'Music City Thrift','T2026097164':"Daddy's Hot Chicken"}
selected=[]
for feature in raw['features']:
 row=feature['attributes'];key=row['Permit__'];review=review_pending_storefront(row,date(2026,11,7),date(2026,12,7))
 if review and key in cohort and not parcel[key]['parcelSignCount']:selected.append((row,review))
assert {r['Permit__'] for r,_ in selected}==set(brand),'COHORT_CHANGED_REVIEW_REQUIRED'
app_key='TN-NASHVILLE-APPLICATIONS';issued_key='TN-NASHVILLE-SIGNS-ISSUED'
source(app_key,2,'APPLICATION','Nashville and Davidson County pending building applications','https://data.nashville.gov/datasets/building-permit-applications',meta['url'].split('?')[0],'ACTIVE_APPLICATIONS_NOT_YET_ISSUED',meta['observedAt'])
source(issued_key,1,'ISSUED_PERMIT','Nashville and Davidson County issued signs','https://data.nashville.gov/',parcel_metas[1]['url'].split('?')[0],'ISSUED_SIGN_HISTORY_NOT_APPLICATION_DISCOVERY',parcel_metas[1]['observedAt'])
for key,version,purpose in [(app_key,2,'DISCOVER'),(app_key,2,'SIGN_EXCLUSION'),(issued_key,1,'SIGN_EXCLUSION')]:
 insert('region_source_routes',dict(region_id=region(),source_id=sid(key,version),purpose=q(purpose),priority='20',coverage_scope=q('Nashville and Davidson County published scope only; not statewide Tennessee.'),actor_key=q(ACTOR)))
sign_records=[]
for item in parcel_metas:
 key,version=(app_key,2) if item['source']=='pending' else (issued_key,1)
 sign_records.append(record(key,version,'TASK150:PARCEL:SIGN:'+item['source'].upper()+':20261206',item))
for field,canonical,semantics in [('Permit__','permit_number','Temporary/source application identifier'),('Date_Entered','applied_on','Source entry day in published UTC metadata; not claimed exact submission instant'),('Purpose','raw_scope','Original private scope may contain POC; never project verbatim'),('Parcel','parcel_id','Same building key; unit/tenant still separately reviewed'),('Address','address','Published address, source spelling retained'),('Date_Issued','issued_on','Null means not issued within this source projection')]:
 insert('field_mappings',dict(source_id=sid(app_key,2),source_field=q(field),canonical_field=q(canonical),data_type=q('text'),semantics=q(semantics),actor_key=q(ACTOR)))
for row,review in selected:
 rid=row['Permit__'];assert brand[rid].lower() in row['Purpose'].lower()
 latitude,longitude=row['Lat'],row['Lon'];assert -90<latitude<90 and -180<longitude<180
 raw_record=record(app_key,2,rid,meta,dict(applied_on=review['appliedOn'],source_status='PENDING_NOT_ISSUED',address=row['Address'],city=row['City'],state_code='TN',postal_code=str(row['ZIP'])))
 lead_key='US:TN:NASHVILLE:APPLICATION:'+rid
 sign_evidence={'status':'NO_MATCH_IN_SCOPE','scope':{'address':row['Address'],'parcel':row['Parcel'],'unit':None},'pending_count':0,'issued_parcel_count':0,'window':'all dates published in the two captured services','completeness':'PARTIAL_PUBLIC_DATA','same_suite':'UNKNOWN','supplier_selection':'UNKNOWN','record_refs':'bound in post-import contract','source_entry_day':review['appliedOn']}
 values=dict(lead_key=q(lead_key),region_id=region(),renovation_record_id=raw_record,business_name=q(brand[rid]),identity_record_id=raw_record,identity_status=q('CANDIDATE'),address=q(row['Address']),planned_use=q(review['plannedUse']),applied_on=q(review['appliedOn']),sign_check_status=q('NO_MATCH_IN_SCOPE'),sign_checked_at=q(parcel_metas[1]['observedAt']),sign_check_evidence=js(sign_evidence),supplier_selection=q('UNKNOWN'),qualification_version=q('nashville-new-storefront-v1'),actor_key=q(ACTOR),permit_number=q(rid),permit_type=q(row['Permit_Type_Description']),work_class=q('Commercial interior renovation'),sub_type=q(row['Permit_Subtype_Description']),scope_description=q(review['publicScope']),city=q(row['City']),state_code=q('TN'),postal_code=q(str(row['ZIP'])),postal_status=q('VERIFIED'),postal_notes=q('Postal code as published in this application source; not independently geocoded.'),latitude=q(latitude),longitude=q(longitude),industry_label=q('Retail store' if 'retail' in review['plannedUse'] else 'Restaurant'),field_record_id=raw_record,address_record_id=raw_record)
 insert('leads',values)
 # The exact sign evidence FKs are stored in the scope JSON; no text-only claim.
 sql.append('update private.discovery_leads set sign_check_evidence=sign_check_evidence||jsonb_build_object(\'record_ids\',jsonb_build_array('+','.join(sign_records)+')) where lead_key='+q(lead_key)+" and qualification_version='nashville-new-storefront-v1' and actor_key="+q(ACTOR)+';')
sql.append("do $$ begin if (select count(*) from private.discovery_leads where lead_key in ("+','.join(q('US:TN:NASHVILLE:APPLICATION:'+key) for key in brand)+"))<>3 then raise exception 'NASHVILLE_SCOPE_COUNT'; end if; end; $$;")
sql.append('commit;')
out=PRIVATE/'reviewed-three-lead-import.local.sql';out.write_text('\n'.join(sql)+'\n');out.chmod(0o600)
assert out.stat().st_size<900000
summary={'label':'OUR DESIGN, prepared from OBSERVED source bytes','leadKeys':['US:TN:NASHVILLE:APPLICATION:'+key for key in brand],'brandNames':list(brand.values()),'newLeadLimit':3,'sourceVersions':{'TN-NASHVILLE-APPLICATIONS':2,'TN-NASHVILLE-SIGNS-ISSUED':1},'rawRecordLimit':5,'newContactCandidates':0,'sourceAutoactivation':False,'currentTechnicalAccess':'PAUSED_AFTER_ROBOTS_403','publication':'EARLY_CANDIDATE_NOT_CONFIRMED_BUYER','sqlBytes':out.stat().st_size,'sqlSha256':hashlib.sha256(out.read_bytes()).hexdigest(),'sqlPath':str(out),'databaseWritesByPrepare':0}
(WORK/'nashville-import-plan.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary))
