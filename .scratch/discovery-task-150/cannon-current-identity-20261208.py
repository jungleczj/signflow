"""Bounded public-address-only Cannon source review. Raw/PII remains private."""
from pathlib import Path
import urllib.request, urllib.error, urllib.parse, urllib.robotparser
import json, hashlib, datetime, re, sys
ROOT=Path('private/discovery-contact-review-20261205/task150-cannon-current-identity-20261208')
STATE=ROOT/'requests.json'
UA='SignFlow-PublicSourceReview/1.0'
BUDGET=12
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):return None
OPENER=urllib.request.build_opener(NoRedirect)
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def load():return json.loads(STATE.read_text()) if STATE.exists() else []
def get(kind,url,form=None):
 rows=load();origin=urllib.parse.urlsplit(url).scheme+'://'+urllib.parse.urlsplit(url).netloc
 if len(rows)>=BUDGET:raise RuntimeError('REQUEST_BUDGET_EXHAUSTED')
 if any(x['origin']==origin and x.get('status') in [401,403,429] for x in rows):raise RuntimeError('ORIGIN_ACCESS_DENIED_NO_MORE_REQUESTS')
 row={'method':'POST' if form is not None else 'GET','sequence':len(rows)+1,'kind':kind,'url':url,'origin':origin,'observedAt':now(),'status':None,'outcome':'REQUESTING'}
 rows.append(row);STATE.write_text(json.dumps(rows,indent=2)+'\n')
 try:
  with OPENER.open(urllib.request.Request(url,data=urllib.parse.urlencode(form).encode() if form is not None else None,headers={'User-Agent':UA}),timeout=25) as r:
   raw=r.read(6_000_000);status=r.status;ctype=r.headers.get('Content-Type','')
 except urllib.error.HTTPError as e:
  raw=e.read(6_000_000);status=e.code;ctype=e.headers.get('Content-Type','')
 except Exception as e:
  row.update(outcome='UNAVAILABLE',errorType=type(e).__name__);rows[-1]=row;STATE.write_text(json.dumps(rows,indent=2)+'\n');return row,None
 h=hashlib.sha256(raw).hexdigest();f=f'{len(rows):02d}-{kind}-{h}.response';(ROOT/f).write_bytes(raw)
 row.update(status=status,rawHash=h,rawFile=f,bytes=len(raw),contentType=ctype,outcome='READABLE' if status==200 else 'UNAVAILABLE')
 rows[-1]=row;STATE.write_text(json.dumps(rows,indent=2)+'\n');return row,raw

def permitted(origin,target):
 row,raw=get('robots',origin+'/robots.txt')
 if row['status'] in [401,403,429] or row['status'] is None:return False
 if row['status']==200:
  p=urllib.robotparser.RobotFileParser();p.parse(raw.decode(errors='replace').splitlines());allowed=p.can_fetch(UA,target)
  rows=load();rows[-1]['targetAllowed']=allowed;STATE.write_text(json.dumps(rows,indent=2)+'\n');return allowed
 return row['status'] in [404,410]

def safe_print():
 rows=load();per={o:{'attempts':sum(x['origin']==o for x in rows),'statuses':[x['status'] for x in rows if x['origin']==o]} for o in dict.fromkeys(x['origin'] for x in rows)}
 print(json.dumps({'newHttpRequests':len(rows),'budget':BUDGET,'perOrigin':per,'evidence':[{'kind':x['kind'],'url':x['url'],'status':x['status'],'rawHash':x.get('rawHash'),'observedAt':x['observedAt']} for x in rows]},indent=2))

def phase1():
 if STATE.exists():raise RuntimeError('REQUEST_LOG_EXISTS_USE_EXPLICIT_NEXT_PHASE')
 origin='https://data.texas.gov';tax='https://data.texas.gov/resource/3kx8-uryv.json?'+urllib.parse.urlencode({'$where':"address_number='4410' AND upper(address_text) like '%WILLIAM%CANNON%' AND upper(loc_city)='AUSTIN'",'$limit':100})
 if permitted(origin,tax):
  get('sales-tax-exact-address',tax)
  get('tabc-metadata',origin+'/api/views/7hf9-qc9f.json')
 origin='https://data.austintexas.gov';pr=origin+'/resource/n8ck-xkda.json?'+urllib.parse.urlencode({'folderrsn':'13812621','$limit':2})
 if permitted(origin,pr):
  get('current-pr',pr)
  bp=origin+'/resource/3syk-w9eu.json?'+urllib.parse.urlencode({'$where':"upper(original_address1)='4410 E WILLIAM CANNON DR'",'$limit':201,'$order':'applieddate DESC,project_id DESC'})
  get('same-address-construction',bp)
 origin='https://www.tccsearch.org'
 if permitted(origin,origin+'/'):get('county-dba-index-entry',origin+'/')
 safe_print()

