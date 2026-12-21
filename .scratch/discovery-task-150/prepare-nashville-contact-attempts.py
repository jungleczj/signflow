"""Archive three actual first-party research attempts without promoting people.

Saved bytes only, no network. Brand channels do not prove the new-site buyer.
"""
from pathlib import Path
import json,base64,hashlib
ROOT=Path(__file__).resolve().parents[2];WORK=ROOT/'.scratch/discovery-task-150';OUT=ROOT/'private/discovery-contact-review-20261205/task150-nashville-archive'
ACTOR='system:task150:nashville-contact-review:20261206';REGION='US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY'
first=json.loads((WORK/'nashville-contact-summary.json').read_text())
by_key={s['key']:s for s in first['sources']}
music=json.loads((ROOT/'private/discovery-contact-review-20261205/task150-nashville-more/approved-manifest.local.json').read_text())['sources']['verified-music-home']
items=[('T2026100432','contact:visionworks-official',by_key['visionworks-home']),('T2026097164','contact:daddys-hot-chicken-official',by_key['daddys-home']),('T2026098509','contact:music-city-thrift-official',music)]
def q(value):return 'null' if value is None else "'"+str(value).replace("'","''")+"'"
def js(value):return q(json.dumps(value,ensure_ascii=False))+'::jsonb'
sql=['begin;',"set local statement_timeout='30s';","select pg_advisory_xact_lock(hashtextextended('task150-nashville-contact-attempts-20261206',0));"]
def insert(table,values):sql.append('insert into private.discovery_'+table+' ('+','.join(values)+') values ('+','.join(values.values())+') on conflict do nothing;')
for rid,key,item in items:
 assert item['httpStatus']==200 and item['policy']=='ALLOWED_BY_ROBOTS'
 raw=Path(item['rawPath']).read_bytes();digest=hashlib.sha256(raw).hexdigest();assert item['rawHash'].removeprefix('sha256:')==digest
 item={**item,'rawHash':'sha256:'+digest}
 sid='(select id from private.discovery_source_catalog where source_key='+q(key)+' and source_version=1)'
 lid='(select id from private.discovery_leads where lead_key='+q('US:TN:NASHVILLE:APPLICATION:'+rid)+')'
 insert('source_catalog',dict(source_key=q(key),source_version='1',source_kind=q('CONTACT'),provider_platform=q('MERCHANT-WEBSITE'),channel_key=q('merchant-website'),name=q('Public merchant first-party website: '+key.split(':')[-1]),source_url=q(item['url']),access_method=q('Saved anonymous first-party page, robots allowed at observation; no login or outreach'),publication_stage=q('PUBLIC_BRAND_PAGE_NEW_SITE_CONTACT_UNCONFIRMED'),verification=q('SAMPLE_READ'),status=q('VERIFIED'),permission_status=q('PUBLIC_READ'),permission_url=q(item['url'].rstrip('/')+'/robots.txt'),sample_readable='true',early_lead_ready='false',checked_at=q(item['observedAt']),limitations=q('Existing brand/branch channel only. Exact new storefront, authorized buyer and personal channel were not established; no contact published.'),configuration=js({'independenceGroup':key,'actor':ACTOR,'noContactPromotion':True}),actor_key=q(ACTOR)))
 insert('region_source_routes',dict(region_id='(select id from private.discovery_regions where region_key='+q(REGION)+')',source_id=sid,purpose=q('CONTACT'),priority='30',coverage_scope=q('This permit brand only; no extrapolation to other merchants.'),actor_key=q(ACTOR)))
 record_key='FIRST_PARTY_HOME:20261206'
 insert('records',dict(source_id=sid,source_record_id=q(record_key),source_url=q(item['url']),observed_at=q(item['observedAt']),raw_hash=q(item['rawHash']),permission_status=q('PUBLIC_READ'),permission_url=q(item['url'].rstrip('/')+'/robots.txt'),raw_payload=js({'format':'http-response-bytes-base64-v1','body':base64.b64encode(raw).decode(),'byte_count':len(raw)}),actor_key=q(ACTOR)))
 evidence='(select id from private.discovery_records where source_id='+sid+' and source_record_id='+q(record_key)+' and raw_hash='+q(item['rawHash'])+')'
 insert('contact_searches',dict(search_key=q('US:TN:NASHVILLE:APPLICATION:'+rid+':'+key+':20261206'),lead_id=lid,source_id=sid,outcome=q('AMBIGUOUS'),checked_at=q(item['observedAt']),evidence_record_id=evidence,result_count='0',notes=q('Real first-party homepage reviewed. Existing brand business channel only; no corroborated new-site decision maker. No identity, phone reachability, buyer authority or supplier-selection upgrade.'),actor_key=q(ACTOR)))
sql.append('commit;')
p=OUT/'reviewed-three-contact-attempts.local.sql';p.write_text('\n'.join(sql)+'\n');p.chmod(0o600);assert p.stat().st_size<900000
result={'sourceKeys':[i[1] for i in items],'leadKeys':['US:TN:NASHVILLE:APPLICATION:'+i[0] for i in items],'rawRecords':3,'searchAttempts':3,'outcome':'AMBIGUOUS','newPeople':0,'sourceAutoactivation':False,'sqlBytes':p.stat().st_size,'sqlSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sqlPath':str(p)}
(WORK/'nashville-contact-import-plan.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
