"""New Orleans same-permit role fields only. Private captures, no contact promotion."""
from pathlib import Path
from urllib.parse import urlencode
from urllib.robotparser import RobotFileParser
from datetime import date
import argparse
import base64
import os
import re

from discovery_archive_packet import _hash,_json,_json_bytes,_instant,_private_file
from discovery_archive_sql import PROJECT_REF
from run_discovery import PublicReadTransport

SUBMITTED='us-la-new-orleans-submitted-building'
KEY='us-la-new-orleans-permits'
URL='https://data.nola.gov/resource/rcm3-fn58.json'
PERMISSION='https://data.nola.gov/api/views/rcm3-fn58.json'
FIELDS=('numstring','address','filingdate','issuedate','type','currentstatus','applicant','owner','contractors')
RULE='new-orleans-permit-roles-v1'
LIMIT=101


def check(ok,code):
    if not ok:
        raise ValueError('NOLA_ORIGIN_'+code)


def permit_url(parents):
    numbers=[p['permitnumber'] for p in parents]
    check(0<len(numbers)<=50 and all(isinstance(x,str) and re.fullmatch(r'[0-9]{2}-[0-9]{5}-RENO',x)
        for x in numbers) and len(set(numbers))==len(numbers),'PERMIT_SCOPE')
    where='numstring in ('+','.join("'"+n+"'" for n in sorted(numbers))+')'
    return URL+'?'+urlencode({'$select':','.join(FIELDS),'$where':where,'$order':'numstring,filingdate','$limit':LIMIT})


def day(value):
    if not isinstance(value,str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}(?:T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.][0-9]+)?)?',value):
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def street(value):
    if not isinstance(value,str):
        return ''
    return re.sub(r',\s*NEW ORLEANS$','',' '.join(value.upper().split()))


def extract(parent,rows):
    result=dict(rule=RULE,applicationRecordId=parent['prmtid'],status='NOT_IN_ISSUED_FEED',subjects=[],
                contacts=[],buyerAuthority='UNKNOWN',reachability='UNKNOWN',supplierSelection='UNKNOWN',
                confidenceCalculated=False,sourceExhausted=False,needsExternalLookup=False,
                detailsStatus='NOT_RUN',contactsStatus='NOT_RUN',attachmentsStatus='NOT_RUN')
    matches=[(i,r) for i,r in enumerate(rows) if r.get('numstring')==parent['permitnumber']]
    if not matches:
        return result
    if len(matches)!=1:
        return {**result,'status':'AMBIGUOUS_PERMIT'}
    index,row=matches[0]
    if (not street(parent['address']) or street(row.get('address'))!=street(parent['address'])
            or not day(row.get('filingdate')) or day(row['filingdate'])!=day(parent['application_submitted'])
            or (parent.get('type') and row.get('type')!=parent['type'])):
        return {**result,'status':'CONFLICT'}
    result.update(status='MATCHED',rowSelector=f'$[{index}]')
    for key,role in (('applicant','APPLICANT'),('owner','PROPERTY_OWNER'),('contractors','CONTRACTOR')):
        literal=row.get(key)
        if isinstance(literal,str) and literal.strip().upper() not in ('','UNKNOWN','NONE','N/A','NA','NULL','-'):
            result['subjects'].append(dict(literal=literal,role=role,fieldSelector=f'$[{index}].{key}',
                buyerAuthority='UNKNOWN',reachability='UNKNOWN',verificationMethod='PRIMARY_APPLICATION_RECORD'))
    return result


def current(data,key):
    versions=[s for s in data['source'] if s['source_key']==key]
    check(versions,'MISSING_SOURCE')
    latest=max(x['source_version'] for x in versions)
    found=[x for x in versions if x['source_version']==latest]
    check(len(found)==1,'DUPLICATE_VERSION')
    s=found[0]
    check(s['permission_status']=='PUBLIC_READ' and s['status'] in ('VERIFIED','ACTIVE') and s['sample_readable']
            and isinstance(s['permission_url'],str) and s['permission_url'].startswith('https://'),'PERMISSION')
    return s


