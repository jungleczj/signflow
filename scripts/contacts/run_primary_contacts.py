"""Read one exact DB-registry original binding; private captures, no DB writes.

CLI manifest: projectRef, organization, registry.sources and binding containing
sourceId/sourceVersion plus primary_document_runner's exact parent/site binding.
"""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import ssl
from time import sleep
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from primary_application_fields import Document
from primary_document_runner import run_primary_documents
from primary_structured_runner import primary_row_request, run_primary_rows

UA='SignFlow-public-source-review/1.0'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None


class PublicOriginalTransport:
    def __init__(self,directory,source,binding):
        self.directory=Path(directory); self.directory.mkdir(mode=0o700,exist_ok=False)
        self.source=source; self.binding=binding; self.requests=0; self.total=0; self.stopped=False
        self.failures=[]; self.stops=[]
        self.origin=urllib.parse.urlsplit(binding['url']).netloc; self.robots=None; self.captures=0; self.saved=set()
        self.limit=source['configuration']['primaryContactRecipe'].get('requestLimit',8)
        self.opener=urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())

    def save(self,name,body):
        with os.fdopen(os.open(self.directory/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(body); handle.flush(); os.fsync(handle.fileno())
        fd=os.open(self.directory,os.O_RDONLY)
        try: os.fsync(fd)
        finally: os.close(fd)

    def capture(self,envelope):
        body=envelope['body']; digest='sha256:'+sha256(body).hexdigest(); name=digest[7:]+'.response'
        if name not in self.saved: self.save(name,body); self.saved.add(name)
        elif (self.directory/name).read_bytes()!=body: raise ValueError('PRIMARY_RAW_COLLISION')
        self.captures+=1; metadata='capture-'+str(self.captures)+'.json'
        item={k:v for k,v in envelope.items() if k!='body'}
        item.update(sourceId=self.source['id'],sourceKey=self.source['key'],sourceVersion=self.source['version'],
                    rawHash=digest,rawFile=name,bytes=len(body))
        self.save(metadata,json.dumps(item,sort_keys=True).encode())
        return {'captureCommitted':True,'rawHash':digest,'rawFile':name,'metadataFile':metadata}

    def request(self,url,timeout,max_bytes):
        p=urllib.parse.urlsplit(url)
        if self.stopped or self.requests>=self.limit: raise OSError('PRIMARY_ORIGIN_STOPPED_OR_BUDGET')
        if p.scheme!='https' or p.netloc!=self.origin or p.username or p.password or p.port not in (None,443) or p.fragment:
            raise OSError('PRIMARY_UNSAFE_URL')
        self.requests+=1
        try:
            addresses=socket.getaddrinfo(p.hostname,443,type=socket.SOCK_STREAM)
            if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):
                raise OSError('PRIMARY_NONPUBLIC_DNS')
            req=urllib.request.Request(url,headers={'User-Agent':UA,'Accept':'application/json,text/html,application/pdf,text/plain'})
            try: response=self.opener.open(req,timeout=min(timeout,15))
            except urllib.error.HTTPError as error: response=error
            with response:
                body=response.read(min(max_bytes,1_000_000,4_000_000-self.total)+1)
                result={'url':url,'status':response.code,'body':body,'contentType':response.headers.get('Content-Type',''),
                        'observedAt':datetime.now(timezone.utc).isoformat()}
            self.total+=len(body)
            if len(body)>max_bytes or len(body)>1_000_000 or self.total>4_000_000:
                self.capture({**result,'truncated':True}); raise OSError('PRIMARY_BODY_BUDGET')
            if result['status'] in (301,302,303,307,308,401,403,429):
                self.stopped=True
                self.stops.append({'request':self.requests,'stage':'ROBOTS' if p.path=='/robots.txt' else 'ORIGINAL',
                    'httpStatus':result['status'],'kind':'ACCESS_DENIED' if result['status'] in (401,403,429)
                    else 'REDIRECT_REQUIRES_REVIEW'})
            return result
        except OSError as error:
            self.stopped=True
            # Exception text may contain a URL, a contact value or credentials.
            # Keep only Python exception types and the actual failing surface;
            # no classification here authorizes a retry or weaker TLS checks.
            cause=error.reason if isinstance(error,urllib.error.URLError) else None
            failure={'request':self.requests,'stage':'ROBOTS' if p.path=='/robots.txt' else 'ORIGINAL',
                     'errorClass':type(error).__name__,
                     'causeClass':type(cause).__name__ if isinstance(cause,BaseException) else None}
            self.failures.append(failure)
            self.save('failed-'+str(self.requests)+'.json',json.dumps({'url':url,'outcome':'UNAVAILABLE',
                'request':self.requests,'transportFailure':failure}).encode())
            raise

    def __call__(self,url,*,timeout_seconds,max_bytes,follow_redirects):
        if follow_redirects: raise ValueError('PRIMARY_REDIRECTS_FORBIDDEN')
        if self.stopped: return {'outcome':'NOT_RUN'}
        try:
            if self.robots is None:
                response=self.request('https://'+self.origin+'/robots.txt',timeout_seconds,max_bytes)
                self.capture({**response,'kind':'ROBOTS'})
                if response['status'] in (401,403,429): self.stopped=True; return {'outcome':'NOT_ALLOWED'}
                if response['status'] not in (200,404): self.stopped=True; return {'outcome':'UNAVAILABLE'}
                text=response['body'].decode('utf-8')
                if response['status']==200 and text.lstrip().startswith('<'): self.stopped=True; return {'outcome':'UNAVAILABLE'}
                self.robots=urllib.robotparser.RobotFileParser()
                self.robots.parse(text.splitlines() if response['status']==200 else ['User-agent: *','Disallow:'])
            if not self.robots.can_fetch(UA,url): self.stopped=True; return {'outcome':'NOT_ALLOWED'}
            delay=self.robots.crawl_delay(UA) or 0
            if delay>timeout_seconds: self.stopped=True; return {'outcome':'NOT_RUN'}
            if delay: sleep(delay)
            response=self.request(url,timeout_seconds,max_bytes)
            self.capture({**response,'kind':'ORIGINAL_HTTP_RESPONSE'})
            if response['status']==200 and 'html' in response['contentType'].lower():
                doc=Document(response['body']).root; nodes=list(doc.walk()); text=doc.text()
                restricted=any(n.tag=='input' and n.attrs.get('type','').lower()=='password' or
                    re.search(r'(?:g-recaptcha|hcaptcha|cf-chl|paywall|subscription-required|login-required)',n.attrs.get('id','')+' '+n.attrs.get('class',''),re.I) for n in nodes)
                if restricted or re.search(r'verify you are human|access denied|login required|sign in to (?:view|continue)|subscribe to (?:read|view|continue)',text,re.I):
                    self.capture({**response,'kind':'ACCESS_RESTRICTED'}); self.stopped=True; return {'outcome':'NOT_ALLOWED'}
            return response
        except (OSError,UnicodeError): self.stopped=True; return {'outcome':'UNAVAILABLE'}


def run_manifest(manifest,directory,*,receipt=None):
    if (manifest.get('projectRef')!='cqgahycxekkmjgowwldo' or manifest.get('organization')!='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'):
        raise ValueError('PRIMARY_REGISTRY_SCOPE')
    binding=manifest['binding']; sources=manifest['registry']['sources']
    if any(type(binding.get(k)) is not int or binding[k]<1 for k in ('sourceId','sourceVersion')): raise ValueError('PRIMARY_REGISTRY_ID_INVALID')
    matches=[s for s in sources if type(s.get('id')) is int and s['id']==binding.get('sourceId') and s.get('version')==binding.get('sourceVersion')]
    if len(matches)!=1: raise ValueError('PRIMARY_REGISTRY_SOURCE_BINDING')
    source=matches[0]
    if any(s.get('key')==source['key'] and s.get('version',0)>source['version'] for s in sources): raise ValueError('PRIMARY_REGISTRY_SOURCE_DRIFT')
    if not binding.get('actorKey','').startswith('system:'): raise ValueError('PRIMARY_SYSTEM_ACTOR_REQUIRED')
    runner=run_primary_documents
    recipe=source.get('configuration',{}).get('primaryContactRecipe')
    if isinstance(recipe,dict) and recipe.get('kind') in ('NYC_DOB_NOW','CHICAGO_PERMIT'):
        binding=dict(binding)
        requested=primary_row_request(source,binding)
        if 'url' not in binding:binding['url']=requested
        runner=run_primary_rows
    runner({**source,'permission':'NOT_ALLOWED'},binding,transport=None,capture=None)
    if (runner is not run_primary_rows and
            urllib.parse.urlsplit(source['permissionUrl']).netloc!=urllib.parse.urlsplit(binding['url']).netloc):
        raise ValueError('PRIMARY_PERMISSION_ORIGIN_MISMATCH')
    transport=PublicOriginalTransport(directory,source,binding)
    result=runner(source,binding,transport=transport,capture=transport.capture,receipt=receipt)
    result.update(transportRequests=transport.requests,transportBytes=transport.total,
                  transportFailures=transport.failures,transportStops=transport.stops,sourceId=source['id'],cloudWrites=0)
    transport.save('result.private.json',json.dumps(result,sort_keys=True).encode())
    return result


def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest',required=True,type=Path); parser.add_argument('--raw-directory',required=True,type=Path)
    parser.add_argument('--receipt',type=Path); args=parser.parse_args(argv)
    try:
        result=run_manifest(json.loads(args.manifest.read_text()),args.raw_directory,
            receipt=json.loads(args.receipt.read_text()) if args.receipt else None)
    except (OSError,ValueError,KeyError,TypeError) as error:
        print(json.dumps({'outcome':'UNAVAILABLE','errorClass':type(error).__name__,'cloudWrites':0})); raise SystemExit(1) from None
    print(json.dumps({'outcome':result['outcome'],'requests':result['transportRequests'],
        'archiveCommandCount':len(result['archiveCommands']),'originalContactCount':result.get('originalContactCount',0),
        'archiveCommitted':result['archiveCommitted'],'transportFailures':result['transportFailures'],
        'transportStops':result['transportStops'],'cloudWrites':0}))
    if result['outcome'] not in ('READY_TO_ARCHIVE','UNCHANGED_ARCHIVED','NOT_FOUND_ORIGINAL_FIELDS'):
        raise SystemExit(2)


if __name__=='__main__': main()
