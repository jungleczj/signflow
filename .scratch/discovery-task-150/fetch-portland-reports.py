"""One fixed registered report origin, bounded anonymous requests and robots.

No cloud writes or arbitrary URLs. Original HTML may contain public personal
data; only response metadata is printed, original bytes stay private0600.
"""
from pathlib import Path
import datetime as dt
import hashlib,json,os,ssl,sys,time
import urllib.error,urllib.parse,urllib.request,urllib.robotparser
import certifi

ROOT=Path(__file__).resolve().parents[2]
GROUP=sys.argv[1] if len(sys.argv)>1 else 'maps'
assert GROUP in ('maps','city','kc')
OUT=ROOT/'private/discovery-contact-review-20261205'/('task150-portland-reports' if GROUP=='maps' else 'task150-portland-city-reports' if GROUP=='city' else 'task150-kc-data-review')
OUT.mkdir(mode=0o700,exist_ok=True)
MAN=OUT/'requests.json'
HOST={'maps':'https://www.portlandmaps.com','city':'https://www.portland.gov','kc':'https://data.kcmo.org'}[GROUP]
CTX=ssl.create_default_context(cafile=certifi.where())

def fetch(name,path):
    entries=json.loads(MAN.read_text()) if MAN.exists() else []
    old=next((e for e in entries if e['name']==name),None)
    if old:
        raw=(ROOT/old['path']).read_bytes() if old.get('path') else b''
        if raw: assert old['rawHash']=='sha256:'+hashlib.sha256(raw).hexdigest()
        return raw if old.get('status')==200 else None
    assert len(entries)<12 and path.startswith('/') and not path.startswith('//')
    url=HOST+path
    if any(e.get('status') in (401,403,429) for e in entries):
        print(json.dumps({'name':name,'outcome':'NOT_RUN_AFTER_ACCESS_RESPONSE'}));return None
    if name!='robots':
        robot=next((e for e in entries if e['name']=='robots'),None)
        if not robot or robot.get('status') not in (200,404):
            print(json.dumps({'name':name,'outcome':'NOT_RUN_ROBOTS_UNAVAILABLE'}));return None
        rp=urllib.robotparser.RobotFileParser()
        rp.parse((ROOT/robot['path']).read_text().splitlines() if robot['status']==200 else ['User-agent: *','Disallow:'])
        if not rp.can_fetch('SignFlow-public-source-review',url):
            print(json.dumps({'name':name,'outcome':'NOT_RUN_ROBOTS_DENIED'}));return None
    time.sleep(1.1);e={'name':name,'url':url,'observedAt':dt.datetime.now(dt.timezone.utc).isoformat()};raw=b''
    try:
        req=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'text/html,application/json,text/plain'})
        with urllib.request.urlopen(req,context=CTX,timeout=25) as response:
            e.update(status=response.status,finalUrl=response.url);raw=response.read(3_000_001)
    except urllib.error.HTTPError as error:e['status']=error.code;raw=error.read(100001)
    except Exception as error:e['errorType']=type(error).__name__
    e['bytes']=len(raw)
    if raw:
        p=OUT/(name+'.response')
        with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(raw)
        e.update(path=str(p.relative_to(ROOT)),rawHash='sha256:'+hashlib.sha256(raw).hexdigest())
    entries.append(e)
    if not MAN.exists():os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
    MAN.write_text(json.dumps(entries,indent=2))
    print(json.dumps({k:e.get(k) for k in ['name','status','bytes','errorType']}),flush=True)
    return raw if e.get('status')==200 else None

if __name__=='__main__':
    fetch('robots','/robots.txt')
    if GROUP=='maps':fetch('reports-index','/reports/')
    elif GROUP=='city':
        fetch('official-guide','/ppd/get-permit/check-permit-status')
        fetch('daily-intake-pdf','/ppd/documents/daily-permit-request-list/download')
    else:
        fetch('issued-metadata','/api/views/w8jz-wjgn.json')
        fetch('cpd-metadata','/api/views/ntw8-aacc.json')
        fetch('status-metadata','/api/views/6h9j-mu65.json')
