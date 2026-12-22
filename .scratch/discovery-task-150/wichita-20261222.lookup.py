"""Follow one exact building number from the preserved public reporting result."""
from datetime import datetime, timezone
from http.cookiejar import CookieJar
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import sys
from time import sleep
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, Request

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parents[1]/'scripts/contacts'))
from accela_public_search import _redact
from discovery_archive_packet import _hash,_private_file
from dynamicportal_lookup import application_search,application_detail,parse_application_detail,PROFILES
from primary_application_fields import Document
from primary_backfill import normalize
from run_discovery import PublicReadTransport

ORIGIN,PATH,_=PROFILES['WICHITA']
UA='SignFlow-public-source-review'

def check(ok,reason):
    if not ok:raise ValueError('WICHITA_LOOKUP_'+reason)

def main():
    private=HERE.parents[1]/'private/discovery-contact-review-20261205/wichita-20261222'
    initial=private/'permit-form'
    manifest=_private_file(initial,'manifest.json').read_bytes()
    check(_hash(manifest)=='sha256:9eecc98efa96f4d63aec3c89439924bd85152cf96e9147697afe8c25483083e6','PUBLIC_LINK_MANIFEST')
    page=json.loads(manifest)[-1]
    form=page['url']
    body=_private_file(initial,page['rawFile']).read_bytes()
    check(_hash(body)==page['rawHash'] and page['status']==200,'PUBLIC_FORM')
    history=json.loads(_private_file(private,'follow-manifest.json').read_bytes())
    report,=[r for r in history if r['kind']=='SEARCH' and r['status']==200]
    saved=_private_file(private,report['rawFile']).read_bytes()
    check(_hash(saved)==report['storedHash'],'REPORT_HASH')
    rows=[]
    for node in Document(saved).root.walk():
        if node.tag=='tr':
            cells=[n.text().strip() for n in node.children if hasattr(n,'tag') and n.tag=='td']
            if len(cells)==9 and re.fullmatch(r'BLD\d{4}-\d{5}',cells[0]):
                rows.append(cells)
    row,=rows
    check(bool(row[1]),'REPORT_ADDRESS')
    target_hash=_hash(row[0].encode())
    os.umask(0o077)
    transport=PublicReadTransport(private/'building-detail',request_limit=4)
    transport.opener.add_handler(HTTPCookieProcessor(CookieJar()))
    result=None
    reason=None
    def capture(response,kind,url):
        original=response['body']
        transport.capture(dict(response,body=_redact(original),kind=kind,url=url,applicationHash=target_hash,
            originalResponseHash=_hash(original),originalBytesPersisted=False))
        check(response['status']==200,'HTTP_'+str(response['status']))
        return original
    def post(command,kind):
        url=command['url'];parts=urlsplit(url)
        check(parts.scheme+'://'+parts.netloc==ORIGIN and parts.path==PATH and not transport.stopped
            and transport.requests<transport.request_limit and transport.robots.can_fetch(UA,url),'POST_SCOPE')
        ips=socket.getaddrinfo(parts.hostname,443,type=socket.SOCK_STREAM)
        check(ips and all(ipaddress.ip_address(a[4][0]).is_global for a in ips),'PUBLIC_DNS')
        transport.requests+=1;sleep(1.1)
        try:response=transport.opener.open(Request(url,data=urlencode(command['form']).encode(),
            headers={'User-Agent':UA+'/1.0','Content-Type':'application/x-www-form-urlencoded','Accept':'text/html'}),timeout=20)
        except HTTPError as error:response=error
        with response:
            status=response.status;raw=response.read(2_000_001)
        check(len(raw)<=2_000_000,'BODY_BUDGET')
        transport.stopped=status in (301,302,303,307,308,401,403,429)
        return capture(dict(status=status,body=raw,observedAt=datetime.now(timezone.utc).isoformat()),kind,url)
    try:
        transport.prepare(form)
        robot,=transport.manifest
        check(robot['status']==404 or re.search(rb'(?im)^\s*user-agent\s*:',_private_file(transport.directory,robot['rawFile']).read_bytes()),'ROBOTS_POLICY')
        raw=capture(transport.read_html(form),'FORM_REDACTED',form)
        search=application_search(raw,form,row[0],profile='WICHITA')
        found=post(search,'SEARCH_REDACTED')
        detail=application_detail(found,search['url'],row[0],profile='WICHITA')
        raw=post(detail,'DETAIL_REDACTED')
        parsed=parse_application_detail(raw,detail['url'],row[0],profile='WICHITA')
        result=dict(applicationNumberMatches=parsed['applicationNumber']==row[0],
            literalReportAddressMatches=normalize(row[1])==normalize(parsed['siteLocation']),
            applicationDateStatus=parsed['applicationDateStatus'],reportReceivedPresent=bool(row[7]),
            issueDatePresent=bool(parsed['issuedDateText']),projectNamePresent=bool(parsed['projectName']),
            contactsStatus=parsed['contactsTab'],attachmentsStatus=parsed['attachments'],confidenceCalculated=False)
    except (ValueError,OSError,KeyError,TypeError) as error:
        reason=str(error) if re.fullmatch(r'(?:WICHITA_LOOKUP|DYNAMICPORTAL)_[A-Z_0-9]+',str(error)) else type(error).__name__
    print(json.dumps(dict(sourceId=38,sourceVersion=1,recordSample='HISTORICAL_PUBLISHED_BUILDING_NUMBER',
        requests=transport.requests,httpStatuses=[r['status'] for r in transport.manifest],reason=reason,result=result,
        manifestHash=_hash(_private_file(transport.directory,'manifest.json').read_bytes()),
        contactsFound=None,candidateCount=None,cloudWrites=0),sort_keys=True))
    return 0 if reason is None else 2

if __name__=='__main__':
    raise SystemExit(main())
