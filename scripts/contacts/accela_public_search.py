"""Independent public Accela search connector; not a source activation or importer.

transport(method,url,form=...,follow_redirects=False,timeout_seconds=15,
max_bytes=2000000) must maintain only an in-memory anonymous cookie jar and
apply public DNS/TLS, robots, access and rate-limit policy. No credentials,
login, JS execution, guessed URLs, retry or alternate method is supported.
capture receives redactedBody/redactedHash plus originalResponseHash, never
opaque state or cookies. This is not original-byte archive proof. Return records
are private working data, not an approved contact/lead publication.
"""
from datetime import date, datetime
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
import re
import urllib.robotparser
from accela_public_fields import inspect_search, search_contract
from primary_application_fields import Document, Node


class _Defaults(HTMLParser):
    def __init__(self):
        super().__init__();self.values={};self.name=None;self.first=None;self.selected=None
    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag=='input' and attrs.get('name') and 'disabled' not in attrs:
            kind=attrs.get('type','text').lower()
            if kind not in ('submit','image','button','file','password') and not (kind in ('radio','checkbox') and 'checked' not in attrs):
                self.values[attrs['name']]=attrs.get('value','')
        if tag=='select':self.name=attrs.get('name');self.first=None;self.selected=None
        if tag=='option' and self.name:
            if self.first is None:self.first=attrs.get('value','')
            if 'selected' in attrs:self.selected=attrs.get('value','')
    def handle_endtag(self,tag):
        if tag=='select' and self.name:
            self.values[self.name]=self.selected if self.selected is not None else self.first or '';self.name=None


def _redact(body):
    text=body.decode('utf-8','replace');opaque=[]
    def scrub(match):
        tag=match.group(0)
        if re.search(r'''\btype\s*=\s*["']hidden["']''',tag,re.I):
            values=re.findall(r'''\bvalue\s*=\s*(["'])(.*?)\1''',tag,re.I|re.S)
            opaque.extend(value for _,value in values if len(value)>10)
            tag=re.sub(r'''(\bvalue\s*=\s*)(["']).*?\2''',r'\1"REDACTED_FORM_STATE"',tag,flags=re.I|re.S)
        return tag
    text=re.sub(r'<input\b[^>]*>',scrub,text,flags=re.I|re.S)
    for value in sorted(set(opaque),key=len,reverse=True):text=text.replace(value,'REDACTED_FORM_STATE')
    return text.encode()


def _records(body,page_url):
    root=Document(body).root
    table=next((n for n in root.walk() if n.tag=='table' and n.attrs.get('id','').endswith('gdvPermitList')),None)
    total=re.search(r'(\d+)\s+Record results matching your search results',root.text(),re.I)
    records=[];headers=None
    if table:
        for row in table.walk():
            if row.tag!='tr':continue
            cells=[n for n in row.children if isinstance(n,Node) and n.tag in ('td','th')]
            if any(n.tag=='th' for n in cells):headers=[re.sub(r'\W','',n.text()).lower() for n in cells];continue
            if not headers or len(cells)!=len(headers):continue
            values=dict(zip(headers,cells))
            if not all(k in values for k in ('date','permitnumber','description')) or not re.fullmatch(r'\d{2}/\d{2}/\d{4}',values['date'].text()):continue
            links=[]
            for node in values['permitnumber'].walk():
                if node.tag=='a' and node.attrs.get('href'):
                    url=urljoin(page_url,node.attrs['href'])
                    if urlsplit(url).netloc==urlsplit(page_url).netloc and urlsplit(url).scheme=='https' and urlsplit(url).path.endswith('/Cap/CapDetail.aspx'):links.append(url)
            records.append({'recordId':values['permitnumber'].text(),'sourceListDate':values['date'].text(),
                'dateLabel':'Date','applicationDate':None,'qualifiedStorefront':False,
                'dateSemantics':'UNCONFIRMED','description':values['description'].text(),
                'address':values['address'].text() if 'address' in values else None,
                'sourceRole':'NOT_OBSERVED','detailLinks':links,
                'contacts':'NOT_RUN','attachments':'NOT_RUN','procurementAuthority':'UNKNOWN','supplierSelection':'UNKNOWN'})
    return records,int(total.group(1)) if total else None


class _Stop(Exception):
    pass


