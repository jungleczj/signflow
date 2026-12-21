"""Register bounded official identity lookups; never promote co-located tenants."""
import hashlib
import json
import os
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/continuation-20261206'
build = runpy.run_path(str(ROOT / 'scripts/contacts/build-discovery-archive.py'))
insert, record, sid, lit, sql = (build[x] for x in ['insert', 'record', 'source_id', 'literal', 'SQL'])
insert.__globals__['ACTOR'] = 'system:reviewed-public-discovery:20261206'
queries = json.loads((PRIVATE/'official-address-lookups.local.json').read_text())
organics = json.loads((PRIVATE/'food-organics-query.local.json').read_text())
queries.append({'source': 'food-organics', **organics})
config = {
 'food-inspection': ('ecmv-9xxi', 'contact:austin-food-inspections', 'health_inspection', 'Austin Public Health food establishment inspection scores', 'Routine inspection records are not a complete pre-opening application registry; absent results do not prove no operator.'),
 'water-permittee': ('ux64-t7is', 'contact:austin-water-permittees', 'water_permittee', 'Austin Water active industrial user permittees', 'Active permittee roster, not pending all-stage food permits; grease system scope alone does not identify the tenant.'),
 'food-organics': ('vpcu-8r94', 'contact:austin-food-organics', 'food_permit_roster', 'Austin Resource Recovery food-permitted organics compliance roster', 'Compliance roster includes Mobile Food and existing sites, not proof of a new fixed restaurant tenant or purchasing authority.'),
}
manifest = []
for q in queries:
 assert q['state'] == 'READ'
 label = q['source']; dataset,key,channel,name,limitation = config[label]
 raw = Path(q['rawPath']).read_bytes()
 assert q['rawHash'] == 'sha256:'+hashlib.sha256(raw).hexdigest()
 rows = json.loads(raw); assert len(rows)<101
 base = 'https://data.austintexas.gov/resource/'+dataset+'.json'
 insert('source_catalog', {'source_key':key,'source_version':1,'source_kind':'IDENTITY','provider_platform':'Socrata', 'channel_key':channel,'name':name,'source_url':'https://data.austintexas.gov/d/'+dataset,'api_endpoint':base,'access_method':'Public SODA API; exact address-prefix query; limit 101 with truncation rejection','publication_stage':'EXISTING_FOOD_BUSINESS_IDENTITY','verification':'SAMPLE_READ','status':'VERIFIED','permission_status':'PUBLIC_READ','permission_url':'https://data.austintexas.gov/api/views/'+dataset+'.json','sample_readable':True,'early_lead_ready':False,'limitations':limitation,'checked_at':q['observedAt']})
 insert('region_source_routes',{'purpose':'IDENTITY','priority':30,'coverage_scope':'Austin existing business identity only; not a new tenant or contact classifier'}, {'region_id':build['region_id']('US:TX:CITY:AUSTIN'),'source_id':sid(key)})
 proof = record(key,'query:13812621:exact-address',q['url'],raw,observed_at=q['observedAt'],address='4410 E WILLIAM CANNON DR',city='Austin',state_code='TX')
 outcome = 'NOT_FOUND' if not rows else 'AMBIGUOUS'
 if label=='food-organics':
  assert len(rows)==1 and rows[0]['food_permit_type']=='Mobile Food'
  notes='One co-located Mobile Food business. Not linked to the 2026 restaurant remodel, no contact candidate or tenant identity promotion. Brand numbering differs across rosters; do not merge by address.'
 else:notes='No record in this bounded official query. Not evidence that no future tenant, application or business exists. '+limitation
 insert('contact_searches',{'search_key':'20261206:13812621:'+channel+':v1','outcome':outcome,'checked_at':q['observedAt'],'result_count':len(rows),'notes':notes},{'lead_id':"(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13812621')",'source_id':sid(key),'evidence_record_id':proof})
 insert('contact_searches',{'search_key':'20261206:13803182:catalog:'+channel,'outcome':'NOT_RUN','notes':'New fixed source route; no completed Muse lookup in this scoped import.'},{'lead_id':"(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13803182')",'source_id':sid(key)})
 manifest.append({'sourceKey':key,'outcome':outcome,'resultCount':len(rows),'candidatePromotion':False})

gate=json.loads((PRIVATE/'abc-detail-access.local.json').read_text()); assert gate['state']=='NOT_ALLOWED'
key='contact:austin-abc-details'
insert('source_catalog',{'source_key':key,'source_version':1,'source_kind':'IDENTITY','provider_platform':'AMANDA','channel_key':'permit_detail_documents','name':'Austin ABC public permit details and attachments','source_url':'https://abc.austintexas.gov/web/permit/public-search-other','access_method':'Public detail link; stop on access protection; no login, challenge completion or bypass','publication_stage':'PUBLIC_APPLICATION_DETAILS','verification':'URL_ONLY','status':'PAUSED','permission_status':'NOT_ALLOWED','permission_url':gate['url'],'sample_readable':False,'early_lead_ready':False,'limitations':'HTTP200 returned Incapsula access-control page, not permit content or attachments. Raw gate document kept privately for diagnosis, not archived as PUBLIC_READ permit evidence. Official SODA PR source remains separate and available.','checked_at':gate['observedAt']})
insert('region_source_routes',{'purpose':'IDENTITY','priority':90,'coverage_scope':'Austin public details only; automated access currently blocked'},{'region_id':build['region_id']('US:TX:CITY:AUSTIN'),'source_id':sid(key)})
insert('contact_searches',{'search_key':'20261206:13812621:abc-public-details:v1','outcome':'NOT_ALLOWED','checked_at':gate['observedAt'],'notes':'Incapsula access-control response; no permit documents read. Do not retry with alternate headers, credentials or challenge bypass.'},{'lead_id':"(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13812621')",'source_id':sid(key)})
insert('contact_searches',{'search_key':'20261206:13803182:catalog:abc-public-details','outcome':'NOT_RUN','notes':'No Muse request made; source access is paused.'},{'lead_id':"(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13803182')",'source_id':sid(key)})
sql.append('commit;')
output=PRIVATE/'official-identity-import.local.sql';output.write_text('\n'.join(sql)+'\n');os.chmod(output,0o600)
(WORK/'official-identity-manifest.json').write_text(json.dumps({'sources':manifest,'pausedAccessControlledPaths':1,'contactCandidateUpdates':0,'scopedLeadKeys':2,'sql_sha256':hashlib.sha256(output.read_bytes()).hexdigest()},indent=2))
print(json.dumps({'newReadableOfficialRoutes':3,'newPausedOfficialRoute':1,'currentRestaurantIdentified':False,'candidatePromotion':False}))
