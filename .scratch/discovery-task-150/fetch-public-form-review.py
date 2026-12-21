"""Public government HTML only, explicit per-origin budgets and robots.

No login, form submission, token reuse or control bypass. Captured pages can
contain personal names: private0600 raw files, metadata/counts only in stdout.
"""
from pathlib import Path
import datetime as dt
import hashlib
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
assert GROUP in ('chicago-bacp','accela','fifty50','kindling','chicago-policy','wacker-geocode','dahlia','gca','nicelynoted','townhub','briarpress','ohso')
OUT=ROOT/'private/discovery-contact-review-20261205/task150-public-form-review'/GROUP
OUT.mkdir(mode=0o700,parents=True,exist_ok=True)
MAN=OUT/'requests.json'
HOST={'chicago-bacp':'https://webapps1.chicago.gov','accela':'https://aca-prod.accela.com','fifty50':'https://www.thefifty50group.com','kindling':'https://www.kindlingchicago.com','chicago-policy':'https://www.chicago.gov','wacker-geocode':'https://geocoding.geo.census.gov','dahlia':'https://www.dahliapress.com','gca':'https://www.greetingcard.org','nicelynoted':'https://www.nicelynoted.com','townhub':'https://townhub.us','briarpress':'https://www.briarpress.org','ohso':'https://ohsobeautifulpaper.com'}[GROUP]
JOBS=[('robots',HOST+'/robots.txt')]+([
 ('liquor-applications',HOST+'/bacplicenseapplications/liquor'),
 ('application-guide',HOST+'/bacplicenseapplications/'),
] if GROUP=='chicago-bacp' else [
 ('birmingham-building',HOST+'/BIRMINGHAM/Cap/CapHome.aspx?module=Building'),
 ('atlanta-home',HOST+'/ATLANTA_GA/Default.aspx'),
] if GROUP=='accela' else [
 ('contact',HOST+'/contact/'),('careers',HOST+'/careers/'),
] if GROUP=='fifty50' else [('management',HOST+'/about/about-kindling-management/')] if GROUP=='kindling' else [
 ('data-terms',HOST+'/city/en/narr/foia/data_disclaimer.html'),
 ('website-disclaimer',HOST+'/city/en/general/disclaimer.html'),
] if GROUP=='chicago-policy' else [
 ('south-address',HOST+'/geocoder/locations/onelineaddress?'+urllib.parse.urlencode({'address':'111 S Wacker Dr, Chicago, IL','benchmark':'Public_AR_Current','format':'json'})),
 ('west-address',HOST+'/geocoder/locations/onelineaddress?'+urllib.parse.urlencode({'address':'111 W Wacker Dr, Chicago, IL','benchmark':'Public_AR_Current','format':'json'})),
] if GROUP=='wacker-geocode' else [('home',HOST+'/'),('contact',HOST+'/contact')] if GROUP=='dahlia' else [('member',HOST+'/member-directory/dahlia-press/')] if GROUP=='gca' else [('interview',HOST+'/meet_the_maker/dahlia-press/')] if GROUP=='nicelynoted' else [('printing-directory',HOST+'/seattle-wa/printing_service/'),('about',HOST+'/about/'),('terms',HOST+'/terms-and-privacy/')] if GROUP=='townhub' else [('business-member',HOST+'/13669')] if GROUP=='briarpress' else [('maker-interview',HOST+'/2018/02/behind-the-stationery-dahlia-press/')])
CTX=ssl.create_default_context(cafile=certifi.where())
robot=None
for name,url in JOBS:
 entries=json.loads(MAN.read_text()) if MAN.exists() else []
 old=next((e for e in entries if e['name']==name),None)
 if old:
  status=old.get('status');raw=(ROOT/old['path']).read_bytes() if old.get('path') else b''
 else:
  assert len(entries)<(4 if GROUP=='townhub' else 3)
  if name!='robots' and (robot is None or not robot.can_fetch('SignFlow-public-source-review',url)):
   print(json.dumps({'name':name,'outcome':'NOT_RUN_ROBOTS_UNKNOWN_OR_DENIED'}));continue
  if any(e.get('status') in (401,403,429) for e in entries):break
  time.sleep(1.1)
  entry={'name':name,'url':url,'observedAt':dt.datetime.now(dt.timezone.utc).isoformat()};raw=b'';status=None
  try:
   req=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'text/html,text/plain'})
   with urllib.request.urlopen(req,context=CTX,timeout=25) as response:
    status=response.status;entry['finalUrl']=response.url;raw=response.read(2_000_001)
  except urllib.error.HTTPError as error:status=error.code;raw=error.read(100001)
  except Exception as error:entry['errorType']=type(error).__name__
  entry.update({'status':status,'bytes':len(raw)})
  if raw:
   path=OUT/(name+'.response')
   with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as file:file.write(raw)
   entry.update({'path':str(path.relative_to(ROOT)),'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest()})
  entries.append(entry)
  if not MAN.exists():os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
  MAN.write_text(json.dumps(entries,indent=2))
  print(json.dumps({'name':name,'status':status,'bytes':len(raw),'errorType':entry.get('errorType')}),flush=True)
 if name=='robots' and status in (200,404):
  robot=urllib.robotparser.RobotFileParser()
  robot.parse(raw.decode(errors='replace').splitlines() if status==200 else ['User-agent: *','Disallow:'])
