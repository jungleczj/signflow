"""Prepare exact original contacts; no confidence computation or SQL execution."""
from pathlib import Path
from hashlib import sha256
from datetime import date
import base64
import json
import os
import re
import sys

ROOT=Path(__file__).resolve().parents[2]; P=ROOT/'private/discovery-contact-review-20261205'; W=ROOT/'.scratch/discovery-task-150'
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_application_fields import extract_application_fields, fargo_detail_link
from html_report_scan import parse_report
from fargo_storefront import review_storefront_application

D=P/'task150-fargo-primary-archive-20261209'
pref=json.loads((D/'preflight.private.json').read_text())['rows'][0]['preflight']
assert pref['refScope']=='cqgahycxekkmjgowwldo' and pref['region']==69 and pref['leadExists']==pref['intentSourceRows']==0
s=pref['source'];assert s['id']==334 and s['version']==3 and s['permission']=='PUBLIC_READ'
run=next((P/'task150-fargo-v3-first-20261208').iterdir());m=json.loads((run/'manifest.json').read_text());report=next(r for r in m if r.get('page')==1)
report_body=(run/report['rawFile']).read_bytes();assert report['rawHash']=='sha256:'+sha256(report_body).hexdigest()
app='2612-0165-NEWC'; rows=parse_report(report_body,s['configuration']['scanRecipe']['select']);row=next(r for r in rows if r['Project']==app)
facts=review_storefront_application(row,date(2026,11,9),date(2026,12,9));assert facts and facts['plannedUse']=='New fitness venue building'
url=fargo_detail_link(report_body,app)
rawdir=P/'task150-fargo-sign-and-detail-20261208';detail=next(r for r in json.loads((rawdir/'manifest.json').read_text()) if r['url']==url)
body=(rawdir/detail['rawFile']).read_bytes();assert detail['status']==200 and detail['rawHash']=='sha256:'+sha256(body).hexdigest()
extracted=extract_application_fields(body,page_url=url,kind='FARGO_PERMIT')
assert len(extracted['subjects'])==1 and extracted['subjects'][0]['role']=='CONTRACTOR'
subject=extracted['subjects'][0];assert subject['phone'] and subject['email'] and not extracted['attachments']
assert re.search(r'pickup\s+usa',row['Description'],re.I)
ACTOR='system:task150:fargo-primary:20261209'; INTENT='task150:fargo-primary-v1:20261209';KEY='us-nd-fargo-commercial-plan-reviews';LEAD='US:ND:FARGO:APPLICATION:'+app
config={**s['configuration'],'reviewIntent':INTENT,'primaryContactRecipe':{'version':1,'kind':'FARGO_PERMIT','ruleVersion':'primary-application-fields-v1','detailLink':'EXACT_REPORT_PROJECT_ANCHOR','contacts':'EXPLICIT_MAIN_TABLE_FIELDS','attachments':'VISIBLE_PUBLISHED_LINKS_ONLY','externalFallback':'MISSING_FIELDS_AFTER_PRIMARY_SURFACES','noConfidenceCalculation':True},'autoRefresh':False}

def q(v):return 'null' if v is None else "'"+str(v).replace("'","''")+"'"
def j(v):return q(json.dumps(v,sort_keys=True,separators=(',',':')))+'::jsonb'
sid='(select id from private.discovery_source_catalog where source_key='+q(KEY)+' and source_version=4)'
lid='(select id from private.discovery_leads where lead_key='+q(LEAD)+')'
def rid(record_id):return '(select id from private.discovery_records where source_id='+sid+' and source_record_id='+q(record_id)+')'
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='45s';",'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));',
     'do $$ begin if not exists(select 1 from private.discovery_source_catalog where id=334 and configuration='+j(s['configuration'])+") or not exists(select 1 from private.discovery_regions where id=69 and region_key='US:ND:CITY:FARGO') or exists(select 1 from private.discovery_source_catalog where source_key="+q(KEY)+' and source_version>3 and (source_version<>4 or actor_key<>'+q(ACTOR)+")) then raise exception 'FARGO_PRIMARY_SCOPE_CHANGED'; end if; end; $$;"]
sql.append('insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) select source_key,4,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,'+q('Fixed commercial report then its exact published application link; explicit original contact fields, no confidence score.')+',publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,false,limitations,'+j(config)+','+q(detail['observedAt'])+','+q(ACTOR)+' from private.discovery_source_catalog where id=334 on conflict(source_key,source_version) do nothing;')
sql.append('insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key) select region_id,'+sid+',purpose,priority,coverage_scope,'+q(ACTOR)+" from private.discovery_region_source_routes where source_id=334 and purpose='DISCOVER' on conflict(region_id,source_id,purpose) do nothing;")
sql.append('insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key) select '+sid+',source_field,canonical_field,data_type,semantics,'+q(ACTOR)+' from private.discovery_field_mappings where source_id=334 on conflict(source_id,source_field) do nothing;')
contacts=[]
for channel,field in [('PHONE','phone'),('EMAIL','email')]:
 contacts.append({'channel':channel,'contactValue':subject[field],'role':subject['role'],'fieldSelector':subject['fieldSelectors'][field]})
