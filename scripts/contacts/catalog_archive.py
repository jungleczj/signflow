"""Replay public dataset directories into immutable, inactive research sources.

No networking or SQL execution. A freshly reviewed registry is compare-checked
again by emitted SQL. Catalog metadata cannot authorize permit/contact collection.
"""
from pathlib import Path
import base64
import re
from urllib.robotparser import RobotFileParser

from discovery_archive_packet import _hash,_json,_json_bytes,_instant,_private_file
from discovery_archive_sql import _render_plan,PROJECT_REF
from regional_catalog import plan,run,check

ACTOR='system:task150:regional-catalog-v1'
SCOPE='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'

def capture(directory,expected_hash):
    raw=_private_file(directory,'manifest.json').read_bytes()
    check(_hash(raw)==expected_hash,'MANIFEST_PIN')
    items=_json(raw)
    check(isinstance(items,list) and 2<=len(items)<=5,'MANIFEST_SCOPE')
    previous=None;result=[]
    for item in items:
        check(re.fullmatch(r'[0-9a-f]{64}[.]response',item['rawFile']),'CAPTURE_NAME')
        body=_private_file(directory,item['rawFile']).read_bytes()
        moment=_instant(item['observedAt'])
        check(_hash(body)==item['rawHash'] and item['rawFile']==item['rawHash'][7:]+'.response'
              and len(body)==item['bytes']<=8000000 and item['status'] in (200,404)
              and (previous is None or previous<=moment),'CAPTURE')
        previous=moment
        result.append(dict(item,body=body))
    origin=result[0]['url'].removesuffix('/robots.txt')
    check(result[0]['url']==origin+'/robots.txt' and result[0]['kind']=='ROBOTS'
          and all(x['url'].startswith(origin+'/') and x['status']==200 for x in result[1:]),'ORIGIN')
    robot=RobotFileParser()
    robot.parse(result[0]['body'].decode().splitlines() if result[0]['status']==200 else ['User-agent: *','Disallow:'])
    check(all(robot.can_fetch('SignFlow-public-source-review',x['url']) for x in result[1:]),'ROBOTS')
    return result

def sql_quote(value):
    if isinstance(value,(dict,list)):
        return "'"+_json_bytes(value).decode().replace("'","''")+"'::jsonb"
    if value is None:return 'null'
    if type(value) is bool:return 'true' if value else 'false'
    if isinstance(value,int):return str(value)
    if isinstance(value,str):return "'"+value.replace("'","''")+"'"
    raise ValueError('CATALOG_ARCHIVE_LITERAL')

def source_definition(key,region_ids,entry,endpoint,kind,name,config,permission='REVIEW_REQUIRED',permission_url=None):
    return dict(source_key=key,source_version=1,source_kind=kind,channel_key='PUBLIC_DATASET_CATALOG' if kind=='CATALOG' else None,
      provider_platform='SOCRATA',name=name,source_url=entry,api_endpoint=endpoint,
      access_method='Fixed anonymous official metadata reads; registered domain and immutable field dictionary.',
      publication_stage='METADATA_DIRECTORY_ONLY' if kind=='CATALOG' else 'ISSUED_ONLY_NO_APPLICATION_DATE',
      update_frequency='UNKNOWN',verification='VERIFIED_CONTENT',status='DISCOVERED',permission_status=permission,
      permission_url=permission_url or entry,sample_readable=False,early_lead_ready=False,
      limitations='Permission and application/coverage semantics must be reviewed before permit or contact collection. Catalog is not early lead coverage.'
         if kind=='CATALOG' else 'State-issued feed contains no application date or contact fields, latest observed issue 2026-11-08, only 13 reporting jurisdictions. Baltimore City not in observed coverage.',
      configuration=dict(config,regionIds=region_ids,actor=ACTOR,organization=SCOPE),
      checked_at=config['observedAt'],actor_key=ACTOR)