def bound(data):
    check(data['projectRef']==PROJECT_REF,'PROJECT')
    _instant(data['observedAt'])
    source=current(data,KEY)
    app=current(data,SUBMITTED)
    check(source['api_endpoint']==URL and source['permission_url']==PERMISSION and source['source_kind']=='ISSUED_PERMIT'
            and [37,'DIRECTORY'] in source['routes'] and app['source_kind']=='APPLICATION' and [37,'DISCOVER'] in app['routes']
            and app['api_endpoint']=='https://data.nola.gov/resource/aib5-en5t.json','ROUTE')
    check(isinstance(data['leads'],list) and 0<len(data['leads'])<=50,'PARENT_COUNT')
    parents=[]
    for lead in data['leads']:
        p=lead['raw_payload']
        check(lead['region_id']==37 and lead['region_key']=='US:LA:CITY:NEW_ORLEANS' and lead['source_id']==app['id']
              and p['format']=='HTTP_RESPONSE_BODY_BASE64_V1' and p['httpStatus']==200 and p['method']=='GET'
              and p['sourceVersion']==app['source_version'] and p['url'].startswith(app['api_endpoint']+'?'),'PARENT_SOURCE')
        body=base64.b64decode(p['body'],validate=True)
        check(_hash(body)==lead['raw_hash']==p['rawHash'] and len(body)<=8000000,'PARENT_HASH')
        page=_json(body)
        found=[(i,row) for i,row in enumerate(page) if str(row['prmtid'])==lead['source_record_id']]
        check(len(found)==1,'PARENT_CARDINALITY')
        index,row=found[0]
        check(p['rowSelector']==f'$[{index}]' and row==p['row'] and p['rowCanonicalHash']==_hash(_json_bytes(row))
              and row['address']==lead['address'] and day(row['application_submitted'])==day(lead['applied_on'])
              and day(lead['applied_on']) and (not lead['unit'] or row['address'].upper().endswith(' UNIT '+lead['unit'].upper())),
              'PARENT_LOCATION')
        parents.append(row)
    permit_url(parents)
    return source,parents


def evaluate(parents,rows):
    ids={p['permitnumber'] for p in parents}
    check(isinstance(rows,list) and len(rows)<LIMIT and all(isinstance(row,dict) and isinstance(row.get('numstring'),str)
          and row['numstring'] in ids
          and set(row)<=set(FIELDS) and all(isinstance(v,str) for v in row.values()) for row in rows),'INVALID_RESPONSE')
    return [extract(p,rows) for p in parents]


def replay_issued(directory,manifest_hash,source,parents,observed):
    """Re-bind the actual response to this exact set of applications without another HTTP read."""
    manifest=_private_file(directory,'manifest.json').read_bytes()
    check(_hash(manifest)==manifest_hash,'MANIFEST_HASH')
    items=_json(manifest)
    check(isinstance(items,list) and len(items)==2 and all(isinstance(x,dict) for x in items),'CAPTURE_COUNT')
    robots,page=items
    url=permit_url(parents)
    check(robots['kind']=='ROBOTS' and robots['url']=='https://data.nola.gov/robots.txt'
          and robots['status'] in (200,404) and page['status']==200 and page['url']==url
          and page['sourceKey']==KEY and page['permissionUrl']==PERMISSION and page['permission']=='PUBLIC_READ'
          and page['sourceId']==source['id'] and page['sourceVersion']==source['source_version']
          and page['kind']=='APPLICATION_ROLE_FIELDS','CAPTURE_SCOPE')
    previous=_instant(observed)
    bodies=[]
    for item in items:
        moment=_instant(item['observedAt'])
        check(previous<=moment,'CAPTURE_ORDER')
        previous=moment
        check(re.fullmatch(r'[0-9a-f]{64}[.]response',item['rawFile']),'FILENAME')
        raw=_private_file(directory,item['rawFile']).read_bytes()
        check(_hash(raw)==item['rawHash'] and item['rawFile']==item['rawHash'][7:]+'.response'
              and len(raw)==item['bytes']<=8000000,'CAPTURE_HASH')
        bodies.append(raw)
    policy=RobotFileParser()
    policy.parse(bodies[0].decode().splitlines() if robots['status']==200 else ['User-agent: *','Disallow:'])
    check(all(policy.can_fetch('SignFlow-public-source-review',u) for u in (URL,url)),'ROBOTS')
    return page,bodies[1],evaluate(parents,_json(bodies[1]))


def fetch(data,directory):
    s,parents=bound(data)
    url=permit_url(parents)
    t=PublicReadTransport(directory,request_limit=2)
    t.prepare(URL)
    response=t.read(url)
    t.capture({**response,'kind':'APPLICATION_ROLE_FIELDS','url':url,'sourceId':s['id'],'sourceVersion':s['source_version'],
               'sourceKey':KEY,'permissionUrl':PERMISSION,'permission':s['permission_status']})
    check(response['status']==200 and len(response['body'])<=8000000,'HTTP_RESPONSE')
    _instant(response['observedAt'])
    rows=_json(response['body'])
    result=evaluate(parents,rows)
    with os.fdopen(os.open(directory/'result.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
        handle.write(_json_bytes(result))
    return dict(requests=t.requests,applications=len(parents),rows=len(rows),
                matched=sum(i['status']=='MATCHED' for i in result),subjects=sum(len(i['subjects']) for i in result),
                phoneEmailColumns=0,cloudWrites=0)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',type=Path,required=True)
    parser.add_argument('--snapshot-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    try:
        raw=args.snapshot.read_bytes()
        check(_hash(raw)==args.snapshot_hash,'PREFLIGHT_HASH')
        print(fetch(_json(raw)['rows'][0]['result'],args.output))
    except (ValueError,KeyError,OSError,TypeError,IndexError) as e:
        raise SystemExit(str(e) if re.fullmatch('NOLA_ORIGIN_[A-Z_]+',str(e)) else type(e).__name__) from None
