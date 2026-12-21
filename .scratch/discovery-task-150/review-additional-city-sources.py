"""Two independent public source reviews; private exact bytes, no DB writes."""
from pathlib import Path
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT=Path(__file__).resolve().parents[2]
GROUP=sys.argv[1]
assert GROUP in ('la','columbus')
HOST={'la':'https://data.lacity.org','columbus':'https://gis.columbus.gov'}[GROUP]
OUT=ROOT/'private/discovery-contact-review-20261205/task150-additional-city-review-20261207'/GROUP
OUT.mkdir(parents=True,exist_ok=True,mode=0o700)
MAN=OUT/'requests.json'

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

OPENER=urllib.request.build_opener(urllib.request.ProxyHandler({'https':'http://127.0.0.1:7897'}),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())),NoRedirect())

def fetch(name,url):
    entries=json.loads(MAN.read_text()) if MAN.exists() else []
    previous=next((entry for entry in entries if entry['name']==name),None)
    if previous:
        assert previous['url']==url
        if previous.get('status')!=200:return None
        body=(ROOT/previous['rawPath']).read_bytes();assert previous['rawHash']=='sha256:'+sha256(body).hexdigest();return body
    assert len(entries)<12 and url.startswith(HOST+'/')
    if any(entry.get('status') in (401,403,429) for entry in entries):raise ValueError('STOPPED_PRIOR_DENIAL')
    if name!='robots':
        entry=next(row for row in entries if row['name']=='robots')
        if entry.get('status') not in (200,404):raise ValueError('ROBOTS_UNAVAILABLE')
        rules=urllib.robotparser.RobotFileParser();rules.parse((ROOT/entry['rawPath']).read_text().splitlines() if entry['status']==200 else ['User-agent: *','Disallow:'])
        if not rules.can_fetch('SignFlow-public-source-review',url):raise ValueError('ROBOTS_DISALLOWED')
    time.sleep(1.1);entry={'name':name,'url':url,'observedAt':datetime.now(timezone.utc).isoformat()};body=b''
    try:
        request=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'application/json,text/plain'})
        with OPENER.open(request,timeout=25) as response:body=response.read(3_000_001);entry['status']=response.status
    except urllib.error.HTTPError as error:body=error.read(100_001);entry['status']=error.code
    except Exception as error:entry['errorType']=type(error).__name__
    entry['bytes']=len(body)
    if body:
        path=OUT/(name+'.response')
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(body)
        entry.update(rawPath=str(path.relative_to(ROOT)),rawHash='sha256:'+sha256(body).hexdigest())
    entries.append(entry)
    if not MAN.exists():os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
    MAN.write_text(json.dumps(entries,indent=2))
    print(json.dumps({k:entry.get(k) for k in ['name','status','bytes','errorType']}),flush=True)
    if len(body)>3_000_000:raise ValueError('SOURCE_SIZE_LIMIT')
    return body if entry.get('status')==200 else None

if __name__=='__main__':
    try:
        fetch('robots',HOST+'/robots.txt')
        path='/api/views/gwh9-jnip' if GROUP=='la' else '/arcgis/rest/services/Applications/Neighborhood/MapServer/layers?f=pjson'
        body=fetch('source-metadata',HOST+path)
        if body:
            data=json.loads(body)
            if GROUP=='la':
                result={'id':data.get('id'),'name':data.get('name'),'licenseId':data.get('licenseId'),'lastRowUpdate':data.get('rowsUpdatedAt'),'columns':[{'field':r.get('fieldName'),'type':r.get('dataTypeName'),'description':r.get('description')} for r in data.get('columns',[]) if not r.get('fieldName','').startswith(':')]}
            else:result={'layers':[{'id':r.get('id'),'name':r.get('name'),'fields':[{'field':f['name'],'type':f['type'],'alias':f.get('alias')} for f in r.get('fields',[])]} for r in data.get('layers',[]) if 'permit' in r.get('name','').lower()]}
            (ROOT/f'.scratch/discovery-task-150/{GROUP}-new-source-metadata-summary.json').write_text(json.dumps(result,indent=2))
            print(json.dumps(result),flush=True)
    except Exception as error:
        print(json.dumps({'outcome':'STOPPED','reason':str(error) if isinstance(error,ValueError) else type(error).__name__}),flush=True)