def records(source,items):
    rows=[]
    for item in items:
        body=item['body']
        key='catalog-evidence:'+item['kind']+':'+item['rawHash'][7:]
        payload=dict(format='HTTP_RESPONSE_BODY_BASE64_V1',method='GET',httpStatus=item['status'],
          body=base64.b64encode(body).decode(),rawHash=item['rawHash'],url=item['url'],sourceVersion=source['source_version'],
          captureOnly=True,scope='PUBLIC_METADATA_OR_AGGREGATES_ONLY_NO_CONTACT_PUBLICATION',
          archiveReview=dict(organization=SCOPE,actor=ACTOR,rule='regional-catalog-archive-v1',idempotencyKey=key))
        rows.append(dict(source_record_id=key,source_url=item['url'],observed_at=item['observedAt'],raw_hash=item['rawHash'],
          permission_status='PUBLIC_READ',permission_url=source['permission_url'],raw_payload=payload,actor_key=ACTOR))
    return rows

def build(registry_bytes,registry_hash,directory,manifest_pins,*,maryland_directory=None,maryland_pin=None):
    check(_hash(registry_bytes)==registry_hash,'REGISTRY_PIN')
    registry=_json(registry_bytes)['rows'][0]['registry']
    check(registry['projectRef']==PROJECT_REF,'PROJECT')
    work=plan(registry);jobs=[]
    targets={x['domain']:x for x in work['targets']}
    parents={s['id']:s for s in registry['sources']}
    regions={g['id']:g for g in registry['regions']}
    check(0<len(manifest_pins)<=16,'CATALOG_SCOPE')
    for domain,pin in sorted(manifest_pins.items()):
        check(domain in targets,'UNREGISTERED_DOMAIN')
        pages=capture(directory/domain,pin)
        replay=run(targets[domain],directory,registry_hash,set(),True)
        check(replay['complete'],'INCOMPLETE_CATALOG')
        url='https://'+domain+'/api/catalog/v1'
        cfg=dict(rule='registered-socrata-catalog-v1',observedAt=pages[-1]['observedAt'],
          complete=True,datasets=replay['total'],registryInputHash=registry_hash,captureManifestHash=pin,
          publicMetadataOnly=True,earlyLeadReady=False,permitFetchAllowed=False,contactFetchAllowed=False)
        source=source_definition('catalog:socrata:'+domain,targets[domain]['regionIds'],url,url,'CATALOG',
          'Official dataset directory at '+domain,cfg)
        check(not any(s['key']==source['source_key'] or s['url']==url for s in registry['sources']),'EXISTING_SOURCE_REVIEW_VERSION')
        jobs.append(dict(source=source,records=records(source,pages),routes=[dict(region_id=i,purpose='DIRECTORY',priority=300,
          coverage_scope='Only the official portal catalog was read. Jurisdiction-wide permit and contact coverage unverified.',actor_key=ACTOR)
          for i in targets[domain]['regionIds']],parents=[parents[i] for i in targets[domain]['sourceIds']]))
    if maryland_directory:
        pages=capture(maryland_directory,maryland_pin)
        check([p['kind'] for p in pages]==['ROBOTS','SOURCE_METADATA','COVERAGE','JURISDICTIONS'],'MD_CAPTURE_SCOPE')
        metadata=_json(pages[1]['body']);summary=_json(pages[2]['body']);coverage=_json(pages[3]['body'])
        fields={x['fieldName']:x for x in metadata['columns'] if not x['fieldName'].startswith(':')}
        check(metadata['id']=='bjy7-trsw' and metadata['licenseId']=='PUBLIC_DOMAIN' and metadata['rights']==['read']
           and len(fields)==30 and {'permit_issue_date','full_jurisdiction','desc_work','site_address'}<=fields.keys()
           and not any(re.search('applic|submi|phone|email|contract|owner',f,re.I) for f in fields),'MD_METADATA')
        check(len(summary)==1 and int(summary[0]['jurisdictions'])==len(coverage)==13
           and int(summary[0]['records'])==sum(int(x['records']) for x in coverage)
           and summary[0]['latest_issued']=='2026-11-08T00:00:00.000'
           and not any(x['full_jurisdiction']=='Baltimore City' for x in coverage),'MD_COVERAGE')
        key='us-md-statewide-building-permits-hb1193'
        check(not any(s['key']==key or 'bjy7-trsw' in (s['endpoint'] or s['url']) for s in registry['sources']),'MD_DUPLICATE')
        cfg=dict(rule='md-issued-coverage-reviewed-v1',observedAt=pages[-1]['observedAt'],registryInputHash=registry_hash,
           metadataHash=pages[1]['rawHash'],manifestHash=maryland_pin,licenseId='PUBLIC_DOMAIN',
           earliestIssued=summary[0]['first_issued'],latestIssued=summary[0]['latest_issued'],
           count=int(summary[0]['records']),jurisdictions=coverage,dateSemantics='PERMIT_ISSUED_NOT_SUBMITTED',
           noApplicationDate=True,noContactFields=True,sourceDelayed=True,coverageIsFullState=False,
           candidateRule=None,publicationApproved=False,queryModes=['METADATA','AGGREGATE_COUNTS'])
        source=source_definition(key,[40],'https://opendata.maryland.gov/d/bjy7-trsw',
            'https://opendata.maryland.gov/resource/bjy7-trsw.json','ISSUED_PERMIT',
            metadata['name'],cfg,permission='PUBLIC_READ')
        check(regions[40]['key']=='US:MD','MD_REGION')
        jobs.append(dict(source=source,records=records(source,pages),routes=[dict(region_id=40,purpose='DISCOVER',priority=500,
            coverage_scope='Observed 13 jurisdictions, issued-date-only. Does not cover all Maryland or Baltimore City.',actor_key=ACTOR)],
            parents=[parents[46]],mappings=[dict(source_field=key,canonical_field='source.'+key,data_type=column['dataTypeName'],
                semantics=column.get('description') or 'Literal original field. Never substitute issuance for application.',actor_key=ACTOR)
                for key,column in fields.items()]))
    return dict(items=jobs,regions=[dict(id=i,key=regions[i]['key']) for i in sorted({r['region_id'] for j in jobs for r in j['routes']})],
                actor=ACTOR,organization=SCOPE,registryHash=registry_hash)

