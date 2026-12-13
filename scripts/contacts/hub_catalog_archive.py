"""Offline official ArcGIS Hub DCAT directory archive, never business discovery.

The caller pins reviewed private captures and an explicitly reviewed official
root. Each root registers one inactive directory; feed contactPoint is ignored.
No HTTP, database execution, activation, business/contact rows or watermark.
"""
from copy import deepcopy
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import base64,gzip,re,zlib

from catalog_archive import append,records,sql_quote
from discovery_archive_packet import _hash,_json,_json_bytes,_instant,_private_file
from discovery_archive_sql import PROJECT_REF,_render_plan
from run_discovery import ScanError

RULE='official-hub-dcat-directory-v1'
ACTOR='system:task150:hub-catalog-v1'
SCOPE='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
AGENT='SignFlow-public-source-review'
MAX_BYTES=8_000_000
SOURCE_COLUMNS=set('source_key source_version source_kind channel_key provider_platform name source_url api_endpoint access_method publication_stage update_frequency verification status permission_status permission_url sample_readable early_lead_ready limitations configuration checked_at actor_key'.split())
RECORD_COLUMNS=set('source_record_id source_url observed_at raw_hash permission_status permission_url raw_payload actor_key'.split())
ROUTE_COLUMNS=set('region_id purpose priority coverage_scope actor_key'.split())

def check(ok,rule):
 if not ok:raise ScanError('HUB_CATALOG_'+rule)

def origin(url):
 try:
  p=urlsplit(url)
  check(p.scheme=='https' and p.hostname and not p.username and not p.password and p.port is None
    and not p.fragment and re.fullmatch(r'(?:[a-z0-9-]+[.])+[a-z]{2,}',p.hostname),'URL')
  return p.scheme+'://'+p.netloc
 except (TypeError,ValueError):raise ScanError('HUB_CATALOG_URL') from None

