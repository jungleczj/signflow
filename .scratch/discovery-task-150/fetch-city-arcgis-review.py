"""Bounded official read-only GIS metadata and queries, private raw bytes.

Published official services only; no authentication, edits or access-control
bypass. Responses may hold public personal data and never go to stdout.
"""
from pathlib import Path
import datetime as dt
import hashlib,json,os,ssl,sys,time
import urllib.error,urllib.parse,urllib.request,urllib.robotparser
import certifi
ROOT=Path(__file__).resolve().parents[2]
GROUP=sys.argv[1]
assert GROUP in ('atlanta','philadelphia')
HOST='https://services5.arcgis.com' if GROUP=='atlanta' else 'https://services.arcgis.com'
SERVICE=(HOST+'/5RxyIIJ9boPdptdo/ArcGIS/rest/services/Building_Permit_Tracker/FeatureServer/2' if GROUP=='atlanta' else HOST+'/fLeGjb7u4uXqeF9q/ArcGIS/rest/services/PERMITS/FeatureServer/0')
OUT=ROOT/'private/discovery-contact-review-20261205/task150-city-arcgis-review'/GROUP
OUT.mkdir(mode=0o700,parents=True,exist_ok=True);OUT.parent.chmod(0o700)
MAN=OUT/'requests.json'; CTX=ssl.create_default_context(cafile=certifi.where())
MAX_REQUESTS=12
def fetch(name,url):
 entries=json.loads(MAN.read_text()) if MAN.exists() else []
 old=next((e for e in entries if e['name']==name),None)
 if old:
  if old.get('status')!=200:return None
  raw=(ROOT/old['path']).read_bytes();assert old['rawHash']=='sha256:'+hashlib.sha256(raw).hexdigest();return raw
 assert len(entries)<MAX_REQUESTS and url.startswith(HOST+'/')
 assert not any(e.get('status') in (401,403,429) for e in entries)
 if name!='robots':
  r=next(e for e in entries if e['name']=='robots');assert r.get('status') in (200,404)
  rob=urllib.robotparser.RobotFileParser();rob.parse((ROOT/r['path']).read_text().splitlines() if r['status']==200 else ['User-agent: *','Disallow:'])
  assert rob.can_fetch('SignFlow-public-source-review',url)
 time.sleep(1.1);e={'name':name,'url':url,'observedAt':dt.datetime.now(dt.timezone.utc).isoformat()};raw=b''
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'application/json,text/plain'})
  with urllib.request.urlopen(req,context=CTX,timeout=25) as response:e.update(status=response.status,finalUrl=response.url);raw=response.read(5_000_001)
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
 print(json.dumps({k:e.get(k) for k in ('name','status','bytes','errorType')}),flush=True)
 return raw if e.get('status')==200 else None
def query(name,params):
 assert int(params.get('resultRecordCount','100'))<=100
 return fetch(name,SERVICE+'/query?'+urllib.parse.urlencode({'f':'json',**params}))
if __name__=='__main__':
 fetch('robots',HOST+'/robots.txt');raw=fetch('layer-metadata',SERVICE+'?f=pjson')
 if raw:
  data=json.loads(raw);print(json.dumps({'fields':[{'name':f['name'],'alias':f.get('alias'),'type':f['type']} for f in data.get('fields',[])],'lastEdit':data.get('editingInfo'),'descriptionPresent':bool(data.get('description'))}),flush=True)
