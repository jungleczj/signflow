"""Bounded normal public origin reads; stop denials/login/captcha; never query PII."""
from datetime import datetime,timezone
from hashlib import sha256
import json
from pathlib import Path
import re,sys

root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport
from fixed_source_scan import ScanError

private=root/'private/discovery-contact-review-20261205/task150-nola-current-tenant-20261211'
private.mkdir(mode=0o700,parents=True,exist_ok=True)
result_path=private/'http-result.private.json'
if result_path.exists():raise SystemExit('EXISTING_RUN_NOT_REPEATED')
# First two URLs were observed in this task's public search, not guessed records.
# Official directories are entry-page readability checks only, no form submission.
targets=[('neighborhood-property-record','https://townofcarrolltonwatch.org/wordpress/property-transfers/'),
         ('commercial-property-record','https://elifinrealty.com/properties/orleans/streets/maple-st/'),
         ('official-business-directory-entry','https://coraweb.sos.la.gov/CommercialSearch/CommercialSearch.aspx'),
         ('official-food-directory-entry','https://eatsafe.la.gov/')]
items=[];requests=0
for key,url in targets:
    if requests>=8:break
    item={'key':key,'url':url,'currentTenantBinding':'UNPROVEN','contactsPublished':False}
    transport=None
    try:
        transport=PublicReadTransport(private/key,request_limit=min(2,8-requests))
        transport.prepare(url)
        response=transport.read(url)
        transport.capture({**response,'url':url,'kind':'PUBLIC_DIRECTORY_OR_PROPERTY_PAGE'})
        raw=response['body'];text=raw.decode('utf-8',errors='replace')
        if response['status']!=200:
            item.update(outcome='UNAVAILABLE',reason='HTTP_'+str(response['status']))
        elif re.search(r'captcha|cf-chl-|challenge-platform|verify you are human|access denied|id=["\x27](?:login|signin)|type=["\x27]password',text,re.I):
            item.update(outcome='UNAVAILABLE',reason='HUMAN_OR_LOGIN_CHALLENGE_NO_INTERACTION')
        else:
            item.update(outcome='READ',status=200,
                        addressTokenPresent=bool(re.search(r'7605.{0,30}MAPLE|MAPLE.{0,15}7605',text,re.I)),
                        iceCreamTokenPresent=bool(re.search(r'ice[ -]?cream',text,re.I)),
                        rawHash='sha256:'+sha256(raw).hexdigest(),observedAt=response['observedAt'],bytes=len(raw))
        if key.startswith('official-') and item['outcome']=='READ':
            # Save exact published same-origin actions/links privately for a
            # future reviewed deterministic adapter; never submit any form now.
            from html.parser import HTMLParser
            from urllib.parse import urljoin,urlsplit
            class Links(HTMLParser):
                def __init__(self):super().__init__();self.links=[];self.forms=[]
                def handle_starttag(self,tag,attrs):
                    a=dict(attrs)
                    if tag=='a' and a.get('href'):
                        full=urljoin(url,a['href'])
                        if urlsplit(full).netloc==urlsplit(url).netloc:self.links.append(full)
                    if tag=='form':self.forms.append({'method':a.get('method','GET').upper(),'action':urljoin(url,a.get('action',''))})
            parser=Links();parser.feed(text)
            item['publishedSameOriginLinks']=sorted(set(parser.links));item['publishedForms']=parser.forms
    except Exception as error:
        item.update(outcome='UNAVAILABLE',reason=str(error) if isinstance(error,ScanError) else type(error).__name__)
    finally:
        used=transport.requests if transport else 0;requests+=used;item['requests']=used
        if transport:
            item['captures']=[{k:v for k,v in x.items() if k in ('kind','url','status','observedAt','rawHash','bytes','rawFile')} for x in transport.manifest]
        items.append(item)
        # Progress contains no page text, person names, phones or emails.
        print(json.dumps({'key':key,'outcome':item['outcome'],'reason':item.get('reason'),'requests':used}),flush=True)
result={'observedAt':datetime.now(timezone.utc).isoformat(),'targets':items,'requests':requests,'requestLimit':8,
        'currentTenantBinding':'UNPROVEN','outreach':False,'contactsPublished':False,'cloudWrites':0}
with result_path.open('x') as handle:json.dump(result,handle,indent=2);handle.write('\n')
result_path.chmod(0o600)
print(json.dumps({'requests':requests,'currentTenantBinding':'UNPROVEN','cloudWrites':0}),flush=True)
