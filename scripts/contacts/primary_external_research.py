"""PRIVATE fixed-source candidate research after a real primary attempt.

Does not change primary absence/surfaces, enable AI, publish or write a DB.
Only exact DB-routed Overture scope is supported. The default reader invokes
the tracked directory_worker.query_source public function in a bounded child;
DuckDB/httpfs remains lazy and must already be installed/configured. Captures
are explicit JSON projections, never claimed to be original HTTP/Parquet bytes.
"""
from copy import deepcopy
from datetime import datetime,timedelta,timezone
from hashlib import sha256
import argparse
import json
import math
from pathlib import Path
import re
import subprocess
import sys

SOURCE_KEY='contact:overture-places'
PROJECT='cqgahycxekkmjgowwldo'
POLICY='https://docs.overturemaps.org/attribution/'
SURFACES=('DETAIL','CONTACTS','ATTACHMENTS')


def _bytes(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
def _hash(value):return 'sha256:'+sha256(_bytes(value)).hexdigest()
def _id(value):return type(value) is int and value>0
def _text(value):return isinstance(value,str) and 0<len(value.strip())<=1000 and not re.search(r'[\x00-\x1f\x7f]',value)
def _norm(value):return ' '.join(re.findall(r'[a-z0-9]+',(value or '').lower()))


def _unit(value):
    return _norm(re.sub(r'^(?:unit|suite|ste|apt|#)\s*','',value.strip(),flags=re.I)) if isinstance(value,str) else ''


def _street(value):
    match=re.search(r'(?:^|\s)(?:unit|suite|ste|apt|#)\s*([a-z0-9-]+)\s*$',value,re.I)
    base=value[:match.start()] if match else value
    aliases={'street':'st','road':'rd','avenue':'ave','boulevard':'blvd','drive':'dr','north':'n','south':'s','east':'e','west':'w'}
    return ' '.join(aliases.get(x,x) for x in _norm(base).split()),_unit(match[1]) if match else ''


def plan_fixed_external_research(registry,binding,primary_result,site,*,review=False,suppressed=None,max_reader_calls=2):
    """Pure plan. No geometry defaults or permission inference from a failure.

source.configuration.candidateResearchScope.leadKeys must explicitly include
this archived lead. Legacy named-only/free-text scope is NOT executable.
The caller passes an explicit suppression decision; it does not clear later
organization suppression, which remains mandatory before member publication.
"""
    base={'outcome':'NOT_RUN','searchOutcome':'NOT_RUN','primaryCoverage':primary_result.get('surfaceStatus','INCOMPLETE')
        if isinstance(primary_result,dict) else 'INCOMPLETE','aiFallbackAllowed':False,'sourceExhausted':False,
        'qualifiedContacts':0,'cloudWrites':0,'archiveCommitted':False,'sourcesActivated':0,
        'readerCalls':0,'contactColumnReads':0,'candidates':[]}
    def stop(reason):return {**base,'reason':reason}
    if suppressed is True:return {**base,'outcome':'SUPPRESSED','reason':'SUPPRESSED'}
    if suppressed is not False:return stop('SUPPRESSION_CHECK_REQUIRED')
    if type(review) is not bool or type(max_reader_calls) is not int or not 1<=max_reader_calls<=2:return stop('READER_BUDGET_INVALID')
    if not all(isinstance(x,dict) for x in (registry,binding,primary_result,site)):return stop('INPUT_INVALID')
    if 'rows' in registry:
        try:registry=registry['rows'][0]['registry']
        except (KeyError,IndexError,TypeError):return stop('REGISTRY_INVALID')
    if registry.get('projectRef')!=PROJECT or any(not isinstance(registry.get(k),list) for k in ('sources','regions','routes')):return stop('REGISTRY_INVALID')
    parent=binding.get('parentRecord')
    if (not isinstance(parent,dict) or not _id(parent.get('id')) or parent['id']!=binding.get('renovationRecordId')
        or not _id(binding.get('leadId')) or not _text(parent.get('recordId'))
        or any(not _text(binding.get(k)) for k in ('leadKey','regionKey','addressNeedle','actorKey'))
        or not binding['actorKey'].startswith('system:')):return stop('PRIMARY_BINDING_INVALID')
    commands=primary_result.get('archiveCommands',[])
    if (not isinstance(commands,list) or any(not isinstance(c,dict) or c.get('leadKey')!=binding['leadKey']
            or c.get('parentRecordId')!=parent['id'] for c in commands)
        or primary_result.get('leadId',binding['leadId'])!=binding['leadId']
        or primary_result.get('sourceId',binding.get('sourceId'))!=binding.get('sourceId')):
        return stop('PRIMARY_BINDING_INVALID')
    attempts=primary_result.get('attempts',[])
    def bound_empty_read(attempt):
        return (primary_result.get('reason')=='NO_LITERAL_ORIGINAL_SUBJECT_FIELDS'
            and attempt.get('outcome')=='NOT_FOUND_ORIGINAL_FIELDS' and attempt.get('status')==200
            and re.fullmatch(r'sha256:[a-f0-9]{64}',str(attempt.get('rawHash',''))) is not None
            and str(attempt.get('contentType','')).split(';')[0].strip() in ('application/json','text/json')
            and attempt.get('boundRowRead')=={'leadId':binding['leadId'],'parentRecordId':parent['id'],
                'applicationRecordId':parent['recordId'],'sourceId':binding.get('sourceId'),
                'sourceVersion':binding.get('sourceVersion'),'rowIndex':0,'captureCommitted':True})
    if (not isinstance(attempts,list) or not any(isinstance(a,dict) and a.get('outcome') in
            ('READ','UNAVAILABLE','NOT_ALLOWED') or isinstance(a,dict) and bound_empty_read(a) for a in attempts)
        or str(primary_result.get('reason','')).startswith(('PRIMARY_ROW_','PRIMARY_RECORD','PRIMARY_ADDRESS','PRIMARY_RUN_BINDING'))):
        return stop('PRIMARY_ATTEMPT_REQUIRED')
    states=primary_result.get('surfaces')
    if (not isinstance(states,dict) or set(states)!=set(SURFACES) or any(v not in
            ('READ','NO_VISIBLE_LINKS','NOT_RUN','NOT_ALLOWED','UNAVAILABLE') for v in states.values())):return stop('PRIMARY_COVERAGE_REQUIRED')
    complete=all(v in ('READ','NO_VISIBLE_LINKS') for v in states.values())
    base['primaryCoverage']='COMPLETE_VISIBLE_SURFACES' if complete else 'INCOMPLETE'
    if complete and not primary_result.get('missingFields'):return stop('NO_UNOBTAINED_CHANNEL_WORK')
    if any(not _text(site.get(k)) for k in ('streetAddress','city','state')):return stop('SITE_REQUIRED')
    street,embedded=_street(site['streetAddress']);bound_street,bound_unit=_street(binding['addressNeedle'])
    unit=_unit(site.get('unit')) or embedded;expected_unit=_unit(binding.get('unitNeedle')) or bound_unit
    if street!=bound_street or unit!=expected_unit:return stop('SITE_BINDING_MISMATCH')
    hints=site.get('hints',[])
    if not isinstance(hints,list) or len(hints)>10 or any(not _text(h) or len(h)>120 for h in hints):return stop('IDENTITY_HINTS_INVALID')
    lon,lat=site.get('longitude'),site.get('latitude')
    if any(type(v) not in (int,float) or not math.isfinite(v) for v in (lon,lat)) or not -180<=lon<=180 or not -90<=lat<=90:return stop('EXPLICIT_COORDINATES_REQUIRED')
    versions=[s for s in registry['sources'] if isinstance(s,dict) and s.get('key')==SOURCE_KEY]
    if not versions or any(not _id(s.get('version')) or not _id(s.get('id')) for s in versions):return stop('FIXED_SOURCE_NOT_REGISTERED')
    latest=max(s['version'] for s in versions);selected=[s for s in versions if s['version']==latest]
    if len(selected)!=1:return stop('FIXED_SOURCE_VERSION_AMBIGUOUS')
    source=selected[0]
    if source.get('kind')!='CONTACT' or source.get('permission') not in ('PUBLIC_READ','APPROVED') or source.get('permissionUrl')!=POLICY:return stop('FIXED_SOURCE_NOT_PERMITTED')
    if source.get('status') not in (('DISCOVERED','VERIFIED','ACTIVE') if review else ('ACTIVE',)):return stop('SOURCE_NOT_ACTIVE')
    regions={r.get('id'):r for r in registry['regions'] if isinstance(r,dict)}
    targets=[r for r in regions.values() if r.get('key')==binding['regionKey']]
    if len(targets)!=1 or targets[0].get('type') not in ('CITY','COUNTY'):return stop('REGION_NOT_REGISTERED')
    current=targets[0];ancestors=set()
    while current:
        if current.get('id') in ancestors:return stop('REGION_PARENT_CYCLE')
        ancestors.add(current.get('id'));current=regions.get(current.get('parentId'))
    if not any(r.get('sourceId')==source['id'] and r.get('regionId') in ancestors and r.get('purpose')=='CONTACT' for r in registry['routes']):return stop('CONTACT_ROUTE_REQUIRED')
    config=source.get('configuration',{})
    if not isinstance(config,dict):return stop('SOURCE_SCOPE_REVIEW_REQUIRED')
    scope=config.get('candidateResearchScope',{})
    if not isinstance(scope,dict) or not isinstance(scope.get('leadKeys'),list) or binding['leadKey'] not in scope['leadKeys']:return stop('SOURCE_SCOPE_REVIEW_REQUIRED')
    bounds=config.get('bounds');release=config.get('release')
    if (not isinstance(bounds,list) or len(bounds)!=4 or any(type(v) not in (int,float) or not math.isfinite(v) for v in bounds)
        or not -180<=bounds[0]<bounds[2]<=180 or not -90<=bounds[1]<bounds[3]<=90
        or (bounds[2]-bounds[0])*(bounds[3]-bounds[1])>.25
        or not bounds[0]<=lon<=bounds[2] or not bounds[1]<=lat<=bounds[3]):return stop('SOURCE_SITE_OUTSIDE_REVIEW_SCOPE')
    if not isinstance(release,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}\.\d+',release):return stop('PINNED_RELEASE_REQUIRED')
    return {**base,'outcome':'FIXED_SOURCE_CANDIDATE_RESEARCH','reason':'PRIMARY_CONFIRMED_MISSING' if complete else 'PRIMARY_ATTEMPTED_INCOMPLETE_UNOBTAINED',
        'sourceId':source['id'],'sourceKey':SOURCE_KEY,'sourceVersion':source['version'],'sourceConfigurationHash':_hash(config),
        'permissionStatus':source['permission'],'permissionUrl':POLICY,'release':release,'bounds':deepcopy(bounds),
        'leadId':binding['leadId'],'leadKey':binding['leadKey'],'parentRecordId':parent['id'],'regionKey':binding['regionKey'],
        'actorKey':binding['actorKey'],'site':deepcopy(site),'unit':unit,'maximumReaderCalls':max_reader_calls,
        'primaryCoverageHash':_hash({'surfaces':states,'attempts':attempts,'fingerprint':primary_result.get('fingerprint')}),
        'unobtainedFields':deepcopy(primary_result.get('missingFields')) if complete else ['phone','email']}


class DirectoryReader:
    """Two bounded calls of tracked query_source, pinned to one source release."""
    def __init__(self,plan):self.plan=plan;self.context=None
    def _read(self,ids=None):
        command={'bounds':self.plan['bounds'],'release':self.plan['release'],'context':self.context}
        hints=self.plan['site'].get('hints',[])
        if len(hints)==1:command['name']=hints[0]
        if ids is not None:command['ids']=ids
        process=subprocess.run([sys.executable,str(Path(__file__).resolve()),'--source-child'],
            input=json.dumps(command),capture_output=True,text=True,timeout=75)
        if process.returncode!=0 or len(process.stdout.encode())>8_000_000:raise ValueError('FIXED_READER_UNAVAILABLE')
        payload=json.loads(process.stdout)
        if payload.get('errorClass'):raise ValueError('FIXED_READER_UNAVAILABLE')
        meta=payload['metadata'];self.context=meta.get('context',self.context)
        return payload['features'],meta
    def load_identities(self):return self._read()
    def load_contacts(self,ids):return self._read(ids)


def _rows(rows,meta,plan):
    if not isinstance(rows,list) or len(rows)>20_000 or any(not isinstance(r,dict) or not _text(r.get('id')) for r in rows):raise ValueError('FIXED_ROWS_INVALID')
    if len({r['id'] for r in rows})!=len(rows):raise ValueError('FIXED_DUPLICATE_ID')
    if not isinstance(meta,dict) or meta.get('provider')!='OVERTURE' or meta.get('version')!=plan['release']:raise ValueError('FIXED_RELEASE_DRIFT')
    prefix='https://overturemaps-us-west-2.s3.amazonaws.com/release/'+plan['release']+'/theme=places/type=place/'
    url=meta.get('recordUrl')
    if not isinstance(url,str) or not url.startswith(prefix) or not url.endswith('.parquet') or '..' in url:raise ValueError('FIXED_PROVENANCE_REQUIRED')
    moment=datetime.fromisoformat(meta['observedAt'].replace('Z','+00:00'))
    if moment.tzinfo is None or moment.utcoffset()!=timedelta(0) or moment>datetime.now(timezone.utc):raise ValueError('FIXED_UTC_REQUIRED')
    context=meta.get('context')
    if context is not None and (not isinstance(context,dict) or context.get('version')!=plan['release']
        or not isinstance(context.get('files'),list) or not 1<=len(context['files'])<=12
        or any(not isinstance(f,str) or not f.startswith(prefix) or not f.endswith('.parquet') or '..' in f for f in context['files'])):
        raise ValueError('FIXED_CONTEXT_DRIFT')
    for row in rows:
        props=row.get('properties')
        record_url=props.get('_sourceFile') if isinstance(props,dict) else None
        if (not isinstance(record_url,str) or not record_url.startswith(prefix) or not record_url.endswith('.parquet')
            or '..' in record_url or context is not None and record_url not in context['files']):
            raise ValueError('FIXED_RECORD_PROVENANCE_REQUIRED')


def run_fixed_external_research(registry,binding,primary_result,site,*,capture,reader_factory=None,review=False,suppressed=None,max_reader_calls=2):
    """Plan then execute one permitted fixed reader. Output is PRIVATE candidates.

capture receives canonical projection bytes and must durably confirm their
rawHash. Capture callbacks are the only writes; there are no DB/outreach calls.
"""
    plan=plan_fixed_external_research(registry,binding,primary_result,site,review=review,suppressed=suppressed,max_reader_calls=max_reader_calls)
    if plan['outcome']!='FIXED_SOURCE_CANDIDATE_RESEARCH':return plan
    result=deepcopy(plan);calls=0
    def read(method,*args):
        nonlocal calls
        calls+=1;result['readerCalls']=calls
        rows,meta=method(*args);_rows(rows,meta,plan)
        projection={'format':'OVERTURE_PROJECTED_FEATURES_JSON_V1','notHttpOrParquetBytes':True,
            'sourceId':plan['sourceId'],'sourceVersion':plan['sourceVersion'],'leadKey':plan['leadKey'],
            'parentRecordId':plan['parentRecordId'],'features':rows,'metadata':meta}
        body=_bytes(projection)
        if len(body)>8_000_000:raise ValueError('FIXED_PROJECTION_BUDGET')
        digest='sha256:'+sha256(body).hexdigest()
        envelope={'kind':'FIXED_SOURCE_CANDIDATE_RESEARCH','body':body,'rawHash':digest,
            'sourceKey':SOURCE_KEY,'sourceId':plan['sourceId'],'sourceVersion':plan['sourceVersion'],
            'leadId':plan['leadId'],'parentRecordId':plan['parentRecordId'],'url':meta['recordUrl'],
            'observedAt':meta['observedAt'],'permissionStatus':plan['permissionStatus'],'permissionUrl':POLICY}
        saved=capture(envelope)
        if not isinstance(saved,dict) or saved.get('captureCommitted') is not True or saved.get('rawHash')!=digest:raise ValueError('FIXED_CAPTURE_REQUIRED')
        return rows,meta,{'url':meta['recordUrl'],'observedAt':meta['observedAt'],'rawHash':digest,
            'format':projection['format'],'notHttpOrParquetBytes':True,'permissionUrl':POLICY,'captureReceipt':saved}
    try:
        if not callable(capture):raise ValueError('FIXED_CAPTURE_REQUIRED')
        reader=(reader_factory or DirectoryReader)(plan)
        identities,identity_meta,proof=read(reader.load_identities)
        possible=[];exact=[]
        target_street,_=_street(site['streetAddress'])
        for row in identities:
            props=row.get('properties',{});name=props.get('names',{}).get('primary')
            if not _text(name) or props.get('operating_status')=='permanently_closed':continue
            addresses=props.get('addresses',[])
            for address in addresses if isinstance(addresses,list) else []:
                if not isinstance(address,dict) or not isinstance(address.get('freeform'),str):continue
                street,unit=_street(address['freeform'])
                if (street!=target_street or _norm(address.get('locality'))!=_norm(site['city'])
                    or _norm(address.get('region'))!=_norm(site['state']) or plan['unit'] and unit and plan['unit']!=unit):continue
                candidate={'recordId':row['id'],'name':name,'address':deepcopy(address),'siteMatch':'ADDRESS_AND_UNIT_MATCH' if plan['unit'] and unit else 'ADDRESS_MATCH_UNIT_NOT_PROVEN',
                    'verificationMethod':'EXTERNAL_MULTISOURCE','publicationStatus':'CANDIDATE_NOT_VERIFIED',
                    'currentRenovationTenant':'UNKNOWN','buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN',
                    'suppressionStatus':'UNASSESSED','confidenceCalculated':False,'channels':{},
                    'provenance':{**proof,'url':props['_sourceFile']},'sourceAttributions':[]}
                possible.append(candidate)
                if unit==plan['unit'] and any(_norm(name)==_norm(h) for h in site.get('hints',[])):exact.append(candidate)
        result['candidates']=possible
        ids=sorted({c['recordId'] for c in exact})
        if len(ids)!=1:
            result.update(searchOutcome='FOUND' if possible else 'NOT_FOUND',reason='AMBIGUOUS_IDENTITY' if len(ids)>1 else 'IDENTITY_REQUIRES_CORROBORATION' if possible else 'NO_MATCH_IN_SCOPE')
            return result
        if calls>=max_reader_calls:
            result.update(searchOutcome='NOT_RUN',reason='READER_CALL_BUDGET');return result
        channels,meta,channel_proof=read(reader.load_contacts,ids);result['contactColumnReads']=1
        if len(channels)!=1 or channels[0]['id']!=ids[0]:raise ValueError('FIXED_CONTACT_ID_MISMATCH')
        props=channels[0].get('properties',{})
        for candidate in exact:
            candidate['channels']={k:deepcopy(props.get(k,[])) for k in ('phones','emails','websites','socials')}
            if any(not isinstance(values,list) or len(values)>20 or any(not _text(v) for v in values) for values in candidate['channels'].values()):raise ValueError('FIXED_CHANNELS_INVALID')
            candidate['sourceAttributions']=deepcopy(props.get('sources',[]))
            candidate['identityProvenance']=candidate['provenance'];candidate['provenance']={**channel_proof,'url':props['_sourceFile']}
        result.update(searchOutcome='FOUND',reason='CANDIDATE_REQUIRES_CORROBORATION')
        return result
    except Exception as error:
        # Never expose exception strings, source bodies or stderr.
        result.update(searchOutcome='UNAVAILABLE',reason='FIXED_READER_OR_CAPTURE_UNAVAILABLE',errorClass=type(error).__name__,candidates=[])
        return result


def _source_child():
    """Private subprocess pipe only. Reuses public functions present in HEAD."""
    try:
        from directory_worker import query_source,fetch_json,source_bounds
        command=json.loads(sys.stdin.read(32_001));bounds=source_bounds({'bounds':command['bounds']})
        release=command['release']
        if not isinstance(release,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}\.\d+',release):raise ValueError('PINNED_RELEASE_REQUIRED')
        context=command.get('context')
        if context is None:
            manifest=fetch_json('https://stac.overturemaps.org/'+release+'/manifest.geojson',4_000_000)
            files=[]
            for feature in manifest['features']:
                box=feature.get('bbox',[]);prop=feature.get('properties',{})
                if prop.get('ovt_type')=='place' and len(box)==4 and bounds[0]<box[2] and bounds[2]>box[0] and bounds[1]<box[3] and bounds[3]>box[1]:
                    files.append('https://overturemaps-us-west-2.s3.amazonaws.com/'+prop['rel_path'].lstrip('/'))
            context={'version':release,'files':sorted(set(files))}
        if context.get('version')!=release:raise ValueError('PINNED_RELEASE_DRIFT')
        query={'bounds':list(bounds),'context':context}
        if 'name' in command:query['name']=command['name']
        if 'ids' in command:query['ids']=command['ids']
        rows,meta=query_source(query);output=_bytes({'features':rows,'metadata':meta})
        if len(output)>8_000_000:raise ValueError('FIXED_PROJECTION_BUDGET')
        sys.stdout.write(output.decode())
    except Exception as error:
        sys.stdout.write(json.dumps({'errorClass':type(error).__name__}));raise SystemExit(2) from None


if __name__=='__main__':
    if sys.argv[1:]==['--source-child']:_source_child()
    else:argparse.ArgumentParser(description=__doc__).parse_args()