def captures(official_root,capture_sets):
 host=origin(official_root);root=urlsplit(official_root)
 check(root.path in ('/','/datasets') and not root.query,'OFFICIAL_ROOT')
 check(isinstance(capture_sets,list) and 2<=len(capture_sets)<=10,'CAPTURE_SETS')
 unique={};pins=[];roles={}
 for spec in capture_sets:
  check(spec.get('role') in ('POLICY','ENTRY','FEED','DIAGNOSTIC'),'CAPTURE_ROLE')
  directory=Path(spec['directory']);raw=_private_file(directory,'manifest.json').read_bytes()
  check(_hash(raw)==spec['manifest_hash'],'MANIFEST_HASH')
  pins.append(dict(role=spec['role'],hash=spec['manifest_hash']))
  items=_json(raw)
  check(isinstance(items,list) and 1<=len(items)<=8,'MANIFEST_SIZE')
  check(items[0]['kind'] in ('ROBOTS','CACHED_ROBOTS_REFERENCE') and items[0]['url']==host+'/robots.txt','POLICY_REFERENCE')
  previous=None
  for item in items:
   check(origin(item['url'])==host and item.get('method','GET')=='GET','READ_SCOPE')
   check(item['status'] in (200,404) and re.fullmatch('[a-f0-9]{64}[.]response',item['rawFile']),'CAPTURE_STATUS')
   body=_private_file(directory,item['rawFile']).read_bytes();moment=_instant(item['observedAt'])
   check(_hash(body)==item['rawHash'] and item['rawFile']==item['rawHash'][7:]+'.response'
      and len(body)==item['bytes']<=MAX_BYTES and (previous is None or previous<=moment),'CAPTURE_BYTES_TIME')
   previous=moment
   normalized=dict(item,body=body)
   if item['url']==host+'/robots.txt':normalized['kind']='ROBOTS'
   else:
    check(item['status']==200 or spec['role']=='DIAGNOSTIC','NON_POLICY_STATUS')
    roles.setdefault(spec['role'],[]).append(normalized)
   identity=(item['url'],item['rawHash'],item['observedAt'])
   old=unique.setdefault(identity,normalized)
   check(old['body']==body and old['status']==item['status'],'CAPTURE_CONFLICT')
 pages=sorted(unique.values(),key=lambda x:(_instant(x['observedAt']),x['url']))
 check(len(pages)<=40,'OBSERVATION_LIMIT')
 policies=[p for p in pages if p['url']==host+'/robots.txt']
 check(policies and roles.get('ENTRY') and len(roles.get('FEED',[]))==1,'REQUIRED_CAPTURES')
 check(any(p['url']==official_root for p in roles['ENTRY']),'ROOT_WAS_READ')
 for policy in policies:
  check(policy['status']==404 or re.search(rb'user-agent\s*:',policy['body'],re.I),'POLICY_CONTENT')
 for index,page in enumerate(pages):
  prior=[p for p in policies if _instant(p['observedAt'])<=_instant(page['observedAt'])]
  check(prior,'POLICY_ORDER')
  policy=prior[-1];parser=RobotFileParser()
  parser.parse(policy['body'].decode().splitlines() if policy['status']==200 else ['User-agent: *','Disallow:'])
  check(parser.can_fetch(AGENT,page['url']),'ROBOTS_DISALLOW')
  delay=parser.crawl_delay(AGENT) or 0;check(0<=delay<=3600,'CRAWL_DELAY')
  earlier=pages[:index]
  if earlier:check((_instant(page['observedAt'])-_instant(earlier[-1]['observedAt'])).total_seconds()>=delay,'CRAWL_INTERVAL')
  rate=parser.request_rate(AGENT)
  if rate:
   scoped=[p for p in pages if _instant(policy['observedAt'])<=_instant(p['observedAt'])<=_instant(page['observedAt'])]
   if len(scoped)>rate.requests:
    check((_instant(scoped[-1]['observedAt'])-_instant(scoped[-1-rate.requests]['observedAt'])).total_seconds()>=rate.seconds,'REQUEST_RATE')
 feed=roles['FEED'][0]
 check(feed['url']==host+'/api/feed/dcat-us/1.1.json' and feed['status']==200,'FEED_ENDPOINT')
 data=_json(feed['body']);items=data.get('dataset')
 check(isinstance(items,list) and len(items)<=10000 and data.get('@type')=='dcat:Catalog','DCAT_SCHEMA')
 refs=[];seen=set()
 for item in items:
  check(isinstance(item,dict) and isinstance(item.get('identifier'),str) and item['identifier']
    and isinstance(item.get('title'),str) and item['title'],'DATASET_METADATA')
  check(item['identifier'] not in seen,'DATASET_DUPLICATE');seen.add(item['identifier'])
  # No contactPoint, publisher, description, names, phones or email extraction.
  refs.append({key:item[key] for key in ('identifier','title','landingPage','license','modified','accessLevel') if key in item})
 return pages,pins,feed,refs

