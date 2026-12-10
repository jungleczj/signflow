"""Read observed public Accela labels/actions; never execute JS or submit forms.

Returned contracts contain field names and public search criteria only. Opaque
form state, cookies, input text values, record details and contact values are
never returned. A caller must obtain separate authorization before any POST.
"""
from datetime import date, timedelta
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
import re

VOID = {'area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'}


def _text(value):
    return re.sub(r'\s+', ' ', value).strip()


class _Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.stack=[]; self.text=[]; self.forms=[]; self.fields=[]
        self.state=[]; self.select=None; self.option=None; self.anchor=None; self.search_events=[]; self.challenge=False

    def handle_starttag(self, tag, attributes):
        attrs=dict(attributes)
        hidden=tag in ('script','style') or 'hidden' in attrs or attrs.get('aria-hidden')=='true' or bool(re.search(r'display\s*:\s*none|visibility\s*:\s*hidden',attrs.get('style',''),re.I))
        visible=not hidden and not any(x[1] for x in self.stack)
        if tag not in VOID:self.stack.append((tag,hidden))
        if tag=='form':self.forms.append({'method':attrs.get('method','GET').upper(),'action':attrs.get('action','')})
        if tag=='input' and attrs.get('type','').lower()=='hidden':
            if attrs.get('name'):self.state.append(attrs['name'])
        if tag in ('input','select') and visible and attrs.get('name') and attrs.get('type','').lower() not in ('hidden','password'):
            field={'name':attrs['name'],'id':attrs.get('id'),'type':'select' if tag=='select' else attrs.get('type','text')}
            if tag=='select':field['options']=[];self.select=field
            self.fields.append(field)
        if tag=='option' and self.select is not None:self.option={'value':attrs.get('value',''),'label':''}
        if tag=='a' and visible:self.anchor={'href':attrs.get('href',''),'title':attrs.get('title',''),'label':''}
        if visible and attrs.get('type')!='hidden' and tag in ('div','iframe','input','img','textarea'):
            marker=attrs.get('class','')+' '+attrs.get('id','')
            if re.search(r'\bg-recaptcha\b|\bh-captcha\b|cf-chl-|captcha(?:image|input|container)',marker,re.I):self.challenge=True

    def handle_endtag(self, tag):
        if tag=='option' and self.option is not None:
            self.option['label']=_text(self.option['label']);self.select['options'].append(self.option);self.option=None
        if tag=='select':self.select=None
        if tag=='a' and self.anchor:
            if _text(self.anchor['title'] or self.anchor['label']).lower()=='search':
                match=re.search(r'WebForm_PostBackOptions\(["\']([^"\']+)["\']',self.anchor['href'])
                if match:self.search_events.append(match.group(1))
            self.anchor=None
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0]==tag:self.stack=self.stack[:i];break

    def handle_data(self, value):
        if not any(x[1] for x in self.stack):
            self.text.append(value)
            if self.option is not None:self.option['label']+=value
            if self.anchor is not None:self.anchor['label']+=' '+value


