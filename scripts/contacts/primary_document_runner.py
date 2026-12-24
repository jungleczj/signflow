"""Bounded orchestration for DB-owned primary recipes, not a live city worker.

transport(url, timeout_seconds=, max_bytes=, follow_redirects=False) must enforce
DNS/public-address, permission, robots, login/captcha/paywall controls before each read, honor limits,
and return actual url/status/body/contentType/UTC observedAt; policy/no-read
results use outcome NOT_ALLOWED/NOT_RUN/UNAVAILABLE. capture(envelope) persists
immutable bytes privately and confirms captureCommitted=True and the rawHash.
Return archiveCommands to a reviewed shared-reference archive adapter; pass its
real committed batch fingerprint receipt on the next run. Never log this result.
No tenant adoption, scoring, suppression changes, AI, or network implementation.
"""
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
from time import monotonic
from urllib.parse import urldefrag, urljoin, urlsplit
import primary_backfill
from primary_application_fields import Document, extract_application_fields

RULE = 'primary-document-runner-v1'


def _hash(value):
    return 'sha256:'+sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()


def run_primary_documents(source,binding,*,transport,capture,receipt=None):
    if not isinstance(source,dict) or not isinstance(binding,dict):raise ValueError('PRIMARY_RUN_INPUT_INVALID')
    recipe=source.get('configuration',{}).get('primaryContactRecipe')
    parent=binding.get('parentRecord',{})
    if (not isinstance(recipe,dict) or not isinstance(recipe.get('kind'),str)
            or type(source.get('version')) is not int or source['version']<1
            or type(binding.get('leadId')) is not int or binding['leadId']<1
            or type(parent.get('id')) is not int or parent['id']<1
            or type(binding.get('renovationRecordId')) is not int or parent['id']!=binding['renovationRecordId']
            or any(not isinstance(v,str) or not v.strip() for v in [source.get('key'),parent.get('recordId'),
                *[binding.get(k) for k in ('leadKey','regionKey','url','recordNeedle','addressNeedle','actorKey')]])
            or binding.get('unitNeedle') is not None and (not isinstance(binding['unitNeedle'],str) or not binding['unitNeedle'].strip())):
        raise ValueError('PRIMARY_RUN_BINDING_OR_RECIPE_INVALID')
    limit=recipe.get('requestLimit',8);cap=recipe.get('maxBytes',1_000_000);timeout=recipe.get('timeoutSeconds',15)
    if any(type(v) is not int or not 1<=v<=maximum for v,maximum in ((limit,8),(cap,1_000_000),(timeout,15))):
        raise ValueError('PRIMARY_RUN_BUDGET_INVALID')
    start=urldefrag(binding['url'])[0];origin=urlsplit(start)
    extract_application_fields(b'',page_url=start,kind=recipe['kind'])
    base={'archiveCommands':[],'archiveCommitted':False,'needsExternalLookup':False,'missingFields':[]}
    if source.get('permission') not in ('PUBLIC_READ','APPROVED') or source.get('status') not in ('VERIFIED','ACTIVE'):
        return {**base,'outcome':'NOT_ALLOWED','reason':'SOURCE_PERMISSION_OR_STATUS','attempts':[],'requests':0}
    if not isinstance(source.get('permissionUrl'),str) or not source['permissionUrl'].startswith('https://'):
        raise ValueError('PRIMARY_SOURCE_PERMISSION_URL_REQUIRED')
    fargo_report=binding.get('fargoReport')
    if fargo_report is not None:
        from fargo_primary_binding import validate_fargo_report_binding
        proof=validate_fargo_report_binding(source,binding,fargo_report)
        if proof['expectedDetailUrl']!=start:raise ValueError('PRIMARY_FARGO_DETAIL_URL_MISMATCH')
    queue=[start];checks={'DETAIL':{start},'CONTACTS':set(),'ATTACHMENTS':set()}
    attempts={};commands=[];contacts=[];requests=0;total=0;blocked=False;deadline=monotonic()+60
    for url in queue:
        item={'url':url,'outcome':'NOT_RUN'};attempts[url]=item
        if blocked or requests>=limit or monotonic()>=deadline:
            item['reason']='ORIGIN_STOPPED' if blocked else 'REQUEST_BUDGET' if requests>=limit else 'TIME_BUDGET'
            continue
        requests+=1
        try:
            response=transport(url,timeout_seconds=min(timeout,max(0.001,deadline-monotonic())),max_bytes=cap,follow_redirects=False)
        except (TimeoutError,OSError):
            item.update(outcome='UNAVAILABLE',reason='TRANSPORT_UNAVAILABLE');blocked=True;continue
        if response.get('outcome') in ('NOT_ALLOWED','NOT_RUN','UNAVAILABLE'):
            item.update(outcome=response['outcome'],reason='TRANSPORT_ACCESS_STATUS');blocked=True;continue
        body=response.get('body');status=response.get('status');observed=response.get('observedAt')
        if (not isinstance(body,bytes) or len(body)>cap or total+len(body)>4_000_000
                or type(status) is not int or not 100<=status<=599 or response.get('url')!=url):
            raise ValueError('PRIMARY_RESPONSE_INVALID_OR_LIMIT')
        try:
            moment=datetime.fromisoformat(observed.replace('Z','+00:00'))
            if moment.tzinfo is None or moment.utcoffset().total_seconds()!=0 or moment>datetime.now(timezone.utc):raise ValueError()
        except (AttributeError,TypeError,ValueError):
            raise ValueError('PRIMARY_RESPONSE_UTC_REQUIRED') from None
        total+=len(body);digest='sha256:'+sha256(body).hexdigest();content_type=response.get('contentType','')
        envelope={'sourceKey':source['key'],'sourceVersion':source['version'],'leadKey':binding['leadKey'],
            'leadId':binding['leadId'],'regionKey':binding['regionKey'],'parentRecordId':parent['id'],
            'applicationRecordId':parent['recordId'],'url':url,'status':status,'body':body,
            'observedAt':observed,'rawHash':digest,'contentType':content_type,
            'permissionStatus':source['permission'],'permissionUrl':source['permissionUrl'],
            'actorKey':binding['actorKey'],'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
            'idempotencyKey':_hash([source['key'],source['version'],url,status,digest])}
        captured=capture(envelope)
        if not isinstance(captured,dict) or captured.get('captureCommitted') is not True or captured.get('rawHash')!=digest:
            raise ValueError('PRIMARY_CAPTURE_UNCONFIRMED')
        item.update(status=status,rawHash=digest,observedAt=observed,contentType=content_type)
        if status!=200:
            item.update(outcome='NOT_ALLOWED' if status in (401,403,429) else 'UNAVAILABLE',reason='HTTP_'+str(status))
            blocked=True;continue
        if not isinstance(content_type,str) or content_type.split(';')[0].strip().lower() not in ('text/html','application/xhtml+xml'):
            item['reason']='UNSUPPORTED_DOCUMENT';continue
        try:
            document=Document(body).root;visible=primary_backfill.normalize(document.text())
            if fargo_report is not None:
                from fargo_primary_binding import verify_fargo_primary_binding
                verify_fargo_primary_binding(source,binding,fargo_report,body,url,digest)
            address=binding['addressNeedle']
            if source['key']=='contact:tdlr-tenant' and 'publishedDocument' in binding and url==start:
                from primary_batch_plan import tdlr_location
                address=tdlr_location(body,binding,binding['recordNeedle'])
            needles=(address,binding.get('unitNeedle')) if fargo_report is not None else (
                binding['recordNeedle'],address,binding.get('unitNeedle'))
            for needle in needles:
                if needle and not re.search(r'(?<!\w)'+re.escape(primary_backfill.normalize(needle))+r'(?!\w)',visible):
                    raise ValueError('PRIMARY_RECORD_ADDRESS_UNIT_BINDING_MISMATCH')
            job={'leadId':binding['leadId'],'regionKey':binding['regionKey'],'sourceKey':source['key'],
                'sourceVersion':source['version'],'applicationRecordId':parent['recordId'],
                'url':url,'kind':recipe['kind'],'observedAt':observed,'rawHash':digest,
                'recordNeedle':binding['recordNeedle'],'addressNeedle':address,
                'surfaces':{'DETAIL':'READ','CONTACTS':'READ','ATTACHMENTS':'NO_VISIBLE_LINKS'}}
            if fargo_report is not None:
                job['fargoBindingContext']={'source':source,'binding':{k:v for k,v in binding.items() if k!='fargoReport'},
                                            'report':fargo_report}
            parsed=primary_backfill.process_primary_document(job,body)
        except ValueError as error:
            item['reason']='UNSUPPORTED_DOCUMENT' if str(error)=='PRIMARY_SOURCE_URL_INVALID' else str(error)
            continue
        item['outcome']='READ';contacts.extend(parsed['contacts'])
        commands.append({'sourceKey':source['key'],'sourceVersion':source['version'],'leadKey':binding['leadKey'],
            'parentRecordId':parent['id'],'url':url,'rawHash':digest,'observedAt':observed,
            'record':{k:v for k,v in envelope.items() if k!='body'},
            'actorKey':binding['actorKey'],'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','idempotencyKey':parsed['fingerprint'],
            'captureReceipt':captured,'documentFingerprint':parsed['fingerprint'],
            'primaryExtraction':{'ruleVersion':parsed['ruleVersion'],'leadKey':binding['leadKey'],
                'applicationRecordId':parent['recordId'],'subjects':parsed['subjects'],'contacts':parsed['contacts']}})
        if parsed.get('recordBinding'):
            commands[-1]['primaryExtraction']['recordBinding']=parsed['recordBinding']
        for node in document.walk():
            if node.tag!='a':continue
            target=urldefrag(urljoin(url,node.attrs.get('href','')))[0];parts=urlsplit(target);label=node.text().strip()
            surface=('ATTACHMENTS' if re.search(r'attachment|document|\.pdf(?:$|[?])',label+' '+target,re.I) else
                'CONTACTS' if re.fullmatch(r'(?:application |project )?contacts?(?: information)?',label,re.I) else
                'DETAIL' if re.fullmatch(r'(?:application |project )?details?',label,re.I) else None)
            if surface:
                if (parts.scheme!='https' or parts.netloc!=origin.netloc or parts.username or parts.password
                        or re.search(r'login|sign.?in|logout|delete|payment|apply|submit',parts.path+'?'+parts.query,re.I)):
                    key='blocked:'+_hash(target);checks[surface].add(key)
                    attempts[key]={'urlHash':_hash(target),'outcome':'NOT_ALLOWED','reason':'UNSAFE_OR_RESTRICTED_LINK'}
                    continue
                checks[surface].add(target)
                if target not in queue:queue.append(target)
    root_read=attempts[start]['outcome']=='READ';surfaces={}
    for surface,urls in checks.items():
        states=[attempts[u]['outcome'] for u in urls]
        if states:surfaces[surface]=next((s for s in ('NOT_ALLOWED','UNAVAILABLE','NOT_RUN') if s in states),'READ')
        elif not root_read:surfaces[surface]='NOT_RUN'
        elif surface=='ATTACHMENTS' or recipe.get('contacts')=='VISIBLE_PUBLISHED_LINKS_ONLY':surfaces[surface]='NO_VISIBLE_LINKS'
        elif recipe.get('contacts') in ('EXPLICIT_MAIN_TABLE_FIELDS','EXPLICIT_ROLE_SECTIONS'):surfaces[surface]='READ'
        else:surfaces[surface]='NOT_RUN'
    complete=all(s in ('READ','NO_VISIBLE_LINKS') for s in surfaces.values())
    missing=[field for field,channel in (('phone','PHONE'),('email','EMAIL')) if not any(c['channel']==channel for c in contacts)] if complete else []
    fingerprint=_hash({'runnerRule':RULE,'parserRule':primary_backfill.RULE,
        'source':[source['key'],source['version'],recipe,source['permission'],source['permissionUrl'],source['status']],
        'binding':binding,'surfaces':surfaces,'documents':[{k:v for k,v in a.items() if k!='observedAt'} for a in attempts.values()],
        'documentFingerprints':[c['documentFingerprint'] for c in commands]})
    committed=isinstance(receipt,dict) and receipt.get('archiveCommitted') is True and receipt.get('fingerprint')==fingerprint
    return {**base,'outcome':'UNCHANGED_ARCHIVED' if committed else 'READY_TO_ARCHIVE' if commands else 'PRIMARY_REVIEW_PENDING',
        'fingerprint':fingerprint,'archiveCommitted':committed,'archiveCommands':[] if committed else commands,
        'actorKey':binding['actorKey'],'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','idempotencyKey':fingerprint,
        'surfaceStatus':'COMPLETE_VISIBLE_SURFACES' if complete else 'INCOMPLETE','surfaces':surfaces,
        'attempts':list(attempts.values()),'requests':requests,'capturedBytes':total,
        'originalContactCount':len(contacts),'missingFields':missing,'needsExternalLookup':bool(missing),'aiFallbackAllowed':False}
