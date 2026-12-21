"""Bounded no-cookie public official GET capture; only this review directory.

Run one reviewed URL at a time. No automatic redirects, retries or login.
HTML hidden state values are redacted before persistence; raw and stored hashes
remain separate. stdout contains no body, cookie, token or personal values.
"""
from datetime import datetime,timezone
from hashlib import sha256
import json,os,re,ssl,sys,time
from pathlib import Path
from urllib.parse import urlsplit,urlencode
from urllib.request import Request,build_opener,HTTPRedirectHandler,HTTPSHandler,ProxyHandler,getproxies
from urllib.error import HTTPError,URLError
from urllib.robotparser import RobotFileParser

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'private/discovery-contact-review-20261205/nyc-dcwp-identity-20261212'
OUT.mkdir(mode=0o700,parents=True,exist_ok=True)
assert not OUT.is_symlink() and OUT.stat().st_mode&0o777==0o700
INDEX=OUT/'requests.private.json'
items=json.loads(INDEX.read_text()) if INDEX.exists() else []
if sys.argv[1]=='--lead':
    lead_id=int(sys.argv[2]);assert lead_id in (39,40)
    binding=json.loads((ROOT/f'private/discovery-contact-review-20261205/nyc-live-primary-20261211/lead{lead_id}.manifest.private.json').read_bytes())['binding']
    assert binding['sourceId']==345 and binding['sourceVersion']==4 and binding['leadId']==lead_id
    packet=json.loads((ROOT/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211/packet.private.json').read_bytes())
    row=next(r['rawPayload'] for r in packet['records'] if r['recordId']==binding['parentRecord']['recordId'])
    fields=('license_nbr','business_name','dba_trade_name','business_unique_id','business_category','license_type',
            'license_status','license_creation_date','lic_expir_dd','contact_phone','address_type','address_building',
            'address_street_name','address_street_name_2','street3','unit_type','apt_suite','address_city','address_state',
            'address_zip','address_borough','bin','bbl')
    def literal(value):return "'"+value.strip().upper().replace("'","''")+"'"
    where=' AND '.join('upper('+f+') = '+literal(row[k]) for f,k in
                      (('address_building','house_no'),('address_street_name','street_name'),('address_borough','borough')))
    where+=" AND upper(address_state) = 'NY'"
    url='https://data.cityofnewyork.us/resource/w7w3-xahh.json?'+urlencode(
        {'$select':','.join(fields),'$where':where,'$order':'license_nbr ASC','$limit':100})
else:lead_id=None;url=sys.argv[1]
p=urlsplit(url)
assert p.scheme=='https' and p.hostname and p.hostname=='data.cityofnewyork.us' and not p.username and not p.password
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
if lead_id:item.update(leadId=lead_id,queryPurpose='EXACT_ORIGINAL_BUILDING_STREET_BOROUGH_STATE_NO_DATE_FILTER',rowLimit=100)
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
safe={k:v for k,v in item.items() if k not in ('file',)}
if lead_id:
    safe.pop('url');safe.update(endpoint='https://data.cityofnewyork.us/resource/w7w3-xahh.json',queryHash='sha256:'+sha256(url.encode()).hexdigest())
print(json.dumps(safe))
