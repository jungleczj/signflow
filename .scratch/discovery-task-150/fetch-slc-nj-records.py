"""Two registered jurisdictions, bounded official anonymous GETs only.

No contact/owner columns selected. Keep complete bytes privately because a
scope/project title can contain incidental public names. Counts only stdout.
"""
from pathlib import Path
import datetime as dt
import hashlib,json,os,ssl,sys,time
import urllib.error,urllib.parse,urllib.request,urllib.robotparser
import certifi
ROOT=Path(__file__).resolve().parents[2]
GROUP=sys.argv[1];assert GROUP in ('slc','nj','seattle')
HOST={'slc':'https://maps.slc.gov','nj':'https://data.nj.gov','seattle':'https://data.seattle.gov'}[GROUP]
SERVICE=HOST+'/server/rest/services/Accela/Accela_Permits_v2/MapServer/1'
OUT=ROOT/'private/discovery-contact-review-20261205/task150-slc-nj-review'/GROUP
OUT.mkdir(mode=0o700,parents=True,exist_ok=True);OUT.parent.chmod(0o700)
MAN=OUT/'requests.json';CTX=ssl.create_default_context(cafile=certifi.where());MAX=12
def fetch(name,url):
 entries=json.loads(MAN.read_text()) if MAN.exists() else []
 old=next((e for e in entries if e['name']==name),None)
 if old:
  if old.get('status')!=200:return None
  raw=(ROOT/old['path']).read_bytes();assert old['rawHash']=='sha256:'+hashlib.sha256(raw).hexdigest();return raw
 assert len(entries)<MAX and url.startswith(HOST+'/')
 assert not any(e.get('status') in (401,403,429) for e in entries)
 if GROUP in ('nj','seattle'):robot_file=ROOT/'private/discovery-contact-review-20261205/task150-source-probe'/('robots-'+urllib.parse.urlsplit(HOST).netloc+'.response');rules=robot_file.read_text().splitlines()
 elif name!='robots':
  r=next(e for e in entries if e['name']=='robots');assert r.get('status') in (200,404)
  rules=(ROOT/r['path']).read_text().splitlines() if r['status']==200 else ['User-agent: *','Disallow:']
 else:rules=['User-agent: *','Disallow:']
 robot=urllib.robotparser.RobotFileParser();robot.parse(rules);assert robot.can_fetch('SignFlow-public-source-review',url)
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
 MAN.write_text(json.dumps(entries,indent=2));print(json.dumps({k:e.get(k) for k in ['name','status','bytes','errorType']}),flush=True)
 return raw if e.get('status')==200 else None
def soda(name,params):
 assert int(params.get('$limit','100'))<=100
 dataset='76t5-zqzr' if GROUP=='seattle' else 'w9se-dmra'
 return fetch(name,HOST+'/resource/'+dataset+'.json?'+urllib.parse.urlencode(params))
def query(name,params):
 assert int(params.get('resultRecordCount','100'))<=100
 return fetch(name,SERVICE+'/query?'+urllib.parse.urlencode({'f':'json',**params}))
if __name__=='__main__':
 if GROUP=='slc':
  robots=fetch('robots',HOST+'/robots.txt')
  entries=json.loads(MAN.read_text());r=next(e for e in entries if e['name']=='robots')
  if r.get('status') not in (200,404):print(json.dumps({'outcome':'NO_QUERY_ROBOTS_UNAVAILABLE_OR_DENIED'}));sys.exit(0)
  raw=fetch('active-building-metadata',SERVICE+'?f=pjson')
  if raw:
   a=json.loads(raw);print(json.dumps({'fields':[{'name':f['name'],'alias':f.get('alias'),'type':f['type']} for f in a.get('fields',[])],'lastEdit':a.get('editingInfo'),'dateSemantics':a.get('dateFieldsTimeReference')}),flush=True)
 elif GROUP=='nj':
  soda('statewide-range-count',{'$select':'count(*) as records,min(permitdate) as first_permit,max(permitdate) as latest_permit,max(processdate) as latest_processing','$limit':'1'})
  soda('recent-issued-count',{'$select':'count(*) as records','$where':"permitdate >= '2026-11-08T00:00:00' AND permitdate < '2026-12-08T00:00:00'",'$limit':'1'})
 else:
  soda('exact-three-storefronts',{'$select':'permitnum,permitclassmapped,permittypemapped,permittypedesc,description,applieddate,issueddate,completeddate,statuscurrent,originaladdress1,originalcity,originalstate,originalzip,link,latitude,longitude','$where':"permitnum in('7163828-CN','7167951-CN','7170560-CN')",'$limit':'3'})
