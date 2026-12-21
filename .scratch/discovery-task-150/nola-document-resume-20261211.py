"""One new authorized Range strategy; never restart prior NOLA jobs.

At most 16 requests / 32,000,000 received bytes / 90 seconds. Ordinary proxy
configuration, public DNS, strict TLS, no redirects, cookies, auth or retries.
Stream each response in <=64KiB reads and preserve true incomplete metadata.
"""
from datetime import datetime, timezone
from hashlib import sha256
import http.client
import json
import os
from pathlib import Path
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'.scratch/discovery-task-150/nola-document-resume-20261211'
PRIVATE=ROOT/'private/discovery-contact-review-20261205/task150-nola-document-resume-20261211'
OLD=ROOT/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from public_document_fetch import fetch_public_document
from accela_public_search import _redact


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None


def digest(value):
    return 'sha256:'+sha256(value).hexdigest()


def save(path,value):
    with open(path,'w')as handle:
        json.dump(value,handle,indent=2);handle.write('\n')


def main():
    os.umask(0o077)
    if PRIVATE.exists():
        raise SystemExit('EXISTING_RANGE_RUN_NO_RESTART')
    captures=json.loads((OLD/'captures.private.json').read_bytes())
    old=next(c for c in captures if c['kind']=='ATTACHMENT')
    corrections=json.loads((OLD/'capture-corrections.private.json').read_bytes())
    prefix=(OLD/old['bodyFile']).read_bytes()
    if (len(prefix)!=4_000_001 or digest(prefix)!=old['storedBodyHash']
            or corrections[0]['rawProofReady'] is not False or corrections[0]['originalResponseHash'] is not None):
        raise SystemExit('UNTRUSTED_PREFIX_CORRECTION_REQUIRED')
    url=old['url'];parts=urllib.parse.urlsplit(url)
    if parts.scheme!='https'or parts.netloc!='onestopapp.nola.gov'or parts.path!='/GetDocument.aspx':
        raise SystemExit('EXACT_OBSERVED_PUBLIC_DOCUMENT_REQUIRED')
    PRIVATE.mkdir(parents=True,mode=0o700,exist_ok=False)
    save(PRIVATE/'input.private.json',{'url':url,'parentSourceRecordId':'1125686',
                                      'observedPublicControl':'DocRedirect_FROM_CURRENT_PUBLISHED_SCRIPT',
                                      'oldUntrustedPrefixHash':digest(prefix),'oldPrefixUsedAsCache':False,
                                      'maxRequests':16,'maxReceivedBytes':32_000_000,'deadlineSeconds':90})
    opener=urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
                                      urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
    requests=[];responses=[];started=time.monotonic()

    def resolve(host):
        return sorted({a[4][0]for a in socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)})

    def transport(target,*,headers,timeout_seconds,max_bytes,follow_redirects,verify_tls):
        if follow_redirects or verify_tls is not True or len(requests)>=16:
            raise OSError('TRANSPORT_POLICY')
        item={'sequence':len(requests)+1,'url':target,'method':'GET','requestRange':headers.get('Range'),
              'startedAt':datetime.now(timezone.utc).isoformat(),'state':'PENDING','maxBytes':max_bytes}
        requests.append(item);save(PRIVATE/'requests.private.json',requests)
        body_parts=[];length=0;status=None;response_headers={};complete=False;error_type=None
        request=urllib.request.Request(target,headers={**headers,'User-Agent':'SignFlowSourceResearch/1.0 (+public document range review)',
                                                       'Accept':'application/pdf,text/plain'})
        try:
            try:
                response=opener.open(request,timeout=min(timeout_seconds,max(0.1,90-(time.monotonic()-started))))
            except urllib.error.HTTPError as error:
                response=error
            with response:
                status=response.status
                response_headers={k:v for k,v in response.headers.items() if k.lower()in(
                    'content-range','etag','last-modified','content-type','content-length','content-encoding','accept-ranges')}
                while length<max_bytes:
                    remaining=90-(time.monotonic()-started)
                    if remaining<=0:
                        error_type='DeadlineExceeded';break
                    try:
                        # Limit each blocking socket read to the remaining
                        # round budget as well as the per-request timeout.
                        network_response=response.fp if isinstance(response,urllib.error.HTTPError) else response
                        sock=network_response.fp.raw._sock
                        sock.settimeout(max(0.001,min(timeout_seconds,remaining)))
                        block=response.read(min(65_536,max_bytes-length))
                    except http.client.IncompleteRead as error:
                        block=error.partial[:max_bytes-length]
                        body_parts.append(block);length+=len(block);error_type='IncompleteRead';break
                    if not block:
                        complete=True;break
                    body_parts.append(block);length+=len(block)
                if not complete and error_type is None:
                    error_type='ClientReadLimit'
        except Exception as error:
            error_type=type(error).__name__
        body=b''.join(body_parts);observed=datetime.now(timezone.utc).isoformat()
        item.update(state='RESPONSE'if status is not None else'FAILED',status=status,observedAt=observed,
                    bytes=len(body),bodyComplete=complete,errorType=error_type)
        save(PRIVATE/'requests.private.json',requests)
        print(json.dumps({'sequence':item['sequence'],'path':urllib.parse.urlsplit(target).path,
                          'range':headers.get('Range'),'status':status,'bytes':len(body),
                          'bodyComplete':complete,'errorType':error_type}),flush=True)
        if status is None:
            raise OSError(error_type or'UNKNOWN_NETWORK_FAILURE')
        return {'url':target,'status':status,'headers':response_headers,'body':body,
                'bodyComplete':complete,'errorType':error_type,'observedAt':observed}

    def capture(envelope):
        body=envelope['body'];stored=_redact(body)if b'<input'in body.lower()else body
        name=digest(stored).removeprefix('sha256:')+'.response';path=PRIVATE/name
        if not path.exists():
            with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb')as handle:
                handle.write(stored)
        elif path.read_bytes()!=stored:
            raise ValueError('RESPONSE_HASH_COLLISION')
        responses.append({**{k:v for k,v in envelope.items()if k!='body'},'bodyFile':name,
                          'storedBodyHash':digest(stored),'originalBytesPersisted':body==stored and envelope['bodyComplete']})
        save(PRIVATE/'responses.private.json',responses)
        return {'captureCommitted':True,'inputBodyHash':digest(body)}

    try:
        result=fetch_public_document(url,transport=transport,capture=capture,resolve=resolve,
                                      expected_prefix=prefix[:65_536],max_requests=16,max_total_bytes=32_000_000,
                                      deadline_seconds=90,probe_bytes=65_536,chunk_bytes=3_000_000)
    except Exception as error:
        result={'outcome':'STOPPED_EXCEPTION','reason':type(error).__name__,'rawProofReady':False,
                'requests':len(requests),'chunks':[],'archiveCommitted':False}
    if result.get('documentBody')is not None:
        body=result.pop('documentBody');name='assembled.document.pdf'
        with os.fdopen(os.open(PRIVATE/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb')as handle:
            handle.write(body)
        result['documentFile']=name
    save(PRIVATE/'result.private.json',result)
    safe={'evidenceLabel':'OBSERVED / one bounded public Range strategy',
          'checkedAt':datetime.now(timezone.utc).isoformat(),'parentRecordId':'1125686',
          'outcome':result['outcome'],'reason':result.get('reason'),'rawProofReady':result['rawProofReady'],
          'requestsUsed':len(requests),'maxRequests':16,'receivedBytes':sum(x.get('bytes',0)for x in requests),
          'maxReceivedBytes':32_000_000,'elapsedSeconds':time.monotonic()-started,'deadlineSeconds':90,
          'documentHash':result.get('documentHash'),'documentBytes':result.get('documentBytes'),
          'validatedChunkCount':len(result['chunks']),'prefixComparison':result.get('prefixComparison'),
          'http':[{k:r.get(k)for k in('sequence','requestRange','status','state','bytes','bodyComplete','errorType')}for r in requests],
          'oldPrefixUnchanged':digest((OLD/old['bodyFile']).read_bytes())==digest(prefix),
          'oldPrefixUsedAsCache':False,'databaseCalls':0,'gitCalls':0,'paidCalls':0,'outreach':0,
          'attachmentContacts':'NOT_RUN_NO_COMPLETE_VALIDATED_DOCUMENT','contactsPublished':0,
          'prior24RequestJobRestarted':False,'newIndependentStrategyAuthorized':True}
    BASE.with_suffix('.json').write_text(json.dumps(safe,indent=2)+'\n')
    print(json.dumps({'outcome':safe['outcome'],'reason':safe['reason'],'requestsUsed':len(requests),
                      'receivedBytes':safe['receivedBytes'],'rawProofReady':safe['rawProofReady'],
                      'elapsedSeconds':safe['elapsedSeconds']}),flush=True)


if __name__=='__main__':
    main()
