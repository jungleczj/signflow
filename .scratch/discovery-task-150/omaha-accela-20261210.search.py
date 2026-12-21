"""One authorized anonymous public search POST; no credentials/state logging."""
from pathlib import Path
from html.parser import HTMLParser
from hashlib import sha256
from datetime import datetime,timezone,date
import http.cookiejar,json,re,ssl,sys,time,urllib.request,urllib.error,urllib.parse
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from accela_public_fields import inspect_search,search_contract
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-omaha-accela-20261210'
LOG=PRIVATE/'requests.json';URL='https://aca-prod.accela.com/OMAHA/Cap/CapHome.aspx?module=Permits&TabName=Permits'
UA='SignFlowSourceResearch/1.0 (+public-source-verification)'
class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
class Defaults(HTMLParser):
 def __init__(self):super().__init__();self.values={};self.name=None;self.option=None;self.first=None;self.selected=None
 def handle_starttag(self,t,attrs):
  a=dict(attrs)
  if t=='input' and a.get('name') and 'disabled' not in a:
   typ=a.get('type','text').lower()
   if typ in ['submit','image','button','file','password'] or typ in ['radio','checkbox'] and 'checked' not in a:return
   self.values[a['name']]=a.get('value','')
  if t=='select':self.name=a.get('name');self.first=None;self.selected=None
  if t=='option'and self.name:
   val=a.get('value','')
   if self.first is None:self.first=val
   if 'selected'in a:self.selected=val
 def handle_endtag(self,t):
  if t=='select'and self.name:self.values[self.name]=self.selected if self.selected is not None else self.first or '';self.name=None
class Redactor(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=False);self.parts=[]
 def handle_starttag(self,t,attrs):
  text=self.get_starttag_text();a=dict(attrs)
  if t=='input'and a.get('type','').lower()=='hidden':text=re.sub(r'''(?i)(\bvalue\s*=\s*)(["']).*?\2''',r'\1"REDACTED_FORM_STATE"',text,flags=re.S)
  self.parts.append(text)
 def handle_startendtag(self,t,a):self.handle_starttag(t,a)
 def handle_endtag(self,t):self.parts.append('</'+t+'>')
 def handle_data(self,s):self.parts.append(s)
 def handle_entityref(self,n):self.parts.append('&'+n+';')
 def handle_charref(self,n):self.parts.append('&#'+n+';')
 def handle_comment(self,s):self.parts.append('<!--'+s+'-->')
 def handle_decl(self,s):self.parts.append('<!'+s+'>')

entries=json.loads(LOG.read_text());assert len(entries)==3,'One controlled search run only'
jar=http.cookiejar.CookieJar()
import certifi
opener=urllib.request.build_opener(urllib.request.ProxyHandler({'https':'http://127.0.0.1:7897'}),urllib.request.HTTPCookieProcessor(jar),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())),NoRedirect())
def read(method,data=None):
 assert len(entries)<8,'TOTAL_REQUEST_BUDGET'
 request=urllib.request.Request(URL,data=data,method=method,headers={'User-Agent':UA,'Accept':'text/html','Content-Type':'application/x-www-form-urlencoded' if method=='POST' else 'text/plain'})
 if method=='POST':request.add_header('Referer',URL);request.add_header('Origin','https://aca-prod.accela.com')
 observed=datetime.now(timezone.utc).isoformat();status=None;body=b'';error=None;content=None
 try:
  with opener.open(request,timeout=25)as response:status=response.status;body=response.read(2_000_001);content=response.headers.get('Content-Type','')
 except urllib.error.HTTPError as exc:status=exc.code;body=exc.read(2_000_001);content=exc.headers.get('Content-Type','')
 except Exception as exc:error=type(exc).__name__
 item={'sequence':len(entries)+1,'label':'omaha-live-form'if method=='GET'else'omaha-authorized-readonly-search','method':method,'kind':'LIVE_FORM'if method=='GET'else'PUBLIC_SEARCH','url':URL,'observedAt':observed,'status':status,'bytes':len(body),'rawHash':'sha256:'+sha256(body).hexdigest(),'truncated':len(body)>2_000_000,'errorType':error,'opaqueStatePersisted':False,'contentType':content}
 if method=='POST'and status==200:
  redactor=Redactor();redactor.feed(body.decode('utf-8','replace'));sanitized=''.join(redactor.parts)
  for value in opaque_values:
   if len(value)>10 and value in sanitized:raise RuntimeError('OPAQUE_FORM_VALUE_STILL_PRESENT_NO_CAPTURE')
  path=PRIVATE/'05-search-response.redacted.html';path.write_text(sanitized);item.update(bodyFile=path.name,bodyFileIsRedacted=True,storedBodyHash='sha256:'+sha256(sanitized.encode()).hexdigest())
 entries.append(item);LOG.write_text(json.dumps(entries,indent=2)+'\n');print(json.dumps({k:item[k]for k in ['sequence','method','status','bytes','rawHash','errorType']}),flush=True)
 if status!=200 or item['truncated']:raise RuntimeError('HTTP_OR_BODY_STOP')
 page=inspect_search(body,page_url=URL)
 if page['status']in ['LOGIN_REQUIRED','CHALLENGE_OBSERVED','FORM_ORIGIN_MISMATCH']:raise RuntimeError(page['status'])
 return body,page
raw,page=read('GET');contract=search_contract(page,type_label='Remodel of Existing Spaces',since=date(2026,11,11),through=date(2026,12,11))
assert contract['url']==URL
form=Defaults();form.feed(raw.decode('utf-8','replace'));opaque_values=[form.values[k] for k in page['opaqueStateFields']if k in form.values]
form.values.update(contract['fields'])
# Only normal state from this fresh anonymous page is copied in memory.
payload=urllib.parse.urlencode(form.values).encode();time.sleep(1.1)
response,summary=read('POST',payload)
print(json.dumps({'postObservedStatus':summary['status'],'requestsUsed':len(entries),'contractFields':list(contract['fields']),'criteria':{'type':'Remodel of Existing Spaces','start':'11/11/2026','end':'12/10/2026'}}))
# Cookie jar, opaque fields, payload and original response remain memory-only.
