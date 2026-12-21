"""Capture the exact published New Orleans original PDF in one bounded whole response."""
import argparse
from datetime import datetime, timezone
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
from time import monotonic
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash, _private_file
from run_discovery import PublicReadTransport, ScanError

HISTORY = ROOT/'private/discovery-contact-review-20261205'
OLD = HISTORY/'task150-nola-primary-three-20261210'
RANGE = HISTORY/'task150-nola-document-resume-20261211'
MAX_BYTES = 32_000_000
MAX_SECONDS = 60
UA = 'SignFlow-public-source-review'


def check(value, reason):
    if not value:
        raise ScanError('NOLA_ORIGINAL_PDF_' + reason)


def original_url():
    captures = json.loads(_private_file(OLD,'captures.private.json').read_bytes())
    capture, = [item for item in captures if item['kind']=='ATTACHMENT']
    original_prefix = _private_file(OLD,capture['bodyFile']).read_bytes()
    check(len(original_prefix)==4_000_001 and _hash(original_prefix)==capture['storedBodyHash'], 'PREFIX_SCOPE')
    receipts = json.loads(_private_file(RANGE,'responses.private.json').read_bytes())
    robot, probe = receipts
    check(robot['status'] in (200,404) and probe['status']==200 and not probe['bodyComplete']
          and probe['url']==capture['url'], 'EARLIER_RESPONSE_SCOPE')
    url = capture['url']
    parts = urlsplit(url)
    params = parse_qs(parts.query)
    check(parts.scheme=='https' and parts.netloc=='onestopapp.nola.gov'
          and parts.path=='/GetDocument.aspx' and not parts.fragment
          and set(params)=={'DocID'} and len(params['DocID'])==1
          and re.fullmatch(r'[0-9]{1,20}',params['DocID'][0]), 'DOCUMENT_SCOPE')
    return url, original_prefix


def fetch(transport,url):
    check(not transport.stopped and transport.requests==1 and transport.robots.can_fetch(UA,url),'ACCESS')
    host = urlsplit(url).hostname
    results = socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
    check(results and all(ipaddress.ip_address(answer[4][0]).is_global for answer in results), 'DNS')
    transport.requests += 1
    deadline = monotonic() + MAX_SECONDS
    data = bytearray()
    status = length = None
    headers = {}
    reason = 'INCOMPLETE'
    try:
        req = Request(url,headers={'User-Agent':UA+'/1.0','Accept':'application/pdf','Accept-Encoding':'identity'})
        try:
            response = transport.opener.open(req,timeout=20)
        except HTTPError as error:
            response = error
        with response:
            status = response.status
            headers = {key:response.headers.get(key) for key in ('Content-Type','Content-Encoding','Content-Length')}
            expected = headers.get('Content-Length')
            length = int(expected) if expected and expected.isdigit() else None
            if status!=200:
                reason = f'HTTP_{status}'
            elif response.geturl()!=url:
                reason = 'URL_CHANGED'
            elif headers['Content-Encoding'] not in (None,'identity') or length is not None and length>MAX_BYTES:
                reason = 'ENCODING_OR_SIZE'
            else:
                while monotonic()<deadline:
                    block = response.read1(min(65_536,MAX_BYTES+1-len(data)))
                    if not block:
                        reason = None if length is None or len(data)==length else 'CONTENT_LENGTH_MISMATCH'
                        break
                    data.extend(block)
                    if len(data)>MAX_BYTES:
                        reason = 'SIZE_LIMIT'
                        break
                else:
                    reason = 'DEADLINE'
    except (OSError,http.client.HTTPException) as error:
        reason = type(error).__name__
    observed = datetime.now(timezone.utc).isoformat()
    transport.capture(dict(url=url,kind='ATTACHMENT',status=status,headers=headers,
        observedAt=observed,body=bytes(data),bodyComplete=reason is None,stopReason=reason))
    return bytes(data),reason


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    os.umask(0o077)
    url,prefix=original_url()
    transport=PublicReadTransport(args.output,request_limit=2)
    summary=dict(state='NOT_RUN',pages=None,hash=None,primaryContactReview='NOT_RUN',cloudWrites=0)
    try:
        transport.prepare(url)
        robot,=transport.manifest
        check(robot['status']==404 or re.search(rb'(?im)^\s*user-agent\s*:',
              _private_file(args.output,robot['rawFile']).read_bytes()), 'ROBOTS_BODY')
        check(not transport.robots.request_rate(UA) and (transport.robots.crawl_delay(UA) or 0)<=1,'ROBOTS_RATE')
        body,reason=fetch(transport,url)
        check(reason is None,reason or 'INCOMPLETE')
        check(body.startswith(b'%PDF-') and body.rstrip().endswith(b'%%EOF'), 'PDF_SIGNATURE')
        pdf=_private_file(args.output,transport.manifest[-1]['rawFile'])
        info=subprocess.run(['pdfinfo',str(pdf)],check=True,capture_output=True,timeout=20)
        pages=re.search(rb'^Pages:\s+(\d+)\s*$',info.stdout,re.M)
        check(pages is not None and int(pages[1])>0,'PDF_PAGE_COUNT')
        summary.update(state='COMPLETE_CAPTURE',pages=int(pages[1]),hash=_hash(body),
            bytes=len(body),matchesHistoricalPrefix=body.startswith(prefix))
    except (ScanError,OSError,subprocess.SubprocessError) as error:
        summary.update(state='STOPPED',reason=str(error) if isinstance(error,ScanError) else type(error).__name__)
    summary.update(requests=transport.requests,statuses=[r['status'] for r in transport.manifest],
        manifestHash=_hash((args.output/'manifest.json').read_bytes()) if transport.manifest else None)
    print(json.dumps(summary,sort_keys=True))
    return 0 if summary['state']=='COMPLETE_CAPTURE' else 2


if __name__=='__main__':
    raise SystemExit(main())