def decode_record_body(payload,max_bytes=MAX_BYTES):
 """Bounded one-member gzip + CRC, raw uncompressed hash, no trailing bytes."""
 check(type(max_bytes) is int and 0<max_bytes<=MAX_BYTES,'DECODE_LIMIT')
 check(isinstance(payload,dict) and isinstance(payload.get('body'),str)
   and len(payload['body'])<=MAX_BYTES*4//3+100000,'ENCODED_LIMIT')
 try:encoded=base64.b64decode(payload['body'],validate=True)
 except (KeyError,ValueError,TypeError):raise ScanError('HUB_CATALOG_RECORD_ENCODING') from None
 fmt=payload.get('format')
 if fmt=='HTTP_RESPONSE_BODY_BASE64_V1':body=encoded
 elif fmt=='HTTP_RESPONSE_BODY_BASE64_GZIP_V1':
  try:
   inflater=zlib.decompressobj(31);body=inflater.decompress(encoded,max_bytes+1)
   check(len(body)<=max_bytes and inflater.eof and not inflater.unconsumed_tail and not inflater.unused_data,'GZIP_BOUNDARY')
  except zlib.error:raise ScanError('HUB_CATALOG_GZIP_INVALID') from None
  check(payload.get('encoding')=='gzip' and payload.get('uncompressedBytes')==len(body),'GZIP_METADATA')
 else:raise ScanError('HUB_CATALOG_RECORD_FORMAT')
 check(len(body)<=max_bytes and _hash(body)==payload.get('rawHash'),'RAW_HASH')
 return body

def _records(source,pages,registry_hash):
 result=records(source,pages)
 for record,page in zip(result,pages):
  key='hub-evidence:'+_hash(_json_bytes([page['url'],page['rawHash'],page['observedAt']]))[7:]
  record.update(source_record_id=key,actor_key=ACTOR)
  payload=record['raw_payload'];payload['archiveReview']=dict(organization=SCOPE,actor=ACTOR,rule=RULE,
    idempotencyKey=key,registryInputHash=registry_hash)
  if len(page['body'])>256000:
   payload.update(format='HTTP_RESPONSE_BODY_BASE64_GZIP_V1',body=base64.b64encode(gzip.compress(page['body'],mtime=0)).decode(),
    encoding='gzip',uncompressedBytes=len(page['body']))
  check(decode_record_body(payload)==page['body'],'RECORD_REPLAY')
 return result

def build(registry_bytes,registry_hash,parent_source_id,region_id,official_root,capture_sets,existing=None):
 """One directory. existing is the prior returned packet, not a mutable cursor."""
 check(_hash(registry_bytes)==registry_hash,'REGISTRY_HASH')
 reg=_json(registry_bytes)['rows'][0]['registry'];check(reg['projectRef']==PROJECT_REF,'PROJECT')
 check(type(parent_source_id) is int and type(region_id) is int,'BINDING')
 parents=[s for s in reg['sources'] if s['id']==parent_source_id];regions=[r for r in reg['regions'] if r['id']==region_id]
 check(len(parents)==len(regions)==1,'PARENT_REGION')
 parent=parents[0];region=regions[0]
 check(parent['version']==max(s['version'] for s in reg['sources'] if s['key']==parent['key'])
   and re.fullmatch('sha256:[a-f0-9]{64}',parent['configurationHash'])
   and any(r['sourceId']==parent_source_id and r['regionId']==region_id for r in reg['routes']),'REGISTERED_PARENT')
 pages,pins,feed,refs=captures(official_root,capture_sets)
 host=origin(official_root);key='catalog:arcgis-hub:'+urlsplit(host).hostname
 definition=dict(source_key=key,source_version=1,source_kind='CATALOG',channel_key='PUBLIC_DATASET_CATALOG',
  provider_platform='ARCGIS_HUB',name='Official Hub dataset directory at '+urlsplit(host).hostname,
  source_url=official_root,api_endpoint=feed['url'],access_method='Anonymous official DCAT metadata feed; no business record reads.',
  publication_stage='METADATA_DIRECTORY_ONLY',update_frequency='UNKNOWN',verification='VERIFIED_CONTENT',
  status='DISCOVERED',permission_status='REVIEW_REQUIRED',permission_url=host+'/robots.txt',
  sample_readable=False,early_lead_ready=False,
  limitations='Directory metadata only. Date semantics, jurisdiction coverage, individual records, contact publication and reuse permission are unverified.',
  configuration=dict(rule=RULE,observedAt=feed['observedAt'],catalogHash=feed['rawHash'],datasets=len(refs),
    datasetReferences=refs,manifestPins=pins,parentSource=dict(id=parent['id'],key=parent['key'],version=parent['version']),
    regionIds=[region_id],discoveredVia='REGISTERED_PARENT_AND_EXPLICITLY_REVIEWED_OFFICIAL_HUB_ROOT',
    publicMetadataOnly=True,permitFetchAllowed=False,contactFetchAllowed=False,autoRefresh=False,
    contactPublicationApproved=False,earlyLeadReady=False,actor=ACTOR,organization=SCOPE),
  checked_at=feed['observedAt'],actor_key=ACTOR)
 current=[s for s in reg['sources'] if s['key']==key]
 check(not any(s['key']!=key and (s['url']==official_root or s.get('endpoint')==feed['url']) for s in reg['sources']),'SOURCE_ALIAS')
 route=dict(region_id=region_id,purpose='DIRECTORY',priority=300,
  coverage_scope='Only this official Hub metadata directory was read; permit and contact coverage remain unverified.',actor_key=ACTOR)
 prior_records=[];binding=None
 if current:
  check(existing and existing.get('actor')==ACTOR and len(existing.get('items',[]))==1,'EXISTING_PACKET_REQUIRED')
  old=existing['items'][0];s=max(current,key=lambda s:s['version']);definition=deepcopy(old['source'])
  check(s['version']==definition['source_version'] and s['kind']=='CATALOG' and s['status']=='DISCOVERED'
    and s['permission']=='REVIEW_REQUIRED' and s['url']==official_root and s['endpoint']==feed['url']
    and s['configuration']==definition['configuration'] and definition['configuration']['rule']==RULE
    and definition['configuration']['regionIds']==[region_id],'EXISTING_SOURCE_DRIFT')
  check(any(r['sourceId']==s['id'] and r['regionId']==region_id and r['purpose']=='DIRECTORY'
    and r['priority']==300 and r['coverageScope']==route['coverage_scope'] for r in reg['routes']),'EXISTING_ROUTE_DRIFT')
  binding=s;prior_records=old.get('allRecords',old['records'])
 else:check(existing is None,'SOURCE_NOT_COMMITTED')
 fresh=_records(definition,pages,registry_hash)
 known={r['source_record_id']:r for r in prior_records}
 pending=[];new=[]
 for row in fresh:
  old=known.get(row['source_record_id'])
  if old:
   # The prior immutable record keeps its first registry proof, even on replay.
   check(old['source_url']==row['source_url'] and old['raw_hash']==row['raw_hash']
     and old['observed_at']==row['observed_at'] and decode_record_body(old['raw_payload'])==decode_record_body(row['raw_payload']),'EXISTING_RECORD_DRIFT')
   # A prior packet is not proof of committed rows. Recheck its exact literal
   # with INSERT ON CONFLICT + equality; the DB receipt proves zero writes.
   pending.append(old)
  else:pending.append(row);new.append(row)
 job=dict(source=definition,records=pending,routes=[] if binding else [route],parents=[parent],existingSource=binding,
   allRecords=prior_records+new)
 return dict(items=[job],regions=[dict(id=region_id,key=region['key'])],actor=ACTOR,organization=SCOPE,
  registryHash=registry_hash,rule=RULE,counts=dict(newSources=0 if binding else 1,recordsToCheck=len(pending),newCaptureIdentities=len(new),
    newRoutes=0 if binding else 1,catalogDatasets=len(refs),leads=0,contacts=0,active=0))

def render(packet):
 check(packet.get('actor')==ACTOR and packet.get('organization')==SCOPE and packet.get('rule')==RULE
   and len(packet.get('items',[]))==1,'WRITE_SCOPE')
 job=packet['items'][0];s=job['source'];check(s['source_kind']=='CATALOG' and s['status']=='DISCOVERED'
   and s['permission_status']=='REVIEW_REQUIRED' and s['early_lead_ready'] is False and s['sample_readable'] is False
   and set(s)==SOURCE_COLUMNS and type(s['source_version']) is int and s['source_version']>=1
   and s['actor_key']==ACTOR and s['configuration']['rule']==RULE
   and s['configuration']['organization']==SCOPE,'INACTIVE_ONLY')
 region=packet['regions'][0]
 check(type(region['id']) is int and region['id']>0 and isinstance(region['key'],str),'WRITE_REGION')
 check(len(job['parents'])==1 and isinstance(job['records'],list) and len(job['records'])<=40
   and len(job['routes'])<=1,'WRITE_LIMIT')
 check(type(packet['counts']['newSources']) is int and packet['counts']['newSources']==(0 if job['existingSource'] else 1),'WRITE_COUNTS')
 if job['existingSource']:
  bound=job['existingSource']
  check(bound['key']==s['source_key'] and bound['version']==s['source_version']
    and bound['configuration']==s['configuration'] and bound['kind']=='CATALOG'
    and bound['status']=='DISCOVERED' and bound['permission']=='REVIEW_REQUIRED','WRITE_EXISTING_BINDING')
 check(origin(s['api_endpoint'])==origin(s['source_url']) and s['api_endpoint']==origin(s['source_url'])+'/api/feed/dcat-us/1.1.json','WRITE_SOURCE_URL')
 for r in job['records']:
  payload=r['raw_payload'];review=payload.get('archiveReview',{})
  check(set(r)==RECORD_COLUMNS and r['actor_key']==ACTOR and r['raw_hash']==payload['rawHash']
    and re.fullmatch('hub-evidence:[a-f0-9]{64}',r['source_record_id']) and r['permission_status']=='PUBLIC_READ'
    and payload.get('method')=='GET' and payload.get('httpStatus') in (200,404) and payload.get('captureOnly') is True
    and origin(r['source_url'])==origin(s['source_url']) and payload.get('url')==r['source_url']
    and payload.get('sourceVersion')==s['source_version']
    and review.get('organization')==SCOPE and review.get('actor')==ACTOR and review.get('rule')==RULE
    and review.get('idempotencyKey')==r['source_record_id'] and decode_record_body(payload) is not None,'WRITE_RECORD')
  _instant(r['observed_at'])
 for r in job['routes']:
  check(set(r)==ROUTE_COLUMNS and r['region_id']==region['id'] and r['purpose']=='DIRECTORY'
    and r['priority']==300 and r['actor_key']==ACTOR,'WRITE_ROUTE')
 body=" changed integer; total_changes integer:=0;\nbegin\n"
 body+=" perform pg_advisory_xact_lock(hashtextextended("+sql_quote(s['source_key'])+",0));\n"
 body+=" if not exists(select 1 from private.discovery_regions where id="+str(region['id'])+" and region_key="+sql_quote(region['key'])+") then raise exception 'HUB_CATALOG_REGION_DRIFT'; end if;\n"
 for p in job['parents']+([job['existingSource']] if job['existingSource'] else []):
  check(type(p['id']) is int and p['id']>0 and type(p['version']) is int and p['version']>=1
    and re.fullmatch('sha256:[a-f0-9]{64}',p['configurationHash']),'WRITE_PARENT')
  body+=" if not exists(select 1 from private.discovery_source_catalog s where s.id="+str(p['id'])+" and s.source_key="+sql_quote(p['key'])+" and s.source_version="+str(p['version'])+" and s.permission_status="+sql_quote(p['permission'])+" and s.status="+sql_quote(p['status'])+" and 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')="+sql_quote(p['configurationHash'])+" and not exists(select 1 from private.discovery_source_catalog n where n.source_key=s.source_key and n.source_version>s.source_version)) then raise exception 'HUB_CATALOG_PARENT_DRIFT'; end if;\n"
 if not job['existingSource']:
  body+=" if exists(select 1 from private.discovery_source_catalog where source_key="+sql_quote(s['source_key'])+" and source_version<>1 or source_key<>"+sql_quote(s['source_key'])+" and (source_url="+sql_quote(s['source_url'])+" or api_endpoint="+sql_quote(s['api_endpoint'])+")) then raise exception 'HUB_CATALOG_SOURCE_ALIAS'; end if;\n"
  body+=append('discovery_source_catalog',s,expr="(j#>'{items,0,source}')")
 sid="(select id from private.discovery_source_catalog where source_key="+sql_quote(s['source_key'])+" and source_version="+str(s['source_version'])+")"
 for part,table in (('routes','discovery_region_source_routes'),('records','discovery_records')):
  for i,row in enumerate(job[part]):body+=append(table,row,dict(source_id=sid),expr="(j#>'{items,0,"+part+","+str(i)+"}')")
 body+=" perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('changed',total_changes,'sources',"+str(packet['counts']['newSources'])+",'records',"+str(len(job['records']))+",'routes',"+str(len(job['routes']))+",'leads',0,'contacts',0,'active',0)::text,true);\nend;"
 return _render_plan(packet,body).replace('set local lock_timeout=','set local role service_role;\nset local lock_timeout=',1)
