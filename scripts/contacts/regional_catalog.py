"""Discover official Socrata datasets from registered government portal domains.

Bounded metadata reads only. Dataset titles and date-like fields are hints:
application semantics, source permission, local coverage and contacts still
require review. No database write, activation, outreach or scan watermark.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone,timedelta
from pathlib import Path
from urllib.parse import urlencode,urlsplit
import argparse
import json
import os
import re
import time

from discovery_archive_packet import _hash,_json,_json_bytes,_instant,_private_file
from discovery_archive_sql import PROJECT_REF
from run_discovery import PublicReadTransport,ScanError

RULE='registered-socrata-catalog-v1'
AGENT='SignFlow-public-source-review'
LIMIT=100
PAGES=3

def check(ok,code):
    if not ok:
        raise ScanError('REGIONAL_CATALOG_'+code)

def plan(registry):
    check(registry.get('projectRef')==PROJECT_REF,'PROJECT')
    latest={}
    for s in registry['sources']:
        previous=latest.get(s['key'])
        check(not previous or previous['version']!=s['version'],'DUPLICATE_VERSION')
        if not previous or previous['version']<s['version']:
            latest[s['key']]=s
    lookup={x['id']:x for x in registry['regions']}
    sources={s['id']:s for s in latest.values()}
    targets={}
    for route in registry['routes']:
        if route['purpose'] not in ('DISCOVER','DIRECTORY'):continue
        s=sources.get(route['sourceId'])
        if not s or (s.get('platform') or '').upper()!='SOCRATA':continue
        origin=urlsplit(s.get('endpoint') or s['url'])
        check(origin.scheme=='https' and origin.hostname and not origin.username and not origin.password
              and origin.port is None and re.fullmatch(r'(?:[a-z0-9-]+[.])+[a-z]{2,}',origin.hostname)
              and not re.search(r'(?:^|[.])(?:local|localhost|internal|invalid|example|test)$',origin.hostname),'ORIGIN')
        region=lookup[route['regionId']]
        if region['type'] not in ('STATE','CITY','COUNTY'):continue
        target=targets.setdefault(origin.hostname,dict(domain=origin.hostname,regionIds=[],sourceIds=[]))
        target['regionIds']=sorted(set(target['regionIds']+[region['id']]))
        target['sourceIds']=sorted(set(target['sourceIds']+[s['id']]))
    covered={i for t in targets.values() for i in t['regionIds']}
    return dict(rule=RULE,targets=sorted(targets.values(),key=lambda t:t['domain']),
       regions=[dict(id=g['id'],key=g['key'],status='CATALOG_LOOKUP' if g['id'] in covered
                      else 'NO_REGISTERED_SOCRATA_DOMAIN') for g in registry['regions'] if g['type'] in ('STATE','CITY','COUNTY')])

def request_url(domain,offset):
    return 'https://'+domain+'/api/catalog/v1?'+urlencode(dict(
        search_context=domain,domains=domain,q='permit',only='datasets',limit=LIMIT,offset=offset))

def inspect_page(data,domain,limit):
    check(isinstance(data,dict) and type(data.get('resultSetSize')) is int and data['resultSetSize']>=0
          and isinstance(data.get('results'),list) and len(data['results'])<=limit,'RESULT_SHAPE')
    result=[]
    for i,item in enumerate(data['results']):
        check(isinstance(item,dict) and isinstance(item.get('resource'),dict)
              and isinstance(item.get('metadata'),dict) and item['metadata'].get('domain')==domain,'DOMAIN_DRIFT')
        r=item['resource'];sid=r.get('id')
        check(isinstance(sid,str) and re.fullmatch(r'[a-z0-9]{4}-[a-z0-9]{4}',sid) and r.get('type')=='dataset'
              and isinstance(r.get('name'),str) and 0<len(r['name'])<=1000,'DATASET_ID')
        entry=item.get('permalink')
        check(entry=='https://'+domain+'/d/'+sid,'ENTRY')
        fields=r.get('columns_field_name',[])
        check(isinstance(fields,list) and all(isinstance(f,str) and 0<len(f)<=300 for f in fields)
              and len(fields)==len(set(fields)) and len(fields)<=2000,'FIELD_DICTIONARY')
        dates=[f for f in fields if re.search(r'appl(?:y|ied|ication)|submi|receiv|filed|date_entered',f,re.I)]
        roles=[f for f in fields if re.search(r'owner|applicant|contact|phone|email|contractor|tenant',f,re.I)]
        location=[f for f in fields if re.search(r'address|street|suite|unit|parcel|location',f,re.I)]
        description=[f for f in fields if re.search(r'description|purpose|use_desc|work|occupancy|use_type',f,re.I)]
        result.append(dict(id=sid,domain=domain,name=r['name'],entryUrl=entry,
            endpoint='https://'+domain+'/resource/'+sid+'.json',
            publisher=r.get('attribution'),official=r.get('provenance')=='official',
            applicationFields=dates,contactFields=roles,locationFields=location,scopeFields=description,
            candidateStatus='DISCOVERED_REVIEW_REQUIRED',dateSemantics='UNVERIFIED',earlyLeadReady=False,
            opportunities=None,pageIndex=i,updatedAt=r.get('data_updated_at')))
    check(len({x['id'] for x in result})==len(result),'DUPLICATE_DATASET')
    return result,data['resultSetSize']

def collect(domain,get):
    items=[];total=None;seen=set();complete=False
    for offset in range(0,LIMIT*PAGES,LIMIT):
        data=get(request_url(domain,offset))
        rows,count=inspect_page(data,domain,LIMIT)
        check(total in (None,count),'CATALOG_CHANGED')
        total=count
        check(not seen.intersection(x['id'] for x in rows),'DUPLICATE_PAGE')
        seen.update(x['id'] for x in rows);items.extend(rows)
        if len(items)>=total:
            check(len(items)==total,'RESULT_COUNT')
            complete=True;break
        check(len(rows)==LIMIT,'TRUNCATED_RESPONSE')
    return dict(rule=RULE,domain=domain,datasets=items,datasetIds=sorted(seen),total=total,complete=complete,
                status='REVIEW_COMPLETE' if complete else 'PAGE_LIMIT',sourceActivated=False,cloudWrites=0)

def run(target,directory,registry_hash,denied,replay=False):
    domain=target['domain'];directory=directory/domain
    if domain in denied:
        return dict(domain=domain,status='NOT_ALLOWED_PRIOR_ROBOTS',datasets=None,requests=0)
    endpoint='https://'+domain+'/api/catalog/v1'
    transport=None;index=0
    if replay:
        manifest=_json(_private_file(directory,'manifest.json').read_bytes())
        check(isinstance(manifest,list) and 1<=len(manifest)<=PAGES+1,'MANIFEST')
        def fetch(url):
            nonlocal index
            check(index<len(manifest),'REPLAY_MISSING')
            item=manifest[index];index+=1
            check(item['url']==url and re.fullmatch(r'[a-f0-9]{64}[.]response',item['rawFile']),'REPLAY_SCOPE')
            body=_private_file(directory,item['rawFile']).read_bytes()
            check(len(body)==item['bytes']<=8000000 and _hash(body)==item['rawHash'],'REPLAY_HASH')
            _instant(item['observedAt'])
            return dict(item,body=body)
        robot=fetch('https://'+domain+'/robots.txt')
        from urllib.robotparser import RobotFileParser
        robots=RobotFileParser()
        check(robot['status'] in (200,404),'ROBOTS_STATUS')
        robots.parse(robot['body'].decode().splitlines() if robot['status']==200 else ['User-agent: *','Disallow:'])
    else:
        transport=PublicReadTransport(directory,request_limit=PAGES+1)
        transport.prepare(endpoint)
        robots=transport.robots
        robot=transport.manifest[0]
        robot=dict(robot,body=_private_file(directory,robot['rawFile']).read_bytes())
        def fetch(url):
            value=transport.read(url)
            transport.capture({**value,'url':url,'kind':'GOVERNMENT_DATASET_CATALOG','domain':domain})
            return value
    check(robot['status']==404 or re.search(rb'user-agent\s*:',robot['body'],re.I),'ROBOTS_UNVERIFIED')
    delay=robots.crawl_delay(AGENT) or 0
    check(0<=delay<=30 and not robots.request_rate(AGENT),'ROBOTS_RATE_REVIEW')
    def get(url):
        check(robots.can_fetch(AGENT,url),'ROBOTS_DISALLOWED')
        if not replay and delay:time.sleep(delay)
        item=fetch(url)
        check(item['status']==200 and len(item['body'])<=8000000,'HTTP_STOP')
        return _json(item['body'])
    result=collect(domain,get)
    result.update(target=target,registryHash=registry_hash,requests=0 if replay else transport.requests)
    if replay:
        check(index==len(manifest),'REPLAY_EXTRA')
        before=_json(_private_file(directory,'result.private.json').read_bytes())
        check(result==dict(before,requests=0),'REPLAY_RESULT_CHANGED')
    else:
        with os.fdopen(os.open(directory/'result.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:
            f.write(_json_bytes(result))
    return result

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',type=Path,required=True)
    parser.add_argument('--registry-hash',required=True)
    parser.add_argument('--denials',type=Path,required=True)
    parser.add_argument('--denials-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--domain',action='append')
    parser.add_argument('--replay',action='store_true')
    args=parser.parse_args()
    raw=args.registry.read_bytes();denials=args.denials.read_bytes()
    check(_hash(raw)==args.registry_hash and _hash(denials)==args.denials_hash,'INPUT_HASH')
    registry=_json(raw)['rows'][0]['registry']
    _instant(registry['capturedAt'])
    check(args.replay or datetime.now(timezone.utc)-_instant(registry['capturedAt'])<timedelta(hours=24),'STALE_REGISTRY')
    work=plan(registry)
    denied={urlsplit(x['url']).hostname for x in _json(denials) if x.get('http_status') in (401,403,429)}
    selected=args.domain or [t['domain'] for t in work['targets']]
    check(selected and set(selected)<={t['domain'] for t in work['targets']} and len(selected)==len(set(selected)),'UNREGISTERED_DOMAIN')
    targets=[t for t in work['targets'] if t['domain'] in selected]
    if not args.replay:args.output.mkdir(mode=0o700,exist_ok=False,parents=True)
    def execute(t):
        try:
            value=run(t,args.output,args.registry_hash,denied,args.replay)
            return dict(domain=t['domain'],status=value['status'],complete=value.get('complete'),
                datasets=value.get('total'),requests=value['requests'],
                earlyHints=sum(bool(s['applicationFields'] and s['locationFields'] and s['scopeFields'])
                    for s in value.get('datasets') or []),contactsPublished=0)
        except (ValueError,KeyError,OSError,TypeError,IndexError) as e:
            code=str(e) if isinstance(e,ScanError) and re.fullmatch('[A-Z_]+',str(e)) else type(e).__name__
            return dict(domain=t['domain'],status='STOPPED',reason=code,datasets=None,contactsPublished=0)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(execute,targets))
    print(json.dumps(dict(rule=RULE,regions=len(work['regions']),queriedDomains=len(targets),results=results),indent=2))

if __name__=='__main__':
    os.umask(0o077)
    main()
