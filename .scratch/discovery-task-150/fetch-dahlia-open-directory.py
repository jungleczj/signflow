"""One named-business OSM query through the project's existing provider.

No phone/account probing, arbitrary host, personal-name search or broad crawl.
Original raw may contain business contacts: private0600, counts only output.
"""
from pathlib import Path
import datetime as dt
import hashlib,json,os,ssl,time,urllib.error,urllib.parse,urllib.request,urllib.robotparser
import certifi
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'private/discovery-contact-review-20261205/task150-dahlia-open-directory';OUT.mkdir(mode=0o700,exist_ok=True)
MAN=OUT/'requests.json';CTX=ssl.create_default_context(cafile=certifi.where())
HOST='https://maps.vk.com';API=HOST+'/osm/tools/overpass/api/interpreter'
QUERY='[out:json][timeout:15];area["boundary"="administrative"]["name"="Seattle"]["admin_level"="8"]->.city;nwr["name"~"^Dahlia Press$",i](area.city);out tags center;'
JOBS=[('robots',HOST+'/robots.txt'),('named-seattle-business',API+'?'+urllib.parse.urlencode({'data':QUERY}))]
robot=None
for name,url in JOBS:
 entries=json.loads(MAN.read_text()) if MAN.exists() else [];old=next((e for e in entries if e['name']==name),None)
 if old:
  raw=(ROOT/old['path']).read_bytes() if old.get('path') else b'';status=old.get('status')
 else:
  assert len(entries)<2
  if any(e.get('status') in (401,403,429) for e in entries):break
  if name!='robots' and (robot is None or not robot.can_fetch('SignFlow-public-source-review',url)):print(json.dumps({'outcome':'NOT_RUN_ROBOTS_UNAVAILABLE_OR_DENIED'}));break
  time.sleep(1.1);e={'name':name,'url':url,'observedAt':dt.datetime.now(dt.timezone.utc).isoformat()};raw=b'';status=None
  try:
   req=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'application/json,text/plain'})
   with urllib.request.urlopen(req,context=CTX,timeout=25) as response:status=response.status;raw=response.read(1_000_001);e['finalUrl']=response.url
  except urllib.error.HTTPError as error:status=error.code;raw=error.read(100001)
  except Exception as error:e['errorType']=type(error).__name__
  e.update(status=status,bytes=len(raw))
  if raw:
   path=OUT/(name+'.response')
   with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(raw)
   e.update(path=str(path.relative_to(ROOT)),rawHash='sha256:'+hashlib.sha256(raw).hexdigest())
  entries.append(e)
  if not MAN.exists():os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
  MAN.write_text(json.dumps(entries,indent=2));print(json.dumps({k:e.get(k) for k in ['name','status','bytes','errorType']}),flush=True)
 if name=='robots' and status in (200,404):robot=urllib.robotparser.RobotFileParser();robot.parse(raw.decode(errors='replace').splitlines() if status==200 else ['User-agent: *','Disallow:'])
