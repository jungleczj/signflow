"""Bounded versioned recipe + exact source response; prepare only, never SQL execute."""
from pathlib import Path
from hashlib import sha256
import base64
import json
import os

ROOT=Path(__file__).resolve().parents[2]
PRIVATE=ROOT/'private/discovery-contact-review-20261205'
registry=json.loads((PRIVATE/'task150-current-registry-20261207.json').read_text())['rows'][0]['registry']
source=next(row for row in registry['sources'] if row['key']=='WA-SEATTLE-BUILDING-PERMITS' and row['version']==2)
assert source['id']==318 and source['permission']=='PUBLIC_READ' and source['status']=='VERIFIED'
assert len([row for row in registry['fieldMappings'] if row['sourceId']==318])==6
proposal=json.loads((ROOT/'.scratch/discovery-task-150/seattle-scan-recipe-proposal.json').read_text())
report=json.loads((ROOT/'.scratch/discovery-task-150/seattle-repeatable-review-result.json').read_text())
assert report['status']=='PASS' and report['identicalSourceRows'] and all(run['recordCount']==67 and run['allPagesComplete'] for run in report['runs'])
captures=json.loads((PRIVATE/'task150-seattle-repeatable-20261207/requests.json').read_text())
api=next(row for row in captures if row.get('sourceKey')==source['key'])
body=(ROOT/api['rawPath']).read_bytes();assert api['rawHash']=='sha256:'+sha256(body).hexdigest()
assert len(json.loads(body))==67
ACTOR='system:task150:seattle-fixed-recipe:20261207'
INTENT='task150:seattle-fixed-recipe-v3:20261207'
configuration={**source['configuration'],'scanRecipe':proposal['scanRecipe'],
 'scanRecipeMode':'REVIEW_ONLY','autoRefresh':False,
 'repeatableReadReview':{'since':'2026-11-08','throughExclusive':'2026-12-08','runs':2,'rowsEach':67,'identicalRows':True,'allPagesComplete':True,'rawHash':api['rawHash']}}
def q(value):return "'"+str(value).replace("'","''")+"'"
def j(value):return q(json.dumps(value,sort_keys=True,separators=(',',':')))+'::jsonb'
target="(select id from private.discovery_source_catalog where source_key='WA-SEATTLE-BUILDING-PERMITS' and source_version=3)"
rid='APPLICATIONS:20261108:20261208:PAGE1:'+api['rawHash'][-16:]
payload={'format':'http-response-bytes-base64-v1','body':base64.b64encode(body).decode(),'byte_count':len(body),
 'scanScope':{'regionKey':'US:WA:CITY:SEATTLE','since':'2026-11-08','throughExclusive':'2026-12-08','page':1,'rowCount':67,'allPagesComplete':True}}
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='30s';",'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));',
"do $$ begin if (select max(source_version) from private.discovery_source_catalog where source_key='WA-SEATTLE-BUILDING-PERMITS') not in (2,3) or not exists(select 1 from private.discovery_source_catalog where id=318 and source_version=2 and status='VERIFIED' and permission_status='PUBLIC_READ' and configuration="+j(source['configuration'])+") then raise exception 'SEATTLE_RECIPE_SOURCE_CHANGED'; end if;",
"if exists(select 1 from private.discovery_source_catalog where source_key='WA-SEATTLE-BUILDING-PERMITS' and source_version=3 and (actor_key<>"+q(ACTOR)+' or configuration<>'+j(configuration)+")) then raise exception 'SEATTLE_RECIPE_VERSION_CONFLICT'; end if;",
"if (select count(*) from private.discovery_field_mappings where source_id=318)<>6 or not exists(select 1 from private.discovery_region_source_routes where region_id=95 and source_id=318 and purpose='DISCOVER') then raise exception 'SEATTLE_RECIPE_ROUTE_CHANGED'; end if; end; $$;",
"insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) select source_key,3,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,'Reviewed deterministic keyset scanRecipe, source-date window and exact immutable raw response. Explicit REVIEW only.',publication_stage,update_frequency,'SAMPLE_READ','VERIFIED',permission_status,permission_url,true,false,limitations,"+j(configuration)+','+q(api['observedAt'])+','+q(ACTOR)+" from private.discovery_source_catalog where id=318 on conflict (source_key,source_version) do nothing;",
"insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key) select region_id,"+target+",purpose,priority,coverage_scope,"+q(ACTOR)+" from private.discovery_region_source_routes where region_id=95 and source_id=318 and purpose='DISCOVER' on conflict (region_id,source_id,purpose) do nothing;",
"insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key) select "+target+',source_field,canonical_field,data_type,semantics,'+q(ACTOR)+" from private.discovery_field_mappings where source_id=318 on conflict (source_id,source_field) do nothing;",
"insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,permission_url,raw_payload,actor_key) values ("+target+','+q(rid)+','+q(api['url'])+','+q(api['observedAt'])+','+q(api['rawHash'])+",'PUBLIC_READ','https://data.seattle.gov/d/76t5-zqzr',"+j(payload)+','+q(ACTOR)+") on conflict (source_id,source_record_id,raw_hash) do nothing;",
"do $$ begin if (select count(*) from private.discovery_source_catalog where actor_key="+q(ACTOR)+")<>1 or (select count(*) from private.discovery_region_source_routes where actor_key="+q(ACTOR)+")<>1 or (select count(*) from private.discovery_field_mappings where actor_key="+q(ACTOR)+")<>6 or (select count(*) from private.discovery_records where actor_key="+q(ACTOR)+")<>1 then raise exception 'SEATTLE_RECIPE_ARCHIVE_COUNTS'; end if; end; $$;",
'commit;']
out=PRIVATE/'task150-seattle-fixed-recipe-archive-20261207';out.mkdir(mode=0o700,exist_ok=True)
path=out/'reviewed-import.local.sql';content='\n'.join(sql)+'\n'
if path.exists():assert path.read_text()==content
else:
 with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:handle.write(content)
plan={'projectRef':'cqgahycxekkmjgowwldo','sourceKey':source['key'],'oldVersion':2,'newVersion':3,
 'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','actor':ACTOR,'idempotencyKey':INTENT,
 'exactInsertCounts':{'source_catalog':1,'region_source_routes':1,'field_mappings':6,'records':1},
 'newLeads':0,'newContacts':0,'sourcesActivated':0,'autoRefresh':False,'authTenantSchemaOrOutreachWrites':False,
 'rawResponseRows':67,'rawHash':api['rawHash'],'sqlSha256':sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
(ROOT/'.scratch/discovery-task-150/seattle-fixed-recipe-archive-plan.json').write_text(json.dumps(plan,indent=2));print(json.dumps(plan))
