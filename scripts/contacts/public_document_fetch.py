"""Pure, budgeted public HTTP Range assembly through an injected transport.

transport(url, headers=..., timeout_seconds=..., max_bytes=...,
          follow_redirects=False, verify_tls=True) must preserve actual status,
headers and partial bytes. It returns bodyComplete=False/errorType on truncated
or incomplete reads. Capture is durable before interpretation; partial response
hashes never become a document hash. No credentials/cookies/retries or writes.
"""
from datetime import datetime, timezone
from hashlib import sha256
import ipaddress
import re
import time
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser


class _Stop(Exception):
    pass


def _digest(body):
    return 'sha256:'+sha256(body).hexdigest()


def fetch_public_document(url, *, transport, capture, resolve, max_requests=16,
                          max_total_bytes=32_000_000, deadline_seconds=90,
                          probe_bytes=65_536, chunk_bytes=3_000_000,
                          expected_prefix=None, monotonic=time.monotonic):
    """Fetch an exact published HTTPS URL once with validated, ordered ranges.

    The untrusted old prefix is compared only, never used to skip a new range.
    A complete single range can prove its bytes without a version validator;
    multiple ranges without ETag/Last-Modified remain rawProofReady=False.
    The returned documentHash is a local ordered-range hash, not a claim that
    a single whole-response HTTP body was captured or archived in a database.
    """
    p = urlsplit(url)
    if (p.scheme != 'https' or not p.hostname or p.username or p.password or p.fragment
            or p.port not in (None,443) or '.' not in p.hostname
            or p.hostname.endswith(('.local','.localhost','.internal'))
            or re.search(r'login|signin|captcha|payment|delete|logout',p.path,re.I)):
        raise ValueError('PUBLIC_DOCUMENT_URL_INVALID')
    try:
        ipaddress.ip_address(p.hostname)
    except ValueError:
        pass
    else:
        raise ValueError('PUBLIC_DOCUMENT_URL_INVALID')
    if (any(type(n) is not int for n in (max_requests,max_total_bytes,probe_bytes,chunk_bytes))
            or not 1<=max_requests<=16 or not 1<=max_total_bytes<=32_000_000
            or not 1<=probe_bytes<=1_000_000 or not 1<=chunk_bytes<=4_000_000
            or not isinstance(deadline_seconds,(int,float)) or isinstance(deadline_seconds,bool)
            or not 0<deadline_seconds<=90 or expected_prefix is not None and not isinstance(expected_prefix,bytes)):
        raise ValueError('PUBLIC_DOCUMENT_BUDGET_INVALID')
    origin = p.scheme+'://'+p.netloc
    started = monotonic(); requests = 0; received = 0
    chunks = []; bodies = []; total = None; validators = None; prefix_state = 'NOT_SUPPLIED'
    base = {'outcome':'STOPPED','rawProofReady':False,'archiveCommitted':False,
            'wholeResponseCaptured':False,'documentHashMethod':'ORDERED_VALIDATED_RANGE_BYTES'}

    def read(target, headers, max_bytes, kind):
        nonlocal requests,received
        remaining = deadline_seconds-(monotonic()-started)
        if remaining<=0:
            raise _Stop('DEADLINE_EXCEEDED')
        if requests>=max_requests:
            raise _Stop('REQUEST_BUDGET')
        if received>=max_total_bytes:
            raise _Stop('TOTAL_BYTE_BUDGET')
        try:
            addresses = resolve(p.hostname)
        except OSError:
            raise _Stop('PUBLIC_DNS_UNAVAILABLE') from None
        if not addresses or any(not ipaddress.ip_address(a).is_global for a in addresses):
            raise _Stop('PUBLIC_DNS_REQUIRED')
        remaining=deadline_seconds-(monotonic()-started)
        if remaining<=0:
            raise _Stop('DEADLINE_EXCEEDED')
        requests += 1
        try:
            answer = transport(target,headers=headers,timeout_seconds=min(25,remaining),
                               max_bytes=min(max_bytes,max_total_bytes-received),
                               follow_redirects=False,verify_tls=True)
        except OSError as error:
            raise _Stop('TRANSPORT_'+type(error).__name__) from None
        body = answer.get('body'); status = answer.get('status')
        if not isinstance(body,bytes) or type(status) is not int or type(answer.get('bodyComplete')) is not bool:
            raise ValueError('PUBLIC_DOCUMENT_RESPONSE_INVALID')
        try:
            stamp=datetime.fromisoformat(answer['observedAt'].replace('Z','+00:00'))
            if stamp.tzinfo is None or stamp.utcoffset().total_seconds()!=0 or stamp>datetime.now(timezone.utc):
                raise ValueError()
        except (KeyError,AttributeError,ValueError):
            raise ValueError('PUBLIC_DOCUMENT_OBSERVATION_INVALID') from None
        received += len(body)
        complete=answer['bodyComplete']
        response_headers={str(k).lower():v for k,v in answer.get('headers',{}).items()}
        envelope={'url':target,'kind':kind,'sequence':requests,'status':status,
                  'observedAt':answer['observedAt'],'body':body,'bodyComplete':complete,
                  'responseBodyHash':_digest(body) if complete else None,
                  'partialBodyHash':None if complete else _digest(body),
                  'headers':{k:v for k,v in response_headers.items() if k in
                             ('content-range','etag','last-modified','content-type','content-length','content-encoding','accept-ranges')},
                  'errorType':answer.get('errorType'),'requestRange':headers.get('Range')}
        receipt=capture(envelope)
        if not isinstance(receipt,dict) or receipt.get('captureCommitted') is not True or receipt.get('inputBodyHash')!=_digest(body):
            raise ValueError('PUBLIC_DOCUMENT_CAPTURE_UNCONFIRMED')
        if received>max_total_bytes or len(body)>max_bytes:
            raise _Stop('TOTAL_BYTE_BUDGET')
        if answer.get('url')!=target:
            raise _Stop('RESPONSE_URL_CHANGED')
        if status in (401,403,429):
            raise _Stop('HTTP_'+str(status))
        return answer,response_headers

    try:
        robots,_=read(origin+'/robots.txt',{'Accept-Encoding':'identity'},min(100_000,max_total_bytes),'ROBOTS')
        if robots['status'] not in (200,404):
            raise _Stop('ROBOTS_HTTP_'+str(robots['status']))
        if not robots['bodyComplete']:
            raise _Stop('ROBOTS_INCOMPLETE')
        policy=RobotFileParser();policy.parse(robots['body'].decode('utf-8','replace').splitlines()
                                              if robots['status']==200 else ['User-agent: *','Disallow:'])
        if not policy.can_fetch('SignFlowSourceResearch/1.0',url):
            raise _Stop('ROBOTS_DISALLOWED')
        non_document_bytes=received
        start=0
        while total is None or start<total:
            end=start+(probe_bytes if start==0 else chunk_bytes)-1
            if total is not None:
                end=min(end,total-1)
            request_headers={'Range':f'bytes={start}-{end}','Accept-Encoding':'identity'}
            if validators:
                etag,lastmod=validators
                if etag and not etag.startswith('W/'):
                    request_headers['If-Range']=etag
                elif lastmod:
                    request_headers['If-Range']=lastmod
            answer,headers=read(url,request_headers,end-start+2,'RANGE')
            if answer['status']==200:
                raise _Stop('RANGE_UNSUPPORTED_HTTP_200')
            if answer['status']!=206:
                raise _Stop('RANGE_HTTP_'+str(answer['status']))
            if not answer['bodyComplete']:
                raise _Stop('PARTIAL_RESPONSE_'+str(answer.get('errorType') or 'TRUNCATED'))
            if headers.get('content-encoding','identity').lower()!='identity':
                raise _Stop('RANGE_CONTENT_ENCODING_UNSUPPORTED')
            header=headers.get('content-range')
            match=re.fullmatch(r'bytes ([0-9]+)-([0-9]+)/([0-9]+)',header) if isinstance(header,str) else None
            if not match:
                raise _Stop('RANGE_CONTENT_RANGE_INVALID')
            actual_start,actual_end,actual_total=map(int,match.groups())
            if (actual_total<=0 or actual_start!=start or actual_end!=min(end,actual_total-1)
                    or actual_end<actual_start or actual_end>=actual_total or total is not None and actual_total!=total):
                raise _Stop('RANGE_SCOPE_MISMATCH')
            if len(answer['body'])!=actual_end-actual_start+1:
                raise _Stop('RANGE_BODY_LENGTH_MISMATCH')
            if actual_total+non_document_bytes>max_total_bytes:
                raise _Stop('DOCUMENT_EXCEEDS_BYTE_BUDGET')
            current=(headers.get('etag'),headers.get('last-modified'))
            if validators is not None and current!=validators:
                raise _Stop('RANGE_VERSION_CHANGED')
            validators=current;total=actual_total
            if start==0 and expected_prefix is not None:
                length=min(len(expected_prefix),len(answer['body']))
                if answer['body'][:length]!=expected_prefix[:length]:
                    raise _Stop('UNTRUSTED_PREFIX_MISMATCH')
                prefix_state='MATCHED_UNTRUSTED_PREFIX_NOT_USED_AS_CACHE'
            chunks.append({'start':start,'end':actual_end,'total':total,
                           'sha256':_digest(answer['body']),'observedAt':answer['observedAt']})
            bodies.append(answer['body']);start=actual_end+1
        document=b''.join(bodies)
        if monotonic()-started>=deadline_seconds:
            raise _Stop('DEADLINE_EXCEEDED')
        stable=bool(validators and any(validators))
        return {**base,'outcome':'COMPLETE','requests':requests,'receivedBytes':received,
                'documentBytes':len(document),'documentBody':document,'documentHash':_digest(document),
                'chunks':chunks,'validatorState':'STABLE'if stable else'UNAVAILABLE',
                'validators':{'etag':validators[0],'lastModified':validators[1]},
                'rawProofReady':stable or len(chunks)==1,'prefixComparison':prefix_state,
                'elapsedSeconds':monotonic()-started}
    except _Stop as error:
        return {**base,'reason':str(error),'requests':requests,'receivedBytes':received,'chunks':chunks,
                'prefixComparison':prefix_state,'elapsedSeconds':monotonic()-started}
