"""Bounded no-cookie public official GET capture; only this review directory.

Run one reviewed URL at a time. No automatic redirects, retries or login.
HTML hidden state values are redacted before persistence; raw and stored hashes
remain separate. stdout contains no body, cookie, token or personal values.
"""
from datetime import datetime,timezone
from hashlib import sha256
import json,os,re,ssl,sys,time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request,build_opener,HTTPRedirectHandler,HTTPSHandler,ProxyHandler,getproxies
from urllib.error import HTTPError,URLError
from urllib.robotparser import RobotFileParser

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'private/discovery-contact-review-20261205/nyc-original-detail-20261212'
OUT.mkdir(mode=0o700,parents=True,exist_ok=True)
assert not OUT.is_symlink() and OUT.stat().st_mode&0o777==0o700
INDEX=OUT/'requests.private.json'
items=json.loads(INDEX.read_text()) if INDEX.exists() else []
url=sys.argv[1];p=urlsplit(url)
assert p.scheme=='https' and p.hostname and p.hostname.endswith('.nyc.gov') and not p.username and not p.password
assert p.port in (None,443) and not p.fragment and len(items)<8
assert not any(x['url']==url and 'status' in x for x in items),'NO_DUPLICATE_HTTP_RESPONSE'
assert not any(x.get('status') in (401,403,429) or x.get('restricted') is True for x in items),'ORIGIN_REVIEW_STOPPED'
UA='SignFlow-public-source-review/1.0'
if p.path!='/robots.txt':
    previous=[x for x in items if x['url']=='https://'+p.netloc+'/robots.txt' and 'status' in x]
    assert len(previous)==1 and previous[0].get('status') in (200,404),'ROBOTS_NOT_REVIEWED'
    parser=RobotFileParser();entry=previous[0]
    parser.parse((OUT/entry['file']).read_text().splitlines() if entry['status']==200 else ['User-agent: *','Disallow:'])
    assert parser.can_fetch(UA,url),'ROBOTS_DISALLOW'
    delay=parser.crawl_delay(UA) or 0
    assert delay<=15,'ROBOTS_DELAY_EXCEEDS_BUDGET'
    if delay:time.sleep(delay)
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None
opener=build_opener(ProxyHandler(getproxies()),HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
item={'url':url,'observedAt':datetime.now(timezone.utc).isoformat(),'method':'GET','retries':0}
def save(path,data):
    with os.fdopen(os.open(path,os.O_CREAT|os.O_WRONLY|os.O_EXCL,0o600),'wb') as h:h.write(data)
try:
    req=Request(url,headers={'User-Agent':UA,'Accept':'text/html,application/json,application/pdf,text/plain'})
    try:response=opener.open(req,timeout=20)
    except HTTPError as e:response=e
    with response:
        body=response.read(2_000_001);status=response.code;ctype=response.headers.get('Content-Type','')
        location=response.headers.get('Location')
    item.update(status=status,bytes=len(body),contentType=ctype,rawHash='sha256:'+sha256(body).hexdigest())
    if location:item['location']=location
    if len(body)>2_000_000:item.update(outcome='UNAVAILABLE',reason='BODY_LIMIT',complete=False)
    else:
        restricted=bool(re.search(rb'verify you are human|access denied|login required|sign in to (?:view|continue)|g-recaptcha|hcaptcha|cf-chl|type=["\x27]password',body,re.I))
        item['restricted']=restricted
        # Public HTML can carry viewstate/CSRF fields, never keep their values.
        def redact(match):
            tag=match.group(0)
            if re.search(rb'type\s*=\s*["\x27]hidden|name\s*=\s*["\x27](?:__|csrf|token)',tag,re.I):
                return re.sub(rb'(value\s*=\s*)(["\x27])[^"\x27]*\2',rb'\1"[REDACTED]"',tag,flags=re.I)
            return tag
        stored=re.sub(rb'<input\b[^>]*>',redact,body,flags=re.I)
        redacted=stored!=body
        name=sha256(stored).hexdigest()+'.response'
        if not (OUT/name).exists():save(OUT/name,stored)
        item.update(file=name,storedHash='sha256:'+sha256(stored).hexdigest(),redacted=redacted,
                    rawProofReady=not redacted,complete=True,
                    outcome='NOT_ALLOWED' if status in (401,403,429) or restricted else 'READ' if status==200 else 'UNAVAILABLE')
except (OSError,URLError,TimeoutError) as e:
    item.update(outcome='UNAVAILABLE',errorClass=type(e).__name__,
                reasonClass=type(getattr(e,'reason',e)).__name__,httpResponseReceived=False)
items.append(item)
if INDEX.exists():
    revision=OUT/('requests-'+str(len(items))+'.private.json');save(revision,(json.dumps(items,indent=2)+'\n').encode())
    os.replace(revision,INDEX)
else:save(INDEX,(json.dumps(items,indent=2)+'\n').encode())
print(json.dumps({k:v for k,v in item.items() if k not in ('file',)}))