def inspect_search(html, *, page_url):
    if isinstance(html,bytes):html=html.decode('utf-8','replace')
    if not isinstance(html,str) or len(html)>2_000_000:raise ValueError('ACCELA_PUBLIC_HTML_INVALID')
    origin=urlsplit(page_url)
    if origin.scheme!='https' or origin.username or origin.password:raise ValueError('ACCELA_PUBLIC_URL_INVALID')
    parser=_Page();parser.feed(html);visible=_text(' '.join(parser.text))
    challenge=parser.challenge or bool(re.search(r'verify (?:that )?you are human|access denied|request blocked',visible,re.I))
    login=bool(re.search(r'(?:please|must) (?:be )?(?:log(?:ged)? in|sign(?:ed)? in).*?(?:continue|access)|login is required',visible,re.I))
    observed=[]
    for match in re.finditer(r'''["']((?:/[^"'<>]+/)?Cap/CapHome\.aspx\?[^"'<>]+)["']''',unescape(html)):
        value=urljoin(page_url,match.group(1));parsed=urlsplit(value)
        if (parsed.scheme,parsed.netloc)==(origin.scheme,origin.netloc):observed.append(value)
    result={'status':'PUBLIC_LINK_ONLY' if observed else 'NO_PUBLIC_SEARCH_OBSERVED','challengeObserved':challenge,
        'observedSearchUrls':sorted(set(observed)),'opaqueStateFields':sorted(set(parser.state)),
        'fields':[{k:v for k,v in f.items() if k!='options' or f['name'].endswith(('$ddlGSPermitType','$ddlSearchType'))} for f in parser.fields],
        'searchEventTargets':sorted(set(parser.search_events)),
        'dateSemantics':'SEARCH_DATE_LABEL_ONLY_APPLICATION_DATE_UNCONFIRMED'}
    if challenge:result['status']='CHALLENGE_OBSERVED';return result
    if login:result['status']='LOGIN_REQUIRED';return result
    if len(parser.forms)==1:
        form=parser.forms[0];action=urljoin(page_url,form['action']);target=urlsplit(action)
        result.update(method=form['method'],action=action)
        if (target.scheme,target.netloc)!=(origin.scheme,origin.netloc):result['status']='FORM_ORIGIN_MISMATCH'
        elif parser.search_events and form['method']=='POST' and any(f['name'].endswith('$ddlGSPermitType') for f in parser.fields):result['status']='PUBLIC_SEARCH_FORM_OBSERVED'
    return result


def search_contract(page, *, type_label, since, through):
    if page.get('status')!='PUBLIC_SEARCH_FORM_OBSERVED':raise ValueError('ACCELA_PUBLIC_SEARCH_REQUIRED')
    if type(since)is not date or type(through)is not date or not since<through or through-since>timedelta(days=31):raise ValueError('ACCELA_SEARCH_DATE_BOUNDS_INVALID')
    fields=page['fields'];types=[f for f in fields if f['name'].endswith('$ddlGSPermitType')]
    selected=[o for f in types for o in f.get('options',[]) if o['label']==type_label]
    if len(types)!=1 or len(selected)!=1:raise ValueError('ACCELA_TYPE_LABEL_NOT_OBSERVED')
    if not selected[0]['value'].startswith('Permits/BUILDING/COMMERCIAL/'):raise ValueError('ACCELA_COMMERCIAL_TYPE_REQUIRED')
    def name(suffix):
        matches=[f['name'] for f in fields if f['name'].endswith(suffix)]
        if len(matches)!=1:raise ValueError('ACCELA_SEARCH_FIELD_NOT_OBSERVED')
        return matches[0]
    events=page['searchEventTargets']
    if len(events)!=1:raise ValueError('ACCELA_SEARCH_ACTION_AMBIGUOUS')
    general=next(f for f in fields if f['name']==name('$ddlSearchType'))
    choices=[o['value'] for o in general.get('options',[]) if o['label']=='General Search']
    if len(choices)!=1:raise ValueError('ACCELA_GENERAL_SEARCH_NOT_OBSERVED')
    return {'method':'POST','url':page['action'],'contentType':'application/x-www-form-urlencoded','executed':False,
        'operation':'READ_EXISTING_PUBLIC_APPLICATIONS','requiresExplicitPostAuthorization':True,
        'fields':{'__EVENTTARGET':events[0],'__EVENTARGUMENT':'',name('$ddlSearchType'):choices[0],
            types[0]['name']:selected[0]['value'],name('$txtGSStartDate'):since.strftime('%m/%d/%Y'),
            name('$txtGSEndDate'):(through-timedelta(days=1)).strftime('%m/%d/%Y')},
        'opaqueStateFieldNames':page['opaqueStateFields'],'opaqueStatePolicy':'COPY_CURRENT_ANONYMOUS_FORM_IN_MEMORY_ONLY_NEVER_LOG_OR_PERSIST',
        'dateSemantics':page['dateSemantics'],'stopOn':['LOGIN_REQUIRED','CHALLENGE_OBSERVED','HTTP_401','HTTP_403','HTTP_429']}
