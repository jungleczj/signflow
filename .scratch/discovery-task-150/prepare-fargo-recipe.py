"""Exact 12-row immutable reference configuration; no SQL execution."""
from pathlib import Path
from hashlib import sha256
import json,os
ROOT=Path(__file__).resolve().parents[2];P=ROOT/'private/discovery-contact-review-20261205';W=ROOT/'.scratch/discovery-task-150'
pre=json.loads((P/'task150-fargo-preflight-20261208.json').read_text())['rows'][0]['preflight']
assert pre['priorWrites']==0
base=max(pre['sources'],key=lambda row:row['source_version']);assert base['id']==76 and base['source_version']==1 and base['source_kind']=='APPLICATION'
assert pre['regions']==[{'id':69,'key':'US:ND:CITY:FARGO','type':'CITY'}]
actor='system:task150:fargo-fixed-report:20261208';intent='task150:fargo-fixed-report-v2:20261208'
headers=['Project','Address','Filed','Type','Description','Inspections','Planning','Engineering','Health','Fire']
endpoint='https://permits.fargond.gov/Dashboard.aspx?report=permitReviewsPrmtTableDiv'
manifest=json.loads((P/'task150-fargo-table-20261208/manifest.json').read_text());packet=next(x for x in manifest if x.get('kind')=='PUBLIC_REPORT_TABLE')
assert packet['status']==200
config={**base['configuration'],'ingestion_ready':True,'reason_not_ready':None,'autoRefresh':False,'candidateRule':'fargo-open-commercial-storefront-v1','scanRecipeMode':'REVIEW_ONLY','repeatableRuntimeIntent':intent,
 'scanRecipe':{'version':1,'platform':'HTML_TABLE','stream':'APPLICATIONS','idField':'Project','dateField':'Filed','dateMode':'US_DATE_ONLY','idMode':'TEXT','select':headers,'tableIndex':0,'reportScope':'CURRENT_OPEN_APPLICATIONS'},
 'api_endpoint':endpoint,'sourceDateSemantics':'SOURCE_FILED_NOMINAL_DAY','publicReadBasis':'Official portal labels these reports Open Data and explicitly supports anonymous View/Download. Public business facts only; no copyright ownership or outreach permission asserted.',
 'officialGuide':'https://www.fargond.gov/city-government/departments/inspections/commercial-building-permits-fees/project-approvals','policyUrl':'https://www.fargond.gov/terms-of-use','sampleHttpHash':packet['rawHash'],'sampleObservedAt':packet['observedAt'],'sampleReportRows':414,
 'wholeCityApplicationCompleteness':'NOT_PROVEN','signScope':'NOT_YET_CONFIGURED','contactQualification':'NOT_RUN','csvKnownMalformedRows':2,'sameStoreSignNeverExcludes':True}
def q(v):return "'"+str(v).replace("'","''")+"'"
def j(v):return q(json.dumps(v,sort_keys=True,separators=(',',':')))+'::jsonb'
target="(select id from private.discovery_source_catalog where source_key='us-nd-fargo-commercial-plan-reviews' and source_version=2)"
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='30s';",'select pg_advisory_xact_lock(hashtextextended('+q(intent)+',0));',
 'do $$ begin if not exists(select 1 from private.discovery_source_catalog where id=76 and source_version=1 and configuration='+j(base['configuration'])+") or exists(select 1 from private.discovery_source_catalog where source_key='us-nd-fargo-commercial-plan-reviews' and source_version>1 and (source_version<>2 or actor_key<>"+q(actor)+")) then raise exception 'FARGO_SOURCE_VERSION_CHANGED'; end if; end; $$;",
 'insert into private.discovery_source_catalog(source_key,source_version,source_kind,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) values('+','.join([q(base['source_key']),'2',q('APPLICATION'),q('PUBLIC_HTML_TABLE'),q('Fargo open commercial plan reviews'),q(endpoint),q(endpoint),q('Anonymous fixed published report GET; strict full-table schema, no advanced search/login; CSV rejected for malformed rows'),q('CURRENT_OPEN_COMMERCIAL_PLAN_REVIEWS'),q('LIVE_PUBLIC_REPORT_NO_PUBLISHED_SLA'),q('SAMPLE_READ'),q('VERIFIED'),q('PUBLIC_READ'),q('https://www.fargond.gov/terms-of-use'),'true','false',q('Current open report only; original Filed nominal day; no whole-city/history or sign completeness, buyer identity or supplier inference. No source activation.'),j(config),q(packet['observedAt']),q(actor)])+') on conflict(source_key,source_version) do nothing;',
 'insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key) values(69,'+target+",'DISCOVER',10,'CITY_CURRENT_OPEN_COMMERCIAL_REPORT_ONLY',"+q(actor)+') on conflict(region_id,source_id,purpose) do nothing;']
canonical=['sourceRecordId','streetAddress','appliedOn','permitWorkClass','workDescription','inspectionReviewStatus','planningReviewStatus','engineeringReviewStatus','healthReviewStatus','fireReviewStatus']
for field,dest in zip(headers,canonical):
 sem='Original MM/DD/YY source nominal date, 2000-based source years; not observed/updated/issued time' if field=='Filed' else 'Source-published '+field+'; missing values remain unknown; no buyer/contact assertion'
 sql.append('insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key) values('+target+','+','.join(q(v) for v in [field,dest,'TEXT',sem,actor])+') on conflict(source_id,source_field) do nothing;')
for table,count in [('source_catalog',1),('region_source_routes',1),('field_mappings',10)]:
 sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(actor)+')<>'+str(count)+" then raise exception 'FARGO_INSERT_COUNT_MISMATCH'; end if; end; $$;")
sql+=['commit;'];content='\n'.join(sql)+'\n';out=P/'task150-fargo-recipe-20261208';out.mkdir(mode=0o700,exist_ok=True);path=out/'reviewed-import.local.sql'
with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:handle.write(content)
plan={'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','actor':actor,'idempotencyKey':intent,'insertCounts':{'source_catalog':1,'region_source_routes':1,'field_mappings':10},'sourceActivations':0,'rawLeadContactTenantAuthSchemaWrites':0,'sourceKey':base['source_key'],'newVersion':2,'sqlSha256':sha256(content.encode()).hexdigest(),'readback':'Exact source key/version/actor/config and 1 route/10 mappings; immutable v1 preserved; shared lead/contact/raw counts unchanged'}
(W/'fargo-recipe-plan.json').write_text(json.dumps(plan,indent=2));print(json.dumps(plan))
