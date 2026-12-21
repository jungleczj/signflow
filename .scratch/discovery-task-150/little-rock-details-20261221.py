"""Repeat the registered three Little Rock exact public application lookups."""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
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

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from accela_public_search import _redact
from discovery_archive_packet import _hash, _private_file
from dynamicportal_lookup import application_search, application_detail, parse_application_detail, PROFILES
from little_rock_application_fields import review_application
from primary_application_fields import Document
from primary_backfill import normalize
from run_discovery import PublicReadTransport, ScanError
from run_little_rock_review import replay, collect

ORIGIN, PATH, _ = PROFILES['LITTLE_ROCK']
AGENT='SignFlow-public-source-review'
CAPTURE_LIMIT=2_000_000


def check(ok, label):
    if not ok:
        raise ScanError('LITTLE_ROCK_DETAIL_'+label)


def scope(directory, pin, since, through):
    read,done=replay(directory,pin)
    result=collect(read,since,through)
    done()
    rows={}
    for row in result['rawRows']:
        rows.setdefault(row['PermitNumber'],[]).append(row)
    candidates=[]
    role_conflicts=[]
    for item in result['reviews']:
        if item['status']!='NEEDS_REVIEW':
            continue
        records=rows[item['recordId']]
        if item['reason']=='CUSTOMER_FACING_USE_UNVERIFIED':
            first=records[0]
            check(all(set(row)==set(first) and all(row[k]==first[k] for k in first if k!='OBJECTID')
                      for row in records),'ROW_INCONSISTENT')
            candidates.append(first)
        elif item['reason']=='SAME_PERMIT_ORIGINAL_FIELD_CONFLICT':
            fields=sorted(k for k in records[0] if k!='OBJECTID' and
                          any(x[k]!=records[0][k] for x in records))
            results=[review_application(row,since,through) for row in records]
            role_conflicts.append(dict(changedOriginalFields=fields,
                rowScopedReasons=dict(Counter(row['reason'] for row in results)),
                originalRoleVariants=len(item['originalSubjects'])))
    check(1<=len(candidates)<=3,'SCOPE_LIMIT')
    return candidates,role_conflicts


def published_form(directory):
    entries=json.loads(_private_file(directory,'manifest.json').read_bytes())
    form=entries[-1]
    body=_private_file(directory,form['rawFile']).read_bytes()
    check(form['status']==200 and form['kind']=='PUBLIC_BUILDING_NUMBER_FORM' and
          _hash(body)==form['rawHash'] and form['url'].startswith(ORIGIN+PATH+'?PID='),'FORM_LINK')
    return form['url']


def store_result(transport,response,kind,url,record_hash):
    body=response['body']
    transport.capture(dict(response,body=_redact(body),url=url,kind=kind,applicationHash=record_hash,
        originalResponseHash=_hash(body),originalBytesPersisted=False))
    check(response['status']==200,'HTTP_'+str(response['status']))
    return body


def post(transport, command, kind, record_hash):
    url=command['url']
    parsed=urlsplit(url)
    check(parsed.scheme+'://'+parsed.netloc==ORIGIN and parsed.path==PATH and not transport.stopped
          and transport.requests<transport.request_limit and transport.robots.can_fetch(AGENT,url),'PUBLIC_POST_BOUNDARY')
    addresses=socket.getaddrinfo(parsed.hostname,443,type=socket.SOCK_STREAM)
    check(addresses and all(ipaddress.ip_address(a[4][0]).is_global for a in addresses),'PUBLIC_DNS')
    transport.requests+=1
    sleep(1.1)
    request=Request(url,data=urlencode(command['form']).encode(),
        headers={'User-Agent':AGENT+'/1.0','Accept':'text/html','Content-Type':'application/x-www-form-urlencoded'})
    try:
        response=transport.opener.open(request,timeout=20)
    except HTTPError as error:
        response=error
    with response:
        status=response.status
        body=response.read(CAPTURE_LIMIT+1)
    check(len(body)<=CAPTURE_LIMIT,'BODY_BUDGET')
    transport.stopped=status in (301,302,303,307,308,401,403,429)
    return store_result(transport,dict(status=status,body=body,observedAt=datetime.now(timezone.utc).isoformat()),
                        kind,url,record_hash)