def phase2_tabc():
 rows=load();m=next(x for x in rows if x['kind']=='tabc-metadata')
 if m['status']!=200:raise RuntimeError('NO_METADATA')
 a=json.loads((ROOT/m['rawFile']).read_text());cols=[x['fieldName'] for x in a['columns'] if not x['fieldName'].startswith(':')]
 (ROOT/'tabc-fields.json').write_text(json.dumps(cols,indent=2)+'\n');print(json.dumps({'tabcFields':cols}))


def tabc_query():
 rows=load()
 if any(x['kind']=='tabc-exact-address' for x in rows):raise RuntimeError('SNAPSHOT_EXISTS')
 where="((upper(address) like '4410 %WILLIAM%CANNON%' AND upper(city)='AUSTIN') OR (upper(proposed_loc_line_1) like '4410 %WILLIAM%CANNON%' AND upper(proposed_city)='AUSTIN'))"
 url='https://data.texas.gov/resource/7hf9-qc9f.json?'+urllib.parse.urlencode({'$where':where,'$limit':101})
 robot=next(x for x in rows if x['kind']=='robots' and x['origin']=='https://data.texas.gov')
 rp=urllib.robotparser.RobotFileParser();rp.parse((ROOT/robot['rawFile']).read_text(errors='replace').splitlines())
 if not rp.can_fetch(UA,url):raise RuntimeError('ROBOTS_DENIED')
 get('tabc-exact-address',url);safe_print()


def tdlr_query():
 if any(x['kind']=='tdlr-exact-address' for x in load()):raise RuntimeError('SNAPSHOT_EXISTS')
 a=json.loads(Path('private/discovery-contact-review-20261205/cannon-candidates.json').read_text())
 form=dict(a['evidence'][7]['request'])
 form['LocationAddress']='4410 E WILLIAM CANNON'
 assert '4410' in str(form.get('LocationAddress','')) and 'CANNON' in str(form.get('LocationAddress','')).upper()
 assert not any(any(w in k.lower() for w in ['owner','tenant','person','contact','lastname','firstname']) and bool(v) for k,v in form.items())
 (ROOT/'tdlr-public-address-search-request.json').write_text(json.dumps(form,indent=2)+'\n')
 url='https://www.tdlr.texas.gov/TABS/Search/SearchProjects'
 if permitted('https://www.tdlr.texas.gov',url):get('tdlr-exact-address',url,form)
 safe_print()


def tdlr_house_query():
 if any(x['kind']=='tdlr-house-number-city' for x in load()):raise RuntimeError('SNAPSHOT_EXISTS')
 a=json.loads(Path('private/discovery-contact-review-20261205/cannon-candidates.json').read_text())
 form=dict(a['evidence'][7]['request'])
 assert str(form.get('LocationAddress','')).strip()=='4410'
 assert not any(any(w in k.lower() for w in ['owner','tenant','person','contact','lastname','firstname']) and bool(v) for k,v in form.items())
 (ROOT/'tdlr-house-number-city-request.json').write_text(json.dumps(form,indent=2)+'\n')
 url='https://www.tdlr.texas.gov/TABS/Search/SearchProjects'
 robot=next(x for x in load() if x['kind']=='robots' and x['origin']=='https://www.tdlr.texas.gov')
 rp=urllib.robotparser.RobotFileParser();rp.parse((ROOT/robot['rawFile']).read_text(errors='replace').splitlines())
 if not rp.can_fetch(UA,url):raise RuntimeError('ROBOTS_DENIED')
 get('tdlr-house-number-city',url,form);safe_print()

if __name__=='__main__':
 ROOT.mkdir(parents=True,exist_ok=True)
 {'phase1':phase1,'tabc-fields':phase2_tabc,'tabc-query':tabc_query,'tdlr-query':tdlr_query,'tdlr-house-query':tdlr_house_query,'status':safe_print}[sys.argv[1]]()