primary={**extracted,'leadKey':LEAD,'applicationRecordId':app,'contacts':contacts,'originalRoleLabel':subject.get('sourceRoleLabel'),'recordBinding':{'publishedReportUrl':report['url'],'publishedReportHash':report['rawHash'],'applicationProject':app,'actualDetailUrl':url},'confidenceComputed':False}
for record_id,entry,raw,kind in [(app,report,report_body,'APPLICATION_REPORT'),('DETAIL:5Q5S3N',detail,body,'APPLICATION_DETAIL')]:
 payload={'format':'HTTP_RESPONSE_BODY_BASE64_V1','body':base64.b64encode(raw).decode(),'bytes':len(raw),'httpStatus':200,'method':'GET','kind':kind}
 if kind=='APPLICATION_DETAIL':payload['primaryExtraction']=primary
 else:payload['selection']={'Project':app,'reportRows':len(rows),'derivedFacts':facts}
 sql.append('insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,permission_url,applied_on,source_status,address,city,state_code,source_time_text,raw_payload,actor_key) values ('+sid+','+','.join([q(record_id),q(entry['url']),q(entry['observedAt']),q(entry['rawHash']),q('PUBLIC_READ'),q(s['permissionUrl']),q(facts['appliedOn']),q('Open commercial plan review'),q(row['Address']),q('Fargo'),q('ND'),q(row['Filed']),j(payload),q(ACTOR)])+') on conflict(source_id,source_record_id,raw_hash) do nothing;')
columns={'lead_key':q(LEAD),'region_id':'69','renovation_record_id':rid(app),'business_name':q('PickUp USA Fitness'),'identity_status':q('CANDIDATE'),'address':q(row['Address']),'unit':'null','planned_use':q(facts['plannedUse']),'applied_on':q(facts['appliedOn']),'sign_check_status':q('NOT_CHECKED'),'sign_check_evidence':j({'signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','pendingSignScope':'NOT_CHECKED','sourceOpenReportNotCompleteSignHistory':True}),'supplier_selection':q('UNKNOWN'),'qualification_version':q(facts['ruleVersion']),'actor_key':q(ACTOR),'permit_number':q(app),'permit_type':q(row['Type']),'work_class':q(row['Type']),'scope_description':q('New building for PickUp USA Fitness, a private members-only basketball facility. Exact original contact role is general contractor; signage need, buying authority and supplier selection unconfirmed.'),'city':q('Fargo'),'state_code':q('ND'),'industry_label':q('Fitness venue'),'field_record_id':rid(app),'address_record_id':rid(app)}
sql.append('insert into private.discovery_leads('+','.join(columns)+') values ('+','.join(columns.values())+') on conflict(lead_key) do nothing;')
for contact in contacts:
 key=LEAD+':PRIMARY:CONTRACTOR:'+contact['channel']; cid='(select id from private.discovery_contact_candidates where candidate_key='+q(key)+')'
 vals={'candidate_key':q(key),'lead_id':lid,'candidate_kind':q('BUSINESS_CHANNEL'),'display_name':q(subject.get('name')),'business_name':q('PickUp USA Fitness'),'role_label':q('CONTRACTOR'),'channel':q(contact['channel']),'contact_value':q(contact['contactValue']),'identity_status':q('VERIFIED'),'identity_record_id':rid('DETAIL:5Q5S3N'),'authority_status':q('UNKNOWN'),'buyer_authority':q('UNKNOWN'),'reachability':q('UNKNOWN'),'confidence_level':q('CANDIDATE'),'permission_status':q('PUBLIC_BUSINESS'),'suppression_status':q('UNASSESSED'),'verification_method':q('PRIMARY_APPLICATION_RECORD'),'actor_key':q(ACTOR)}
 sql.append('insert into private.discovery_contact_candidates('+','.join(vals)+') values ('+','.join(vals.values())+') on conflict(candidate_key) do nothing;')
 for claim in ('IDENTITY','ROLE','CONTACT_VALUE'):
  sql.append('insert into private.discovery_contact_evidence(candidate_id,record_id,claim_type,first_party,independence_key,rationale,actor_key) values ('+cid+','+rid('DETAIL:5Q5S3N')+','+q(claim)+",false,'fargo-government-primary',"+q('Official original application contact field. PRIMARY_APPLICATION_RECORD: direct original fact, no confidence calculation; source role GC/CONTRACTOR; buyer authority and reachability unknown.')+','+q(ACTOR)+') on conflict(candidate_id,record_id,claim_type) do nothing;')
sql.append('insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,result_count,notes,actor_key) values ('+q(INTENT+':DETAIL_CONTACTS')+','+lid+','+sid+",'FOUND',"+q(detail['observedAt'])+','+rid('DETAIL:5Q5S3N')+',2,'+q('Original contact fields yielded one GC subject with phone and email, directly archived without score. No visible attachment links; hidden/restricted attachments not claimed checked. Supplier and buyer unknown.')+','+q(ACTOR)+') on conflict(search_key) do nothing;')
counts={'source_catalog':1,'region_source_routes':1,'field_mappings':10,'records':2,'leads':1,'contact_candidates':2,'contact_evidence':6,'contact_searches':1}
for table,n in counts.items():sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(ACTOR)+')<>'+str(n)+" then raise exception 'FARGO_PRIMARY_ARCHIVE_COUNT'; end if; end; $$;")
sql.append('commit;');content='\n'.join(sql)+'\n';f=D/'reviewed-import.local.sql'
if f.exists():assert f.read_text()==content
else:
 with os.fdopen(os.open(f,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'w') as h:h.write(content)
plan={'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','actor':ACTOR,'idempotencyKey':INTENT,'counts':counts,'subjectCount':1,'directContactRows':2,'originalRole':'GC / CONTRACTOR','confidenceComputed':False,'legacyConfidenceField':'CANDIDATE default storage compatibility only; not computed; verification_method distinguishes primary','sourceVersion':4,'requiresMigration':'20261209105432','autoRefresh':False,'tenantAuthProjectWrites':0,'sqlSha256':sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
(W/'fargo-primary-archive-plan-20261209.json').write_text(json.dumps(plan,indent=2));print(json.dumps(plan))
