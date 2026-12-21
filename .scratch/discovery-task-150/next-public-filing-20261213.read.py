"""Bounded, anonymous public-origin review. New fixed URLs only. Private bytes."""
from datetime import datetime, timezone
from hashlib import sha256
import json,os,re,sys,time
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport, ScanError
BASE=ROOT/'private/discovery-contact-review-20261205/next-public-filing-20261213'
ROUTES={
 'phx-docs':['https://www.phoenix.gov/administration/departments/pdd/tools-resources/shape-phx.html',
             'https://www.phoenix.gov/content/dam/phoenix/pddsite/documents/shape-phx/external-faqs.pdf'],
 'phx-public':['https://shapephx.phoenix.gov/s/','https://shapephx.phoenix.gov/s/permits'],
}
AGENT='SignFlow-public-source-review'

def review(name):
    os.umask(0o077)
    routes=ROUTES[name]
    origin=urlsplit(routes[0]).netloc
    if (BASE/name).exists():raise ScanError('NO_REPEAT')
    if len(list(BASE.glob('*/manifest.json')))>=4:raise ScanError('ORIGIN_LIMIT')
    t=PublicReadTransport(BASE/name,request_limit=3)
    outcome='REVIEW_ONLY'
    try:
        t.prepare(routes[0])
        first=t.manifest[0]
        if first['status']==200:
            data=(t.directory/first['rawFile']).read_bytes().lower()
            if b'user-agent:' not in data or b'<html' in data:raise ScanError('ROBOTS_UNVERIFIED')
        delay=t.robots.crawl_delay(AGENT) or 0
        if delay>20 or t.robots.request_rate(AGENT):raise ScanError('POLICY_REVIEW_REQUIRED')
        for idx,url in enumerate(routes):
            if urlsplit(url).netloc!=origin:raise ScanError('ORIGIN_CHANGED')
            time.sleep(delay)
            response=t.read(url)
            t.capture({**response,'kind':'DOCUMENT' if idx else 'ENTRY','url':url})
            if response['status']!=200:raise ScanError('HTTP_STOP')
            if not 32<=len(response['body'])<=8_000_000:raise ScanError('SIZE_STOP')
            if re.search(rb'<title[^>]*>[^<]*(captcha|maintenance|forbidden|access denied|sign in|login|just a moment)',response['body'],re.I):
                raise ScanError('ACCESS_STOP')
    except Exception as e:
        outcome=str(e) if isinstance(e,ScanError) and re.fullmatch('[A-Z0-9_]+',str(e)) else type(e).__name__
    report={'name':name, 'requests':t.requests,'outcome':outcome,'endedAt':datetime.now(timezone.utc).isoformat(),
            'http':[{k:v for k,v in x.items() if k!='rawFile'} for x in t.manifest]}
    with (t.directory/'result.json').open('x') as out:json.dump(report,out)
    print(json.dumps({'name':name,'requests':t.requests,'outcome':outcome,
                     'statusBytes':[(x['status'],x['bytes']) for x in t.manifest]}))

if __name__=='__main__':
    review(sys.argv[1])
