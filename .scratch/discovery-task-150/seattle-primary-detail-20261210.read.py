"""Bounded exact Seattle original-detail traversal; private captures, no database IO."""
from pathlib import Path
from datetime import datetime, timezone
from hashlib import sha256
from collections import Counter
import json
import os
import re
import socket
import ipaddress
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document

BASE = ROOT / 'private/discovery-contact-review-20261205/task150-seattle-primary-detail-20261210'
PREFIX = ROOT / '.scratch/discovery-task-150/seattle-primary-detail-20261210'
UA = 'SignFlow-public-source-review/1.0'
LIMIT = 8
ALLOWED = {'services.seattle.gov', 'cosaccela.seattle.gov'}

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def private_json(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)


def main():
    if (BASE / 'requests.private.json').exists():
        raise SystemExit('EXISTING_RUN_NOT_REPEATED')
    jobs = json.loads((BASE / 'jobs.private.json').read_text())['jobs']
    attempts = []
    seen = set()
    robots = {}
    blocked = {}
    reports = [{'targetIndex':j['targetIndex'], 'leadId':j['target']['leadId'],
                'sourceKey':j['target']['sourceKey'], 'recordId':j['target']['recordId'],
                'detailStatus':'NOT_RUN', 'contactsStatus':'NOT_RUN', 'attachmentsStatus':'NOT_RUN',
                'subjects':[], 'contactRows':[], 'paths':[], 'publishedLinks':[],
                'buyerAuthority':'UNKNOWN', 'reachability':'UNKNOWN', 'supplierSelection':'UNKNOWN'} for j in jobs]
    queue = [(j['targetIndex'], 'DETAIL', j['url']) for j in jobs]
    opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
        urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())), NoRedirect())

    def persist():
        p = BASE / 'requests.private.json'
        if not p.exists():
            os.close(os.open(p, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600))
        p.write_text(json.dumps(attempts, indent=2))

    def read(url, kind, index):
        if len(attempts) >= LIMIT or url in seen:
            raise ValueError('REQUEST_BUDGET_OR_ALREADY_ATTEMPTED')
        parsed = urllib.parse.urlsplit(url)
        if (parsed.scheme != 'https' or parsed.hostname not in ALLOWED or parsed.username or parsed.password
                or parsed.port not in (None, 443)):
            raise ValueError('UNAPPROVED_PUBLIC_ORIGIN')
        seen.add(url)
        item = {'url':url, 'kind':kind, 'targetIndex':index,
                'attemptedAt':datetime.now(timezone.utc).isoformat(), 'httpStatus':None}
        attempts.append(item)
        persist()
        time.sleep(1.1)
        try:
            for addr in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM):
                if not ipaddress.ip_address(addr[4][0]).is_global:
                    raise ValueError('NONPUBLIC_DNS_ADDRESS')
            req = urllib.request.Request(url, headers={'User-Agent':UA, 'Accept':'text/html,application/pdf,text/plain;q=0.9'})
            try:
                response = opener.open(req, timeout=25)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status = response.code
                raw = response.read(8_000_001)
                item.update(httpStatus=status, observedAt=datetime.now(timezone.utc).isoformat(),
                    contentType=response.headers.get('Content-Type'), location=response.headers.get('Location'))
            digest = sha256(raw).hexdigest()
            rawpath = BASE / (digest + '.response')
            if not rawpath.exists():
                fd = os.open(rawpath, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600)
                with os.fdopen(fd, 'wb') as handle: handle.write(raw)
            item.update(rawHash='sha256:'+digest, bytes=len(raw), rawFile=rawpath.name)
            if status in (401,403,429): blocked[parsed.netloc] = 'HTTP_'+str(status)
            if len(raw)>8_000_000: raise ValueError('BODY_LIMIT_REACHED')
            return item, raw
        except Exception as error:
            item['failureClass'] = type(error).__name__
            blocked[parsed.netloc] = 'TRANSPORT_OR_BODY_FAILURE'
            return item, None
        finally:
            persist()

    while queue:
        index, kind, url = queue.pop(0)
        target = reports[index]
        host = urllib.parse.urlsplit(url).netloc
        if host not in ALLOWED:
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':'UNAPPROVED_PUBLIC_ORIGIN'})
            continue
        if host in blocked:
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':blocked[host]})
            continue
        if len(attempts)>=LIMIT:
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':'GET_BUDGET_EXHAUSTED'})
            continue
        if host not in robots:
            robot_url='https://'+host+'/robots.txt'
            r, body = read(robot_url,'ROBOTS',index)
            if r['httpStatus'] not in (200,404) or body is None:
                blocked[host]='ROBOTS_UNAVAILABLE'
                target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':'ROBOTS_UNAVAILABLE'})
                continue
            parser=urllib.robotparser.RobotFileParser()
            parser.parse(body.decode('utf-8',errors='replace').splitlines() if r['httpStatus']==200 else ['User-agent: *','Disallow:'])
            robots[host]=parser
        if not robots[host].can_fetch(UA,url):
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_ALLOWED','reason':'ROBOTS_DISALLOWED'})
            if kind=='DETAIL':target['detailStatus']='NOT_ALLOWED'
            continue
        if url in seen:
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':'URL_ALREADY_ATTEMPTED'})
            continue
        if len(attempts)>=LIMIT:
            target['paths'].append({'kind':kind,'url':url,'outcome':'NOT_RUN','reason':'GET_BUDGET_EXHAUSTED'})
            continue
        response, body=read(url,kind,index)
        path={k:response[k] for k in ('url','httpStatus','observedAt','rawHash','rawFile') if k in response}
        path['kind']=kind
        target['paths'].append(path)
        if body is None or response['httpStatus'] not in (200,301,302,303,307,308):
            path['outcome']='UNAVAILABLE'
            if kind=='DETAIL':target['detailStatus']='UNAVAILABLE'
            continue
        if response['httpStatus'] in (301,302,303,307,308):
            location=response.get('location')
            path['outcome']='REDIRECT_PUBLISHED' if location else 'UNAVAILABLE'
            if location:
                destination=urllib.parse.urljoin(url,location)
                path['publishedLocation']=destination
                queue.append((index,kind,destination))
            continue
        if 'pdf' in str(response.get('contentType','')).lower():
            path['outcome']='READ_RAW_ATTACHMENT'
            target['attachmentsStatus']='READ_RAW_PARSE_PENDING'
            continue
        try:doc=Document(body).root
        except Exception:
            path['outcome']='UNAVAILABLE';path['reason']='HTML_PARSE_FAILED';continue
        flat=list(doc.walk()); visible=doc.text()
        blocked_form=any(n.tag=='input' and n.attrs.get('type','').lower()=='password' for n in flat)
        captcha=any('captcha' in (n.attrs.get('class','')+' '+n.attrs.get('id','')).lower() for n in flat)
        if blocked_form or captcha:
            blocked[host]='LOGIN_OR_CAPTCHA'
            path['outcome']='NOT_ALLOWED';path['reason']='LOGIN_OR_CAPTCHA'
            if kind=='DETAIL':target['detailStatus']='NOT_ALLOWED'
            continue
        path.update(outcome='READ_HTML',visibleTextFile=response['rawFile'],visibleTextLength=len(visible))
        if kind=='DETAIL':target['detailStatus']='READ_PARSE_PENDING'
        if kind=='CONTACTS':target['contactsStatus']='READ_PARSE_PENDING'
        if kind=='ATTACHMENT':target['attachmentsStatus']='READ_PARSE_PENDING'
        for node in flat:
            if node.tag!='a':continue
            href=node.attrs.get('href','');label=node.text()
            if not re.search(r'contact|attachment|document|\.pdf(?:$|[?])',label+' '+href,re.I):continue
            link={'sourceUrl':url,'label':label,'href':href,'selector':'a[href]','outcome':'NOT_RUN'}
            target['publishedLinks'].append(link)
            if not href or href.startswith(('#','javascript:','mailto:','tel:')):
                link['reason']='VISIBLE_NON_GET_OR_INLINE_LINK';continue
            dest=urllib.parse.urljoin(url,href);parts=urllib.parse.urlsplit(dest)
            if re.search(r'login|signin|upload|create|delete|payment|logout|apply',parts.path,re.I):
                link['reason']='NONREAD_OR_AUTH_PATH';continue
            if parts.scheme!='https' or parts.hostname not in ALLOWED:
                link['reason']='UNAPPROVED_PUBLIC_ORIGIN';continue
            category='CONTACTS' if re.search(r'contacts?',label,re.I) else 'ATTACHMENT'
            if dest not in seen and not any(q[2]==dest for q in queue):queue.append((index,category,dest))
    private_json(BASE/'results.private.json',{'requests':attempts,'targets':reports,'requestLimit':LIMIT,'cloudWrites':0,'retries':0,'confidenceCalculated':False})
    public={'status':'IN_REVIEW','targetCount':len(reports),'requests':len(attempts),'requestBudget':LIMIT,
        'httpResponses':sum(a['httpStatus'] is not None for a in attempts),'httpStatuses':dict(Counter(str(a['httpStatus']) for a in attempts)),
        'detailStates':dict(Counter(r['detailStatus'] for r in reports)),
        'contactsStates':dict(Counter(r['contactsStatus'] for r in reports)),
        'attachmentStates':dict(Counter(r['attachmentsStatus'] for r in reports)),
        'visiblePublishedFollowupLinks':sum(len(r['publishedLinks']) for r in reports),
        'subjectsExtracted':0,'contactRowsExtracted':0,'extractionStatus':'NOT_RUN_PENDING_OFFLINE_REVIEW',
        'retries':0,'cloudWrites':0,'confidenceCalculated':False,'productionSignflowRequests':0,
        'privateResults':str((BASE/'results.private.json').relative_to(ROOT))}
    Path(str(PREFIX)+'.json').write_text(json.dumps(public,indent=2)+'\n')
    print(json.dumps(public))

if __name__=='__main__':main()
