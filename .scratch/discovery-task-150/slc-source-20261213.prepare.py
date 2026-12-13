"""Offline source3 proposal and bounded insert-only SQL; no connection."""
from pathlib import Path
import json,sys,os
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from slc_source_review import review,load_pages
from discovery_archive_packet import _hash,_json,_json_bytes
from discovery_archive_sql import _render_plan
from catalog_archive import append,sql_quote,records
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=_json((d/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
assert registry['projectRef']=='cqgahycxekkmjgowwldo'
pins={'slc-current-source':'sha256:07df0222949fcc35c7a93c2fd1ef6f91848e2e0cd0ee2734ff06dee6bb038a00',
'slc-current-statistics-html':'sha256:56bae867a4f846bd40f23e701682f5c68fa631348796238fed82c574ec42f5ea',
'slc-service-catalog':'sha256:3efa2ab58900f150c0d8b20f70760147fc31beca932096341af86fd10ef35fdc',
'slc-published-services':'sha256:97aaebd3fcefb56deac60a326fbab843a5dd05886de63164199fc487db718e8e',
'slc-published-layers':'sha256:3218c1fb3cb079d4ffd460b0ccecf5e236f2c414b12f8652173c879cd6129e99'}
result=review(d,pins)
assert result['latestPublishedAppliedDate']=='2025-04-03' and result['matchedPublishedWindow']==0
all_pages=[];known=set()
for name,pin in pins.items():
 for page in load_pages(d/name,pin):
  key=(page['url'],page['rawHash'])
  if key not in known:all_pages.append(page);known.add(key)
assert len(all_pages)==11
old=max((s for s in registry['sources'] if s['key']=='UT-SLC-ACTIVE-BUILDING-LAYER'),key=lambda s:s['version'])
assert old['id']==321 and old['version']==2 and old['status']=='PAUSED'
actor='system:task150:slc-source-review-v3'
scope='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
intent='task150:slc-original-freshness:20261213:v3'
configuration={**old['configuration'],**result,'autoRefresh':False,'readStatus':'READABLE_STALE',
 'freshnessOutcome':'STALE_NOT_RECENT_COVERAGE','latestAppliedDate':result['latestPublishedAppliedDate'],
 'reviewIntent':intent,'sourceDateSemantics':'APPLIED_DATE_FIELD_ALIAS_NOT_YET_SUBMISSION_VERIFIED',
 'captureOnly':True,'noBusinessRecordRead':True,'contactPublicationApproved':False,
 'discoveredVia':'REGISTERED_SOURCE_HEALTH_CHECK_AND_PUBLISHED_SERVICE_CATALOG',
 'configurationInputHash':old['configurationHash'],'manifestPins':pins,'organization':scope,
 'remainingSurfaces':['APPLICATION_DETAIL','CONTACTS','ATTACHMENTS'],
 'publishedAlternativePointLayersHaveNoDateField':True}
source=dict(source_key=old['key'],source_version=3,source_kind='APPLICATION',channel_key=old['channelKey'],
 provider_platform=old['platform'],name=old['name'],source_url=old['url'],api_endpoint=old['endpoint'],
 access_method='Anonymous official same-origin REST metadata and aggregate counts, ordinary HTML policy Accept.',
 publication_stage='ACTIVE_PERMITS_LAYER_WITH_STALE_APPLICATION_DATES',update_frequency='UNKNOWN',
 verification='VERIFIED_CONTENT',status='PAUSED',permission_status='REVIEW_REQUIRED',
 permission_url=result['policyUrl'],sample_readable=False,early_lead_ready=False,
 limitations='Metadata and counts recovered. Latest published AppliedDate 2025-04-03; no current 30-day cohort. Date semantics, individual records, contacts and attachments are unverified.',
 configuration=configuration,checked_at=result['observedAt'],actor_key=actor)
raw=records(source,all_pages)
for r in raw:
 r['actor_key']=actor
 r['source_record_id']=r['source_record_id'].replace('catalog-evidence:','slc-source-review:')
 r['raw_payload']['archiveReview'].update(actor=actor,idempotencyKey=r['source_record_id'])
route=dict(region_id=89,purpose='DISCOVER',priority=10,
 coverage_scope='Known official SLC active-permits layer. Published data latest applied 2025-04-03, not current city coverage.',actor_key=actor)
fields=_json(next(p['body'] for p in all_pages if p['kind']=='SOURCE_METADATA'))['fields']
mappings=[dict(source_field=f['name'],canonical_field='source.'+f['name'],data_type=f['type'],
 semantics='Actual original '+f['alias']+' field. Metadata presence only; no person or channel value read.',actor_key=actor)
 for f in fields if f['type']!='esriFieldTypeGeometry']
packet=dict(items=[source],source=source,records=raw,route=route,mappings=mappings,parent=old,
 actor=actor,organization=scope,idempotencyKey=intent)
key=sql_quote(source['source_key'])
sid="(select id from private.discovery_source_catalog where source_key="+key+" and source_version=3)"
body=" changed integer; total_changes integer:=0;\nbegin\n"
body+=" perform pg_advisory_xact_lock(hashtextextended("+key+",0));\n"
body+=" if not exists(select 1 from private.discovery_regions where id=89 and region_key='US:UT:CITY:SALT_LAKE_CITY') then raise exception 'SLC_SOURCE_REGION_DRIFT'; end if;\n"
body+=" if not exists(select 1 from private.discovery_source_catalog where id=321 and source_key="+key+" and source_version=2 and status='PAUSED' and permission_status='REVIEW_REQUIRED' and 'sha256:'||encode(sha256(convert_to(configuration::text,'UTF8')),'hex')="+sql_quote(old['configurationHash'])+") or exists(select 1 from private.discovery_source_catalog where source_key="+key+" and source_version>3) then raise exception 'SLC_SOURCE_PARENT_DRIFT'; end if;\n"
body+=append('discovery_source_catalog',source,expr="j->'source'")
body+=append('discovery_region_source_routes',route,dict(source_id=sid),expr="j->'route'")
for i,r in enumerate(raw):body+=append('discovery_records',r,dict(source_id=sid),expr="(j#>'{records,"+str(i)+"}')")
for i,m in enumerate(mappings):body+=append('discovery_field_mappings',m,dict(source_id=sid),expr="(j#>'{mappings,"+str(i)+"}')")
body+=" perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('changed',total_changes,'sources',1,'records',11,'mappings',33,'leads',0,'contacts',0,'active',0)::text,true);\nend;"
sql=_render_plan(packet,body).replace('set local lock_timeout=','set local role service_role;\nset local lock_timeout=',1).encode()
for name,data in [('slc-source-reviewed-v2.sql',sql),('slc-source-plan-v2.private.json',_json_bytes(packet))]:
 path=d/name
 if path.exists():assert path.read_bytes()==data
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(data)
print(json.dumps(dict(evidence='OBSERVED',review=result,sourceKey=old['key'],previousVersion=2,nextVersion=3,
 sourceStatus='PAUSED',sourcePermission='REVIEW_REQUIRED',actor=actor,organization=scope,idempotencyKey=intent,
 records=len(raw),mappings=len(mappings),routes=1,sourceVersions=1,cloudWrites=0,sqlHash=_hash(sql)),indent=2))