def refresh(prior,registry_bytes,registry_hash,directory,manifest_pins):
    """Append observations of registered directories, reuse identical prior captures.

    Source permissions/configuration remain immutable. New datasets remain
    directory observations for review. No repeated region/source discovery.
    """
    check(_hash(registry_bytes)==registry_hash,'REGISTRY_PIN')
    registry=_json(registry_bytes)['rows'][0]['registry']
    check(registry['projectRef']==PROJECT_REF and prior['actor']==ACTOR
          and prior['organization']==SCOPE,'REFRESH_SCOPE')
    latest={}
    for source in registry['sources']:
        if source['key'] not in latest or latest[source['key']]['version']<source['version']:
            latest[source['key']]=source
    previous={j['source']['source_url']:j for j in prior['items'] if j['source']['source_kind']=='CATALOG'}
    targets={t['domain']:t for t in plan(registry)['targets']}
    jobs=[]
    for domain,pin in sorted(manifest_pins.items()):
        url='https://'+domain+'/api/catalog/v1'
        check(domain in targets and url in previous,'REFRESH_UNREGISTERED')
        old=previous[url];definition=old['source'];current=latest.get(definition['source_key'])
        check(current and current['id']>0 and current['version']==definition['source_version']
           and current['status']==definition['status'] and current['permission']==definition['permission_status']
           and current['configuration']==definition['configuration'] and current['endpoint']==definition['api_endpoint']
           and current['url']==definition['source_url'],'REFRESH_SOURCE_DRIFT')
        pages=capture(directory/domain,pin)
        pending=list(pages[1:])
        def get(request):
            check(pending and pending[0]['url']==request,'REFRESH_QUERY_DRIFT')
            return _json(pending.pop(0)['body'])
        from regional_catalog import collect
        observed=collect(domain,get)
        check(observed['complete'] and not pending,'REFRESH_INCOMPLETE')
        known={tuple(v) for v in old.get('knownObservations',[])} | {
            (r['source_url'],r['raw_hash'],r['observed_at']) for r in old['records']}
        fresh=[p for p in pages if (p['url'],p['rawHash'],p['observedAt']) not in known]
        values=records(definition,fresh)
        for value in values:
            # Same bytes observed again get an additional immutable observation.
            suffix=_hash(_json_bytes([value['source_url'],value['observed_at']]))[7:23]
            value['source_record_id']+=':observation:'+suffix
            value['raw_payload']['archiveReview']['idempotencyKey']=value['source_record_id']
        known.update((p['url'],p['rawHash'],p['observedAt']) for p in pages)
        jobs.append(dict(old,records=values,parents=[current],mappings=[],
                         knownObservations=sorted(known)))
    selected={r['region_id'] for j in jobs for r in j['routes']}
    return dict(prior,items=jobs,regions=[r for r in prior['regions'] if r['id'] in selected],
                registryHash=registry_hash,refresh=True)

