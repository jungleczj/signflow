"""Exact original application-map permit -> actual public form -> one anonymous lookup.

No credentials or arbitrary POST. Anonymous cookies stay in memory; request
state is never logged separately. Original result bytes stay private only.
Fresh form captures are redacted and never claimed as byte-original proof.
"""
from pathlib import Path
from urllib.parse import urlsplit,urlencode
from datetime import datetime,timezone
from http.cookiejar import CookieJar
import sys,os,json,re,time,urllib.request,urllib.error,socket,ipaddress
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
from primary_application_fields import Document
from dynamicportal_lookup import application_search,application_detail
from run_discovery import PublicReadTransport,ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=D/'little-rock-window';m=_json((p/'manifest.json').read_bytes())
selected=next(i for i in _json((p/'shop-term-candidates.private.json').read_bytes()) if i['page']==2 and i['index']==161)
pages=[i for i in m if i.get('kind')=='WINDOW_APPLICATION_PAGE'];page=pages[selected['page']-1]
body=(p/page['rawFile']).read_bytes();assert _hash(body)==page['rawHash']
row=_json(body)['features'][selected['index']]['attributes'];assert row==selected['attributes']
permit=row['PermitNumber'];assert re.fullmatch(r'\d{9}',permit)
p=D/'little-rock-building-form';m=_json((p/'manifest.json').read_bytes());old=m[-1];url=old['url']
assert urlsplit(url).scheme+'://'+urlsplit(url).netloc=='https://permitpayment.littlerock.gov' and urlsplit(url).path=='/ips_PD/Views/CDR/GeneralLookUp.aspx'
detail_requested='--detail' in sys.argv
os.umask(0o077);t=PublicReadTransport(D/('little-rock-application-detail' if detail_requested else 'little-rock-application-lookup'),request_limit=4 if detail_requested else 3)
t.opener.add_handler(urllib.request.HTTPCookieProcessor(CookieJar()))
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_html(url)
 if r['status']!=200:raise ScanError('FORM_HTTP_STOP')
 # Never print or serialize the original hidden state values.
 from accela_public_search import _redact
 t.capture(dict(r,body=_redact(r['body']),url=url,kind='FRESH_PUBLIC_FORM_REDACTED',
    originalResponseHash=_hash(r['body']),originalBytesPersisted=False))
 command=application_search(r['body'],url,permit,profile='LITTLE_ROCK')
 target=command['url'];parsed=urlsplit(target)
 if not t.robots.can_fetch('SignFlow-public-source-review',target) or t.stopped or t.requests>=t.request_limit:
  raise ScanError('READONLY_POST_DENIED_OR_BUDGET')
 for a in socket.getaddrinfo(parsed.hostname,443,type=socket.SOCK_STREAM):
  if not ipaddress.ip_address(a[4][0]).is_global:raise ScanError('PUBLIC_DNS_REQUIRED')
 t.requests+=1;time.sleep(1.1)
 req=urllib.request.Request(target,data=urlencode(command['form']).encode(),headers={
   'User-Agent':'SignFlow-public-source-review/1.0','Accept':'text/html','Content-Type':'application/x-www-form-urlencoded'})
 try:response=t.opener.open(req,timeout=25)
 except urllib.error.HTTPError as e:response=e
 with response:
  body=response.read(8000001);status=response.code;location=response.headers.get('Location')
 if len(body)>8000000:raise ScanError('RESPONSE_LIMIT')
 r=dict(status=status,body=body,observedAt=datetime.now(timezone.utc).isoformat())
 t.capture(dict(r,url=target,kind='EXACT_APPLICATION_LOOKUP_RESULT',method='POST',requestType='READONLY_APPLICATION_NUMBER',
   applicationHash=_hash(permit.encode()),sourceApplicationPageHash=page['rawHash'],location=location))
 if status!=200:raise ScanError('POST_HTTP_STOP')
 if detail_requested:
  command=application_detail(body,target,permit,profile='LITTLE_ROCK');target=command['url'];parsed=urlsplit(target)
  if not t.robots.can_fetch('SignFlow-public-source-review',target) or t.requests>=t.request_limit:
   raise ScanError('DETAIL_ROBOTS_OR_BUDGET')
  for a in socket.getaddrinfo(parsed.hostname,443,type=socket.SOCK_STREAM):
   if not ipaddress.ip_address(a[4][0]).is_global:raise ScanError('PUBLIC_DNS_REQUIRED')
  t.requests+=1;time.sleep(1.1)
  request=urllib.request.Request(target,data=urlencode(command['form']).encode(),headers={
   'User-Agent':'SignFlow-public-source-review/1.0','Accept':'text/html','Content-Type':'application/x-www-form-urlencoded'})
  try:response=t.opener.open(request,timeout=25)
  except urllib.error.HTTPError as e:response=e
  with response:
   body=response.read(8000001);status=response.code;location=response.headers.get('Location')
  if len(body)>8000000:raise ScanError('RESPONSE_LIMIT')
  r=dict(status=status,body=body,observedAt=datetime.now(timezone.utc).isoformat())
  t.capture(dict(r,url=target,kind='EXACT_APPLICATION_DETAIL_RESULT',method='POST',requestType='READONLY_EXACT_RESULT_ANCHOR',
    applicationHash=_hash(permit.encode()),sourceApplicationPageHash=page['rawHash'],location=location))
  if status!=200:raise ScanError('DETAIL_POST_HTTP_STOP')
 root=Document(body).root;visible=root.text();links=[]
 for n in root.walk():
  if n.tag=='a' and re.search(r'General|Detail|Application|Permit',n.attrs.get('href',''),re.I):
   links.append(dict(labelHash=_hash(n.text().encode()),href=n.attrs['href']))
 result=dict(status='DETAIL_RESULT_READ' if detail_requested else 'LOOKUP_RESULT_READ',requests=t.requests,rawHash=_hash(body),
   exactApplicationVisible=permit in visible,applicationHash=_hash(permit.encode()),
   noResultMessage=bool(re.search(r'no (?:record|result|application)|not found',visible,re.I)),
   publicResultLinks=links,cloudWrites=0)
 print(json.dumps(result))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes'],kind=r['kind']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
