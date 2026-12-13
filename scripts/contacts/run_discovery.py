"""Run registered application recipes from a private DB snapshot.

This executable performs bounded public reads and private immutable captures.
It does not activate sources, write DB rows, publish contacts or advance any
watermark. STOPPED/NOT_CONFIGURED is never serialized as zero opportunities.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
import argparse
import ipaddress
import json
import os
import socket
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

from fixed_source_scan import registered_source, scan_source, ScanError
from source_dispatch import discovery_plan
from austin_storefront import review_storefront_application as austin
from seattle_storefront import review_storefront_application as seattle
from nyc_storefront import review_storefront_application as nyc
from los_angeles_storefront import review_storefront_application as los_angeles
from raleigh_storefront import review_storefront_application as raleigh
from fargo_storefront import review_storefront_application as fargo
from fargo_storefront import review_storefront_application_v1 as fargo_v1
from new_orleans_storefront import review_storefront_application as new_orleans

REVIEWERS={'austin-pr-new-storefront-v1':austin,'seattle-complete-submittal-storefront-v1':seattle,
           'nyc-initial-storefront-v2':nyc,'la-submitted-new-storefront-v1':los_angeles,'raleigh-first-tenant-fitout-v1':raleigh,'fargo-open-commercial-storefront-v1':fargo_v1,'fargo-open-commercial-storefront-v2':fargo,'nola-submitted-storefront-v1':new_orleans}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None


class PublicReadTransport:
    def __init__(self,directory,request_limit=12):
        self.directory=directory;directory.mkdir(mode=0o700,parents=True,exist_ok=False)
        self.request_limit=request_limit;self.requests=0;self.robots=None;self.stopped=False;self.manifest=[]
        proxy=urllib.request.getproxies()
        self.opener=urllib.request.build_opener(urllib.request.ProxyHandler(proxy),
                    urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())

    def capture(self,value):
        body=value['body'];digest=sha256(body).hexdigest();path=self.directory/(digest+'.response')
        if not path.exists():
            with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(body)
        elif path.read_bytes()!=body:raise ScanError('RAW_HASH_COLLISION')
        item={key:value for key,value in value.items() if key!='body'}
        item.update(rawHash='sha256:'+digest,bytes=len(body),rawFile=path.name)
        self.manifest.append(item)
        manifest=self.directory/'manifest.json'
        if not manifest.exists():os.close(os.open(manifest,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
        manifest.write_text(json.dumps(self.manifest,indent=2))

    def _read(self,url,accept='application/json,text/plain',search_body=None):
        if self.stopped or self.requests>=self.request_limit:raise ScanError('SOURCE_REQUEST_BUDGET_OR_DENIAL')
        if search_body is not None:
            from energov_public_search import validate_post
            validate_post(url,search_body)
        parsed=urllib.parse.urlsplit(url)
        if parsed.scheme!='https' or not parsed.hostname or parsed.username or parsed.password or parsed.port not in (None,443):raise ScanError('SOURCE_ENDPOINT_INVALID')
        if parsed.netloc!=self.origin.netloc:raise ScanError('SOURCE_ORIGIN_CHANGED')
        for address in socket.getaddrinfo(parsed.hostname,443,type=socket.SOCK_STREAM):
            if not ipaddress.ip_address(address[4][0]).is_global:raise ScanError('SOURCE_PRIVATE_DNS_ADDRESS')
        self.requests+=1;time.sleep(1.1)
        if accept not in ('application/json,text/plain','text/html','application/pdf'):
            raise ScanError('SOURCE_ACCEPT_HEADER_INVALID')
        headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':accept}
        if search_body is not None:headers['Content-Type']='application/json'
        request=urllib.request.Request(url,headers=headers,data=search_body)
        try:
            with self.opener.open(request,timeout=25) as response:
                status=response.status;body=response.read(8_000_001)
        except urllib.error.HTTPError as error:
            with error:status=error.code;body=error.read(100_001)
        if status in (401,403,429):self.stopped=True
        return {'status':status,'body':body,'observedAt':datetime.now(timezone.utc).isoformat()}

    def prepare(self,endpoint):
        self.origin=urllib.parse.urlsplit(endpoint)
        url=self.origin.scheme+'://'+self.origin.netloc+'/robots.txt'
        response=self._read(url);self.capture({**response,'url':url,'kind':'ROBOTS'})
        if response['status'] not in (200,404):raise ScanError('ROBOTS_UNAVAILABLE')
        self.robots=urllib.robotparser.RobotFileParser()
        self.robots.parse(response['body'].decode('utf-8').splitlines() if response['status']==200 else ['User-agent: *','Disallow:'])
        if not self.robots.can_fetch('SignFlow-public-source-review',endpoint):raise ScanError('ROBOTS_DISALLOWED')

    def read(self,url):
        if self.robots is None or not self.robots.can_fetch('SignFlow-public-source-review',url):raise ScanError('ROBOTS_DISALLOWED')
        return self._read(url)

    def read_html(self,url):
        """Ordinary content negotiation for an allowed same-origin policy page."""
        if self.robots is None or not self.robots.can_fetch('SignFlow-public-source-review',url):raise ScanError('ROBOTS_DISALLOWED')
        return self._read(url,accept='text/html')

    def read_pdf(self,url):
        if self.robots is None or not self.robots.can_fetch('SignFlow-public-source-review',url):raise ScanError('ROBOTS_DISALLOWED')
        return self._read(url,accept='application/pdf')

    def read_energov_search(self,url,body):
        if self.robots is None or not self.robots.can_fetch('SignFlow-public-source-review',url):raise ScanError('ROBOTS_DISALLOWED')
        return self._read(url,search_body=body)


def run_registry(registry, *, raw_directory, since, through, region_key=None, mode='ACTIVE', concurrency=2):
    plan=discovery_plan(registry,region_key=region_key,mode=mode)
    # Only separate origins run concurrently; no source-origin overlap/races.
    groups={};outputs=[]
    for region in plan['regions']:
        for target in region['targets']:
            if target['outcome']!='READY_TO_READ':continue
            source=registered_source(registry,region_key=region['regionKey'],source_key=target['sourceKey'])
            origin=urllib.parse.urlsplit(source['endpoint']).netloc
            groups.setdefault(origin,[]).append((region['regionKey'],source))
    def run_origin(items):
        results=[];origin_blocked=False
        for region,source in items:
            row={'regionKey':region,'sourceKey':source['key'],'sourceVersion':source['version'],'archiveCommitted':False}
            if origin_blocked:
                row.update(outcome='STOPPED',reason='ORIGIN_PRIOR_DENIAL_OR_ROBOTS_FAILURE');results.append(row);continue
            transport=None
            try:
                recipe=source['configuration']['scanRecipe']
                max_pages=recipe.get('maxPages',5);request_limit=recipe.get('requestLimit',12)
                if type(max_pages) is not int or not 1<=max_pages<=60 or type(request_limit) is not int or not 2<=request_limit<=64:
                    raise ScanError('SCAN_RUNTIME_BUDGET_INVALID')
                key=sha256((region+':'+source['key']+':'+str(source['version'])).encode()).hexdigest()[:24]
                transport=PublicReadTransport(raw_directory/key,request_limit=request_limit)
                transport.prepare(source['endpoint'])
                scan=scan_source(source,region_key=region,since=since,through=through,read=transport.read,capture=transport.capture,
                                 mode=mode,page_size=100,max_pages=min(max_pages,request_limit-transport.requests))
                reviewer=REVIEWERS[source['configuration']['candidateRule']]
                candidates=[(item,reviewer(item,since,through)) for item in scan['records']]
                candidates=[{'recordId':item[source['configuration']['scanRecipe']['idField']], 'facts':facts} for item,facts in candidates if facts]
                path=transport.directory/'candidate-facts.json'
                with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:json.dump(candidates,handle)
                row.update(outcome=scan['outcome'],recordCount=scan['recordCount'],candidateCount=len(candidates),allPagesComplete=scan['allPagesComplete'],requests=transport.requests)
            except Exception as error:
                reason=str(error) if isinstance(error,ScanError) else type(error).__name__
                row.update(outcome='STOPPED',reason=reason,requests=transport.requests if transport else 0)
                origin_blocked=bool(transport and (transport.stopped or transport.robots is None or reason.startswith('ROBOTS_')))
            results.append(row)
        return results
    with ThreadPoolExecutor(max_workers=max(1,min(2,concurrency))) as pool:
        for results in pool.map(run_origin,groups.values()):outputs.extend(results)
    return {'plan':plan,'reads':outputs,'since':since.isoformat(),'throughExclusive':through.isoformat(),
            'cloudWrites':0,'sourcesActivated':0,'checkpointsAdvanced':0,'allRegionsRunnable':plan['allRegionsRunnable'] and bool(outputs) and all(row['outcome']=='COMPLETE' for row in outputs),
            'allReadyReadsComplete':all(row['outcome']=='COMPLETE' for row in outputs) if outputs else False}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',required=True,type=Path,help='Private live DB export with configuration and fieldMappings')
    parser.add_argument('--raw-directory',required=True,type=Path,help='New private run directory; no overwrite')
    parser.add_argument('--report',required=True,type=Path)
    parser.add_argument('--region');parser.add_argument('--review',action='store_true')
    parser.add_argument('--since',type=date.fromisoformat);parser.add_argument('--through',type=date.fromisoformat)
    args=parser.parse_args()
    registry=json.loads(args.registry.read_text())['rows'][0]['registry']
    through=args.through or datetime.now(timezone.utc).date()+timedelta(days=1);since=args.since or through-timedelta(days=30)
    if args.raw_directory.exists():raise SystemExit('EXISTING_RUN_DIRECTORY_NOT_OVERWRITTEN')
    args.raw_directory.mkdir(mode=0o700,parents=True)
    result=run_registry(registry,raw_directory=args.raw_directory,since=since,through=through,
                        region_key=args.region,mode='REVIEW' if args.review else 'ACTIVE')
    args.report.write_text(json.dumps(result,indent=2))
    print(json.dumps({'regionCount':result['plan']['regionCount'],'readyTargets':result['plan']['readyTargets'],
                      'reads':result['reads'],'allRegionsRunnable':result['allRegionsRunnable'],'cloudWrites':0}))