def read_public_search(source, *, since, through, transport, capture,
                       readonly_post_authorized=False, access_evidence=None, detail_record_id=None):
    base={'outcome':'NOT_RUN','records':[],'recordsRead':0,'requests':0,'rawProofReady':False,
        'archiveCommitted':False,'sourcePermissionUnchanged':True,'sourceActivated':False}
    if readonly_post_authorized is not True:return {**base,'reason':'EXPLICIT_READONLY_SEARCH_AUTHORIZATION_REQUIRED'}
    if source.get('permission') not in ('PUBLIC_READ','APPROVED','REVIEW_REQUIRED'):
        return {**base,'reason':'SOURCE_PERMISSION_NOT_ALLOWED'}
    recipe=source.get('configuration',{}).get('accelaPublicSearchRecipe')
    if (not isinstance(recipe,dict) or recipe.get('version')!=1 or type(source.get('id'))is not int
            or type(source.get('version'))is not int or source['version']<1 or not isinstance(source.get('key'),str)
            or source.get('status') not in ('VERIFIED','ACTIVE')):raise ValueError('ACCELA_SOURCE_RECIPE_INVALID')
    limit=recipe.get('requestLimit',8)
    if type(limit)is not int or not 4<=limit<=8:raise ValueError('ACCELA_REQUEST_BUDGET_INVALID')
    start=source['url'];parsed=urlsplit(start);origin=parsed.scheme+'://'+parsed.netloc
    if parsed.scheme!='https' or parsed.username or parsed.password:raise ValueError('ACCELA_SOURCE_URL_INVALID')
    base.update(sourceId=source['id'],sourceKey=source['key'],sourceVersion=source['version'])
    if any(x.get('origin')==origin and x.get('status')in (401,403,429) for x in (access_evidence or {}).get('origins',[])):
        return {**base,'reason':'ORIGIN_PRIOR_ACCESS_DENIAL'}
    records=[];total=None;attempts=[];robots=None
    def read(method,url,form=None,robots_request=False):
        nonlocal robots
        if len(attempts)>=limit:raise _Stop('REQUEST_BUDGET')
        target=urlsplit(url)
        if target.scheme+'://'+target.netloc!=origin or target.username or target.password:raise _Stop('SOURCE_ORIGIN_CHANGED')
        if not robots_request and (robots is None or not robots.can_fetch('SignFlowSourceResearch/1.0',url)):raise _Stop('ROBOTS_DISALLOWED')
        response=transport(method,url,form=form,follow_redirects=False,timeout_seconds=15,max_bytes=2_000_000)
        body=response.get('body');status=response.get('status');observed=response.get('observedAt')
        if not isinstance(body,bytes) or len(body)>2_000_000 or type(status)is not int or response.get('url')!=url:raise ValueError('ACCELA_RESPONSE_INVALID')
        try:
            moment=datetime.fromisoformat(observed.replace('Z','+00:00'))
            if moment.tzinfo is None or moment.utcoffset().total_seconds()!=0:raise ValueError()
        except (AttributeError,TypeError,ValueError):raise ValueError('ACCELA_RESPONSE_UTC_REQUIRED')from None
        redacted=_redact(body);original_hash='sha256:'+sha256(body).hexdigest();redacted_hash='sha256:'+sha256(redacted).hexdigest()
        envelope={'sourceId':source['id'],'sourceKey':source['key'],'sourceVersion':source['version'],
            'url':url,'method':method,'status':status,'observedAt':observed,'redactedBody':redacted,
            'redactedHash':redacted_hash,'originalResponseHash':original_hash,'originalBytesPersisted':False,
            'rawProofReady':False,'sourcePermission':source.get('permission')}
        receipt=capture(envelope)
        if not isinstance(receipt,dict) or receipt.get('captureCommitted')is not True or receipt.get('redactedHash')!=redacted_hash:raise ValueError('ACCELA_REDACTED_CAPTURE_UNCONFIRMED')
        attempts.append({k:envelope[k] for k in ('url','method','status','observedAt','redactedHash','originalResponseHash','originalBytesPersisted')})
        if robots_request:
            if status not in (200,404):raise _Stop('ROBOTS_HTTP_'+str(status))
            robots=urllib.robotparser.RobotFileParser();robots.parse(body.decode('utf-8','replace').splitlines()if status==200 else ['User-agent: *','Disallow:'])
            return body
        if status!=200:raise _Stop('HTTP_'+str(status))
        page=inspect_search(body,page_url=url)
        if page['status'] in ('CHALLENGE_OBSERVED','LOGIN_REQUIRED','FORM_ORIGIN_MISMATCH'):raise _Stop(page['status'])
        return body
    try:
        read('GET',origin+'/robots.txt',robots_request=True)
        welcome=read('GET',start);observed=inspect_search(welcome,page_url=start)
        search_url=recipe.get('searchUrl')
        if search_url not in observed['observedSearchUrls']:raise _Stop('RECIPE_SEARCH_URL_NOT_OBSERVED')
        form_body=read('GET',search_url);page=inspect_search(form_body,page_url=search_url)
        contract=search_contract(page,type_label=recipe['typeLabel'],since=since,through=through)
        if contract['url']!=search_url:raise _Stop('FORM_ACTION_CHANGED')
        defaults=_Defaults();defaults.feed(form_body.decode('utf-8','replace'));defaults.values.update(contract['fields'])
        result_body=read('POST',search_url,defaults.values)
        records,total=_records(result_body,search_url)
        if detail_record_id:
            matched=[r for r in records if r['recordId']==detail_record_id]
            if len(matched)!=1 or len(matched[0]['detailLinks'])!=1:raise _Stop('DETAIL_RECORD_LINK_NOT_OBSERVED')
            base['detail']={'recordId':detail_record_id,'contacts':'NOT_RUN','attachments':'NOT_RUN'}
            try:read('GET',matched[0]['detailLinks'][0])
            except _Stop:
                base['detail'].update(contacts='NOT_RUN_ACCESS_DENIED',attachments='NOT_RUN_ACCESS_DENIED');raise
            base['detail']['outcome']='DETAIL_READ_APPLICATION_ROLE_PARSER_NOT_CONFIGURED'
        return {**base,'outcome':'RESULT_PAGE_READ'if total is not None and len(records)==total else'PARTIAL_RESULTS',
            'records':records,'recordsRead':len(records),'totalMatches':total,'requests':len(attempts),
            'allPagesComplete':total is not None and len(records)==total,'attempts':attempts}
    except _Stop as error:
        return {**base,'outcome':'STOPPED','reason':str(error),'records':records,'recordsRead':len(records),
            'totalMatches':total,'requests':len(attempts),'allPagesComplete':False,'attempts':attempts}
