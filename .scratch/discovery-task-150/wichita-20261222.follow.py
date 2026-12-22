"""Follow only links or read-only searches explicitly published by the Wichita entry."""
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
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urlencode
from urllib.request import Request, build_opener, ProxyHandler, HTTPSHandler, getproxies
from urllib.robotparser import RobotFileParser

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from accela_public_search import _redact
from run_discovery import NoRedirect

BASE=ROOT/'private/discovery-contact-review-20261205/wichita-20261222'
ENTRY='https://ssc.sedgwickcounty.org/MabcdReporting/Permit'
UA='SignFlow-public-source-review/1.0'
def digest(b):return 'sha256:'+sha256(b).hexdigest()
def check(ok,rule):
    if not ok:raise ValueError('WICHITA_FOLLOW_'+rule)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',required=True)
    parser.add_argument('--kind',choices=['SCRIPT','PUBLIC_LINK','SEARCH'],required=True)
    args=parser.parse_args();os.umask(0o077)
    initial=json.loads((BASE/'entry/manifest.json').read_text())
    robot,entry=initial
    check(robot['kind']=='ROBOTS' and robot['status']==404 and entry['status']==200
       and entry['url']==ENTRY,'INITIAL')
    stored=(BASE/'entry'/entry['rawFile']).read_bytes()
    check(digest(stored)==entry['storedHash'],'ENTRY_HASH')
    manifest=BASE/'follow-manifest.json'
    prior=json.loads(manifest.read_text()) if manifest.exists() else []
    check(len(prior)<14 and not any(r['status']!=200 or r.get('reason') for r in prior),'STOPPED_OR_LIMIT')
    check(not any(r['url']==args.url for r in prior),'REPEAT_REQUEST')
    p=urlsplit(args.url);check(p.scheme=='https' and p.netloc==urlsplit(ENTRY).netloc and not p.fragment,'ORIGIN')
    pages=[stored]
    for r in prior:
        body=(BASE/r['rawFile']).read_bytes();check(digest(body)==r['storedHash'],'PRIOR_HASH');pages.append(body)
    if args.kind in ('SCRIPT','PUBLIC_LINK'):
        urls={urljoin(ENTRY,hit.decode()) for raw in pages for hit in re.findall(rb'(?:href|src)=[\"\']([^\"\']+)[\"\']',raw,re.I)}
        check(args.url in urls,'PUBLISHED_URL')
    else:
        # Reviewed search URL contract is established from the public search script.
        check(p.path=='/MabcdReporting/Permit' and re.fullmatch(r'Keywords=[A-Za-z0-9+%_-]{1,80}',p.query),'SEARCH_BOUNDARY')
        script,=[(BASE/r['rawFile']).read_text() for r in prior if r['kind']=='SCRIPT' and 'AddressSearch.js' in r['url']]
        check('$formFields.serialize()' in script and 'window.location.assign(destinationUrl)' in script
              and b'name="Keywords"' in stored,'PUBLISHED_SEARCH_PARAMETERS')
    time.sleep(1.1)
    row=dict(url=args.url,kind=args.kind,method='GET',observedAt=datetime.now(timezone.utc).isoformat())
    opener=build_opener(ProxyHandler(getproxies()),HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
    start=time.monotonic()
    try:
        try:response=opener.open(Request(args.url,headers={'User-Agent':UA,'Accept':'text/html,application/javascript'}),timeout=20)
        except HTTPError as err:response=err
        with response:body=response.read(4_000_001);row['status']=response.status
        check(len(body)<=4_000_000,'BODY_BUDGET')
        cleaned=_redact(body);path=BASE/(digest(cleaned)[7:]+'.response')
        if not path.exists():
            with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:out.write(cleaned)
        row.update(originalHash=digest(body),storedHash=digest(cleaned),rawFile=path.name,bytes=len(body),hiddenStateRedacted=cleaned!=body)
    except OSError as err:row.update(status=None,reason='TRANSPORT_UNAVAILABLE',errorType=type(err).__name__)
    row['durationSeconds']=round(time.monotonic()-start,4);prior.append(row)
    if not manifest.exists():os.close(os.open(manifest,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600))
    manifest.write_text(json.dumps(prior,sort_keys=True,indent=2))
    print(json.dumps({k:v for k,v in row.items() if k!='rawFile'}))

if __name__=='__main__':main()