def verify_detail(body,url,row,since,through):
    result=parse_application_detail(body,url,row['PermitNumber'],profile='LITTLE_ROCK')
    site=' '.join(row[k] for k in ('PropertyAddress','PropertyCity','PropertyState','PropertyZip'))
    check(normalize(result['siteLocation'])==normalize(site),'FULL_PUBLISHED_SITE')
    description=result['description']
    use=result['legalOccupancy']
    review=dict(row)
    if description:
        review['ProjectDesc']=description
    evaluated=review_application(review,since,through)
    root=Document(body).root
    labels=[]
    for n in root.walk():
        if n.tag in ('a','label','h3','h4','h5','span'):
            value=n.text().strip().casefold()
            if value in ('contacts','contact information','attachments','documents','files','applicant','contractors'):
                labels.append(value)
    return dict(result=result,evaluation=dict(
        sourceAppliedOn=evaluated['appliedOn'],detailFullyBound=True,
        detailTextChanged=normalize(row['ProjectDesc'] or '')!=normalize(description or ''),
        legalOccupancyProvided=bool(use),ruleOutcome=evaluated['status'],ruleReason=evaluated['reason'],
        detailMentionsStorefrontUse=bool(re.search(r'\b(?:retail|restaurant|salon|bakery|coffee|storefront|shop)\b',
            (description or '')+' '+(use or ''),re.I)),
        visibleRoleOrDocumentLabels=sorted(set(labels)),contactFieldSearch='NO_DEDICATED_FIELDS_IN_MAPPED_DETAIL',
        contactsStatus='NOT_RUN',attachmentsStatus='NOT_RUN',signStatus='NOT_RUN'))


def replay_details(directory, pin, chosen, since, through):
    manifest=_private_file(directory,'manifest.json').read_bytes()
    check(_hash(manifest)==pin,'PRIOR_MANIFEST_HASH')
    policy,*visits=json.loads(manifest)
    check(policy['kind']=='ROBOTS' and policy['status'] in (200,404) and
          len(visits)%3==0 and 0<len(visits)<=3*len(chosen),'PRIOR_RESPONSE_SHAPE')
    reviews=[]
    for index in range(0,len(visits),3):
        row=chosen[index//3]
        expected=_hash(row['PermitNumber'].encode())
        form,search,detail=visits[index:index+3]
        for item,kind in zip((form,search,detail),('FORM_REDACTED','SEARCH_REDACTED','DETAIL_REDACTED')):
            body=_private_file(directory,item['rawFile']).read_bytes()
            check(item['kind']==kind and item['status']==200 and item['applicationHash']==expected and
                  _hash(body)==item['rawHash'] and not item['originalBytesPersisted'],'PRIOR_RESPONSE_HASH')
        reviews.append(verify_detail(body,detail['url'],row,since,through)['evaluation'])
    return reviews


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--application-capture',required=True,type=Path)
    parser.add_argument('--application-hash',required=True)
    parser.add_argument('--form-capture',required=True,type=Path)
    parser.add_argument('--prior-capture',type=Path)
    parser.add_argument('--prior-hash')
    parser.add_argument('--output',required=True,type=Path)
    parser.add_argument('--since',required=True,type=date.fromisoformat)
    parser.add_argument('--through',required=True,type=date.fromisoformat)
    args=parser.parse_args()
    os.umask(0o077)
    chosen,conflicts=scope(args.application_capture,args.application_hash,args.since,args.through)
    form=published_form(args.form_capture)
    check(bool(args.prior_capture)==bool(args.prior_hash),'PRIOR_ARGUMENTS')
    reviews=replay_details(args.prior_capture,args.prior_hash,chosen,args.since,args.through) if args.prior_capture else []
    reused=len(reviews)
    remaining=chosen[reused:]
    transport=PublicReadTransport(args.output,request_limit=1+3*len(remaining))
    transport.opener.add_handler(HTTPCookieProcessor(CookieJar()))
    reason=None
    try:
        if remaining:
            transport.prepare(form)
            robots,=transport.manifest
            check(not transport.robots.crawl_delay(AGENT) and not transport.robots.request_rate(AGENT)
                  and (robots['status']==404 or re.search(rb'(?im)^\s*user-agent\s*:',
                      _private_file(args.output,robots['rawFile']).read_bytes())),'ROBOTS_POLICY')
        for row in remaining:
            record_hash=_hash(row['PermitNumber'].encode())
            body=store_result(transport,transport.read_html(form),'FORM_REDACTED',form,record_hash)
            first=application_search(body,form,row['PermitNumber'],profile='LITTLE_ROCK')
            result=post(transport,first,'SEARCH_REDACTED',record_hash)
            second=application_detail(result,first['url'],row['PermitNumber'],profile='LITTLE_ROCK')
            detail=post(transport,second,'DETAIL_REDACTED',record_hash)
            reviews.append(verify_detail(detail,second['url'],row,args.since,args.through)['evaluation'])
    except (OSError,ValueError,KeyError,TypeError) as error:
        reason=str(error) if isinstance(error,ScanError) or re.fullmatch(r'DYNAMICPORTAL_[A-Z_]+',str(error)) else type(error).__name__
    manifest=args.output/'manifest.json'
    print(json.dumps(dict(reason=reason,detailsRequested=len(chosen),detailsRead=len(reviews),reusedDetails=reused,
        requests=transport.requests,httpStatuses=[r['status'] for r in transport.manifest],roleConflicts=conflicts,
        reviews=reviews,manifestHash=_hash(manifest.read_bytes()) if manifest.is_file() else None,
        sourceId=9,sourceVersion=1,cloudWrites=0),sort_keys=True))
    return 0 if reason is None else 2


if __name__=='__main__':
    raise SystemExit(main())
