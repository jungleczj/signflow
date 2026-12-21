"""Review proposals for three known fixed sources; no SQL execution."""
from pathlib import Path
from hashlib import sha256
import json
import os

ROOT=Path(__file__).resolve().parents[2];P=ROOT/'private/discovery-contact-review-20261205';W=ROOT/'.scratch/discovery-task-150'
registry=json.loads((P/'task150-runtime-registry-188-20261207.json').read_text())['rows'][0]['registry']
latest={}
for source in registry['sources']:
 if source['key'] not in latest or source['version']>latest[source['key']]['version']:latest[source['key']]=source
ACTOR='system:task150:fixed-runtime-recipes:20261207';INTENT='task150:fixed-runtime-recipes-v1:20261207'
keywords=['RESTAURANT','RETAIL','STOREFRONT','COFFEE','CAFE','BAKERY','SALON','DELI']
specs=[
 ('TX-AUSTIN-PLAN-REVIEW','austin-pr-new-storefront-v1','folderrsn','applied_date','INTEGER',
 ['folderrsn','permit_number','project_name','folder_description','sub_type','work_class','status_current','applied_date','issued_date','propertyrsn','web_link'],
 "starts_with(sub_type,'C-') AND work_class in('Remodel','Addition and Remodel')",'SOURCE_PR_APPLICATION_DAY'),
 ('us-ny-nyc-dob-now-job-application-filings','nyc-initial-storefront-v2','job_filing_number','filing_date','TEXT',
 ['job_filing_number','filing_status','house_no','street_name','borough','work_on_floor','apt_condo_no_s','filing_date','first_permit_date','approved_date','signoff_date','sign','job_type','job_description','general_construction_work_type_','latitude','longitude','postcode','bin','block','lot'],
 "job_type in('Alteration','Alteration CO') AND general_construction_work_type_ = 'YES' AND job_filing_number like '%-I1' AND ("+' OR '.join("upper(job_description) like '%"+word+"%'" for word in keywords)+')','SOURCE_INITIAL_FILING_DAY'),
 ('us-ca-los-angeles-submitted-building','la-submitted-new-storefront-v1','permit_nbr','submitted_date','TEXT',None,None,'SOURCE_SUBMITTED_APPLICATION_DAY')]
def q(value):return "'"+str(value).replace("'","''")+"'"
def j(value):return q(json.dumps(value,sort_keys=True,separators=(',',':')))+'::jsonb'
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='30s';",'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));'];profiles=[]
for key,rule,identity,day,id_mode,fields,where,semantics in specs:
 source=latest[key];version=source['version']+1
 assert source['status']=='VERIFIED' and source['kind']=='APPLICATION'
 if key=='TX-AUSTIN-PLAN-REVIEW':
  metadata=json.loads((P/'task150-source-probe/TX-AUSTIN-PLAN-REVIEW-metadata.response').read_text());assert metadata['licenseId']=='USGOV_WORKS'
  assert source['permission']=='REVIEW_REQUIRED'
 else:assert source['permission']=='PUBLIC_READ'
 recipe=source['configuration'].get('scanRecipe') if fields is None else {'version':1,'platform':'SOCRATA','stream':'APPLICATIONS','idField':identity,'dateField':day,'dateMode':'NOMINAL_ISO','idMode':id_mode,'select':fields,'baseWhere':where}
 assert recipe
 config={**source['configuration'],'scanRecipe':recipe,'candidateRule':rule,'scanRecipeMode':'REVIEW_ONLY','autoRefresh':False,
         'sourceDateSemantics':semantics,'repeatableRuntimeIntent':INTENT,'sameStoreSignNeverExcludes':True}
 if key=='TX-AUSTIN-PLAN-REVIEW':config.update(declaredLicense='USGOV_WORKS',metadataHash='sha256:'+sha256((P/'task150-source-probe/TX-AUSTIN-PLAN-REVIEW-metadata.response').read_bytes()).hexdigest(),publicReadBasis='Official publisher metadata licenseId USGOV_WORKS plus ordinary anonymous API; source-declared label, not a claim every city record is a federal work or consent to outreach.')
 target='(select id from private.discovery_source_catalog where source_key='+q(key)+' and source_version='+str(version)+')'
 sql.append('do $$ begin if not exists(select 1 from private.discovery_source_catalog where id='+str(source['id'])+' and configuration='+j(source['configuration'])+') or exists(select 1 from private.discovery_source_catalog where source_key='+q(key)+' and source_version>'+str(source['version'])+' and (source_version<>'+str(version)+' or actor_key<>'+q(ACTOR)+")) then raise exception 'RUNTIME_SOURCE_VERSION_CHANGED'; end if; end; $$;")
 sql.append('insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) select source_key,'+str(version)+",source_kind,channel_key,'SOCRATA',name,source_url,api_endpoint,'Database-owned bounded keyset recipe and tested source-specific storefront classifier. Explicit REVIEW only.',publication_stage,update_frequency,'SAMPLE_READ','VERIFIED','PUBLIC_READ',"+q('https://data.austintexas.gov/d/n8ck-xkda' if key=='TX-AUSTIN-PLAN-REVIEW' else source['permissionUrl'])+",true,false,limitations,"+j(config)+',checked_at,'+q(ACTOR)+' from private.discovery_source_catalog where id='+str(source['id'])+' on conflict(source_key,source_version) do nothing;')
 sql.append('insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key) select region_id,'+target+',purpose,priority,coverage_scope,'+q(ACTOR)+' from private.discovery_region_source_routes where source_id='+str(source['id'])+" and purpose='DISCOVER' on conflict(region_id,source_id,purpose) do nothing;")
 sql.append('insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key) select '+target+',source_field,canonical_field,data_type,semantics,'+q(ACTOR)+' from private.discovery_field_mappings where source_id='+str(source['id'])+' on conflict(source_id,source_field) do nothing;')
 profiles.append({'sourceKey':key,'baseSourceId':source['id'],'oldVersion':source['version'],'newVersion':version,'candidateRule':rule,'mappingCount':sum(m['sourceId']==source['id'] for m in registry['fieldMappings']),'routeCount':sum(r['sourceId']==source['id'] and r['purpose']=='DISCOVER' for r in registry['routes']),'permission':'PUBLIC_READ','status':'VERIFIED'})
expected={'source_catalog':3,'region_source_routes':sum(r['routeCount'] for r in profiles),'field_mappings':sum(r['mappingCount'] for r in profiles)}
for table,count in expected.items():sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(ACTOR)+')<>'+str(count)+" then raise exception 'RUNTIME_PROFILE_COUNTS'; end if; end; $$;")
sql.append('commit;');content='\n'.join(sql)+'\n'
out=P/'task150-runtime-recipes-20261207';out.mkdir(mode=0o700,exist_ok=True);path=out/'reviewed-import.local.sql'
if path.exists():assert path.read_text()==content
else:
 with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(content)
plan={'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','actor':ACTOR,'idempotencyKey':INTENT,'profiles':profiles,'insertCounts':expected,'sourceActivation':0,'authTenantLeadContactProjectSchemaWrites':0,'sqlSha256':sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
(W/'runtime-recipes-plan.json').write_text(json.dumps(plan,indent=2));print(json.dumps(plan))