def append(table,data,extra=None,expr=None):
    cols=list(data)+list(extra or {})
    values=[sql_quote(v) for v in data.values()]+list((extra or {}).values())
    predicate=' and '.join('s.'+k+' is not distinct from '+sql_quote(v) for k,v in data.items())
    if expr:
        values=['v.'+key for key in data]+list((extra or {}).values())
        insertion="select "+','.join(values)+" from jsonb_populate_record(null::private."+table+","+expr+") v"
        # Compare database types, including timestamptz. JSON containment can
        # reject equal instants solely because timestamp formatting changed.
        predicate='exists(select 1 from jsonb_populate_record(null::private.'+table+','+expr+') v where '
        predicate+=' and '.join('s.'+key+' is not distinct from v.'+key for key in data)+')'
    else:
        insertion="values("+','.join(values)+")"
    if extra:predicate+=' and '+' and '.join('s.'+k+' is not distinct from '+v for k,v in extra.items())
    return (" insert into private."+table+"("+','.join(cols)+") "+insertion+" on conflict do nothing;\n"
            " get diagnostics changed=row_count; total_changes:=total_changes+changed;\n"
            " if not exists(select 1 from private."+table+" s where "+predicate+")"
            " then raise exception 'CATALOG_ARCHIVE_REPLAY_DRIFT_"+table.upper()+"'; end if;\n")

def render(packet):
    check(packet['actor']==ACTOR and packet['organization']==SCOPE and 0<len(packet['items'])<=17,'WRITE_SCOPE')
    body=" changed integer; total_changes integer:=0;\nbegin\n"
    body+=" perform pg_advisory_xact_lock(hashtextextended('system:task150:regional-catalog-v1',0));\n"
    for region in packet['regions']:
        body+=" if not exists(select 1 from private.discovery_regions where id="+str(region['id'])+" and region_key="+sql_quote(region['key'])+") then raise exception 'CATALOG_ARCHIVE_REGION_DRIFT'; end if;\n"
    for index,job in enumerate(packet['items']):
        for p in job['parents']:
            body+=" if not exists(select 1 from private.discovery_source_catalog s where s.id="+str(p['id'])+" and s.source_key="+sql_quote(p['key'])+" and s.source_version="+str(p['version'])+" and s.api_endpoint is not distinct from "+sql_quote(p['endpoint'])+" and s.permission_status="+sql_quote(p['permission'])+" and s.status="+sql_quote(p['status'])+" and 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')="+sql_quote(p['configurationHash'])+" and not exists(select 1 from private.discovery_source_catalog n where n.source_key=s.source_key and n.source_version>s.source_version)) then raise exception 'CATALOG_ARCHIVE_PARENT_SOURCE_DRIFT'; end if;\n"
        s=job['source'];sid="(select id from private.discovery_source_catalog where source_key="+sql_quote(s['source_key'])+" and source_version=1)"
        body+=" if exists(select 1 from private.discovery_source_catalog where (source_key="+sql_quote(s['source_key'])+" and source_version<>1) or (source_key<>"+sql_quote(s['source_key'])+" and (source_url="+sql_quote(s['source_url'])+" or api_endpoint="+sql_quote(s['api_endpoint'])+"))) then raise exception 'CATALOG_ARCHIVE_DUPLICATE_SOURCE'; end if;\n"
        body+=append('discovery_source_catalog',s,expr="(j#>'{items,"+str(index)+",source}')")
        for part,table in (('routes','discovery_region_source_routes'),('records','discovery_records'),('mappings','discovery_field_mappings')):
            for pos,data in enumerate(job.get(part,[])):
                expr="(j#>'{items,"+str(index)+","+part+","+str(pos)+"}')"
                body+=append(table,data,dict(source_id=sid),expr)
    body+=" perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('changed',total_changes,'sources',"+str(len(packet['items']))+",'active',0,'contacts',0,'leads',0)::text,true);\nend;"
    return _render_plan(packet,body).replace("set local lock_timeout=","set local role service_role;\nset local lock_timeout=",1)
