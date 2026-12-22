"""Read exact registered public entries using normal HTTPS with a robots gate."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import ssl
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPSHandler, ProxyHandler, getproxies
from urllib.robotparser import RobotFileParser

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from accela_public_search import _redact
from run_discovery import NoRedirect

UA='SignFlow-public-source-review/1.0'
PROJECT='cqgahycxekkmjgowwldo'
SOURCES={38:'https://ssc.sedgwickcounty.org/MabcdReporting/Permit'}

def digest(body):return 'sha256:'+sha256(body).hexdigest()
def check(ok,rule):
    if not ok:raise ValueError('PUBLIC_ENTRY_'+rule)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',type=Path,required=True)
    parser.add_argument('--directory',type=Path,required=True)
    parser.add_argument('--source-id',type=int,required=True)
    parser.add_argument('--portal',action='store_true')
    args=parser.parse_args()
    raw=args.registry.read_bytes();reg=json.loads(raw)['rows'][0]['registry']
    check(reg['projectRef']==PROJECT,'PROJECT')
    source,=[s for s in reg['sources'] if s['id']==args.source_id]
    check(source['url']==SOURCES.get(source['id']) and source['status']=='VERIFIED'
          and source['permission']=='REVIEW_REQUIRED' and source['permissionUrl'] is None
          and not any(s['key']==source['key'] and s['version']>source['version'] for s in reg['sources']),'SOURCE')
    os.umask(0o077);args.directory.mkdir(mode=0o700,parents=True,exist_ok=False)
    opener=build_opener(ProxyHandler(getproxies()),HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
    url='https://mabcdportal.sedgwickcounty.org/Views/CDR/CDRLookUpMain.aspx' if args.portal else source['url']
    origin=urlsplit(url); manifest=[];failure=None
    def fetch(url,kind):
        check(urlsplit(url).netloc==origin.netloc and len(manifest)<16,'SCOPE')
        entry=dict(url=url,kind=kind,method='GET',observedAt=datetime.now(timezone.utc).isoformat())
        start=time.monotonic();body=b''
        try:
            try:response=opener.open(Request(url,headers={'User-Agent':UA,'Accept':'text/html,text/plain'}),timeout=20)
            except HTTPError as err:response=err
            with response:
                body=response.read(2_000_001);entry.update(status=response.status,contentType=response.headers.get('Content-Type',''))
            if len(body)>2_000_000:entry['reason']='BODY_LIMIT'
            clean=_redact(body)
            path=args.directory/(digest(clean)[7:]+'.response')
            if not path.exists():
                with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:out.write(clean)
            entry.update(originalHash=digest(body),storedHash=digest(clean),rawFile=path.name,bytes=len(body),hiddenStateRedacted=body!=clean)
        except OSError as err:
            cause=err.reason if isinstance(err,URLError) else err
            entry.update(status=None,reason='TRANSPORT_UNAVAILABLE',errorType=type(err).__name__,causeType=type(cause).__name__)
            message=str(cause).lower()
            entry['safeCause']=next((label for pattern,label in [('timed out','TIMEOUT'),('certificate verify failed','TLS_CERTIFICATE_VERIFY_FAILED'),('unexpected eof','TLS_EOF'),('connection refused','CONNECTION_REFUSED'),('connection reset','CONNECTION_RESET'),('tunnel connection failed','PROXY_TUNNEL_FAILURE'),('nodename nor servname','DNS_RESOLUTION_FAILURE')] if pattern in message),'UNCLASSIFIED_TRANSPORT_ERROR')
        entry['durationSeconds']=round(time.monotonic()-start,4);manifest.append(entry)
        f=args.directory/'manifest.json'
        if not f.exists():os.close(os.open(f,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600))
        f.write_text(json.dumps(manifest,sort_keys=True,indent=2))
        return entry,body
    robot,body=fetch(origin.scheme+'://'+origin.netloc+'/robots.txt','ROBOTS')
    if robot['status'] not in (200,404):failure='ROBOTS_UNAVAILABLE'
    elif robot['status']==200 and not re.search(rb'(?im)^\s*user-agent\s*:',body):failure='ROBOTS_NOT_POLICY'
    else:
        policy=RobotFileParser();policy.parse(body.decode().splitlines() if robot['status']==200 else ['User-agent: *','Disallow:'])
        if not policy.can_fetch(UA,url):failure='ROBOTS_DISALLOWED'
        else:
            time.sleep(max(1.1,policy.crawl_delay(UA) or 0))
            entry,html=fetch(url,'DISCOVERED_PUBLIC_ENTRY' if args.portal else 'REGISTERED_ENTRY')
            if entry['status']!=200:failure='ENTRY_HTTP_'+str(entry['status'])
            elif re.search(rb'access denied|verify you are human|captcha|sign in to view|login required',html,re.I):failure='ENTRY_ACCESS_CONTROL'
    result=dict(sourceId=source['id'],sourceKey=source['key'],sourceVersion=source['version'],sourceUrl=source['url'],
      requestedUrl=url,entryIsRegistered=not args.portal,
      registryHash=digest(raw),requests=len(manifest),httpStatuses=[row['status'] for row in manifest],failure=failure,
      manifestHash=digest((args.directory/'manifest.json').read_bytes()),
      recordCount=None,candidateCount=None,originalContactCount=None,detailStatus='NOT_RUN',contactsStatus='NOT_RUN',
      attachmentsStatus='NOT_RUN',signStatus='NOT_RUN',cloudWrites=0)
    print(json.dumps(result,sort_keys=True))

if __name__=='__main__':main()
