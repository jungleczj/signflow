"""Official linked static CSV research, bounded and private. No cloud writes."""
from pathlib import Path
from datetime import datetime,timezone
from hashlib import sha256
import csv,io,json,os,re,socket,ipaddress,ssl,time,urllib.request,urllib.error,urllib.parse
from urllib.robotparser import RobotFileParser
BASE=Path('private/discovery-contact-review-20261205/little-rock-static-csv-20261211')
BASE.mkdir(mode=0o700,exist_ok=False)
REPORT=Path('.scratch/discovery-task-150/little-rock-static-csv-20261211.json')
urls=[('permits','https://littlerock.gov/wp-content/uploads/Planning_and_Development_Permits_-_January_2019_to_Year_to_Date_20260430.csv'),('licenses','https://littlerock.gov/wp-content/uploads/Business_Licenses_20260430.csv')]
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
opener=urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
report={'evidenceLabel':'OBSERVED / normal linked official CSV read','regionKey':'US:AR:CITY:LITTLE_ROCK','requests':[],'files':[],'cloudWrites':0,'sourceActivated':False,'contactsPublished':0,'currentMerchantBinding':'NOT_RUN','applicationFreshnessVerified':False}
def save(name,body):
 p=BASE/name
 with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(body)
def get(name,url,cap):
 if len(report['requests'])>=6:raise ValueError('REQUEST_BUDGET')
 p=urllib.parse.urlsplit(url)
 if p.scheme!='https' or p.netloc!='littlerock.gov' or p.username or p.password:raise ValueError('ORIGIN_NOT_ALLOWED')
 addresses=socket.getaddrinfo(p.hostname,443,type=socket.SOCK_STREAM)
 if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):raise ValueError('NONPUBLIC_DNS')
 start=datetime.now(timezone.utc).isoformat();row={'url':url,'kind':name,'method':'GET','requestedAt':start,'maxBytes':cap}
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'text/csv,text/plain,text/html'})
  try:response=opener.open(req,timeout=20)
  except urllib.error.HTTPError as e:response=e
  with response:
   body=response.read(cap+1);row.update(httpStatus=response.code,contentType=response.headers.get('Content-Type',''),observedAt=datetime.now(timezone.utc).isoformat(),lastModified=response.headers.get('Last-Modified'))
  row.update(bytes=len(body),rawHash='sha256:'+sha256(body).hexdigest(),complete=len(body)<=cap,rawFile=name+'.response')
  save(name+'.response',body)
  report['requests'].append(row)
  if len(body)>cap:raise ValueError('BODY_LIMIT_INCOMPLETE')
  if row['httpStatus'] not in(200,404) or row['httpStatus']==404 and name!='robots':raise ValueError('HTTP_STOP_'+str(row['httpStatus']))
  return row,body
 except OSError as error:
  row.update(outcome='UNAVAILABLE',errorClass=type(error).__name__,observedAt=datetime.now(timezone.utc).isoformat())
  if isinstance(error,urllib.error.URLError):row['transportCauseType']=type(error.reason).__name__
  report['requests'].append(row);raise ValueError('TRANSPORT_UNAVAILABLE') from None
try:
 row,raw=get('robots','https://littlerock.gov/robots.txt',100000)
 if row['httpStatus']==200 and raw.lstrip().startswith(b'<'):raise ValueError('ROBOTS_NOT_POLICY')
 robots=RobotFileParser();robots.parse(raw.decode().splitlines() if row['httpStatus']==200 else ['User-agent: *','Disallow:'])
 delay=robots.crawl_delay('SignFlow-public-source-review') or 1
 if delay>30:raise ValueError('CRAWL_DELAY_REQUIRES_CONTINUATION')
 for name,url in urls:
  if not robots.can_fetch('SignFlow-public-source-review',url):raise ValueError('ROBOTS_DISALLOWED')
  time.sleep(delay)
  entry,raw=get(name,url,16000000)
  if raw.lstrip().lower().startswith((b'<!doctype html',b'<html')):raise ValueError('EXPECTED_CSV_NOT_HTML')
  text=raw.decode('utf-16' if raw.startswith((b'\xff\xfe',b'\xfe\xff')) else 'utf-8-sig')
  rows=csv.DictReader(io.StringIO(text));fields=rows.fieldnames
  if not fields or len(fields)>200:raise ValueError('CSV_HEADER_INVALID')
  date_fields=[f for f in fields if re.search('date|applied|issued|expire',f,re.I)]
  count=0;date_stats={f:{'validDateCount':0,'unknownNonemptyCount':0,'minimum':None,'maximum':None} for f in date_fields}
  contact_fields=[f for f in fields if re.search('phone|email|e-mail',f,re.I)];populated={f:0 for f in contact_fields}
  for data in rows:
   if None in data:raise ValueError('CSV_ROW_SHAPE_INVALID')
   count+=1
   for f in contact_fields:populated[f]+=bool(data.get(f,'').strip())
   for f in date_fields:
    v=(data.get(f) or '').strip()
    if not v:continue
    parsed=None
    for fmt in ('%Y-%m-%d','%Y-%m-%d %H:%M:%S','%m/%d/%Y','%m/%d/%Y %H:%M:%S','%m/%d/%Y %I:%M:%S %p','%Y-%m-%dT%H:%M:%S.%f','%Y-%m-%dT%H:%M:%S'):
     try:parsed=datetime.strptime(v,fmt).date().isoformat();break
     except ValueError:pass
    st=date_stats[f]
    if parsed:st['validDateCount']+=1;st['minimum']=min(st['minimum'] or parsed,parsed);st['maximum']=max(st['maximum'] or parsed,parsed)
    else:st['unknownNonemptyCount']+=1
  report['files'].append({'name':name,'url':url,'rawHash':entry['rawHash'],'observedAt':entry['observedAt'],'complete':True,'bytes':len(raw),'rowCount':count,'fields':fields,'dateFieldStats':date_stats,'contactFieldPopulatedCounts':populated,'roleValuesPublished':False,'currentTenantVerified':False})
 report['outcome']='FILES_READ_PENDING_SEMANTICS_AND_PERMISSION'
except (ValueError,UnicodeError) as error:report.update(outcome='STOPPED',reason=str(error))
REPORT.write_text(json.dumps(report,indent=2)+chr(10))
save('requests.private.json',json.dumps(report['requests'],indent=2).encode())
print(json.dumps(report));raise SystemExit(0 if report.get('outcome')=='FILES_READ_PENDING_SEMANTICS_AND_PERMISSION' else 2)
