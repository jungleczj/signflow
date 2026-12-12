"""Austin's published sign/banner filings, including open and historical rows.

An address identifies a site, not a business. Only an explicit application
parent plus an exact, unconflicted sign location links the current filing.
This reader never removes a lead or changes application dates.
"""
from pathlib import Path
from urllib.parse import urlencode
import argparse
import math
import re
import os
from austin_site_review import street_parts, MAX_METERS
from discovery_archive_packet import _json, _json_bytes, _hash, _instant
from discovery_archive_sql import PROJECT_REF
from review_permit_cohort import require
from run_discovery import PublicReadTransport

KEY='TX-AUSTIN-SIGN-BANNER'
ENDPOINT='https://data.austintexas.gov/resource/8wgz-z8nv.json'
POLICY='https://data.austintexas.gov/d/8wgz-z8nv'
RULE='austin-sign-parent-site-v1'
SIGN_FIELDS=('permit_id','permit_parent_id','permit_number','permit_location_name','permit_in_date',
             'permit_status','permit_sub_type','permit_work_type','latitude','longitude')
LIMIT=5000
WORDS={'NORTH':'N','SOUTH':'S','EAST':'E','WEST':'W','STREET':'ST','AVENUE':'AVE',
       'BOULEVARD':'BLVD','ROAD':'RD','LANE':'LN','DRIVE':'DR','PARKWAY':'PKWY',
       'TRAIL':'TRL','COURT':'CT','CIRCLE':'CIR','COVE':'CV','BLDG':'BLDG','BUILDING':'BLDG',
       'SUITE':'UNIT','STE':'UNIT','SPACE':'UNIT'}


def subject(lead):
    parts=street_parts(lead.get('address'))
    require(parts and parts[2]==lead.get('unit') and isinstance(lead.get('source_record_id'),str)
            and re.fullmatch(r'[0-9]{1,20}',lead['source_record_id']), 'UNSUPPORTED_SIGN_SITE')
    return parts


def sign_url(leads):
    require(isinstance(leads,list) and 0<len(leads)<=25,'SIGN_LIMIT')
    houses=sorted({subject(l)[0].split()[0] for l in leads})
    parents=sorted(set(l['source_record_id'] for l in leads))
    require(len(parents)==len(leads),'SIGN_DUPLICATE_PARENT')
    where="permit_parent_id in ("+','.join("'"+n+"'" for n in parents)+") OR "
    where+=' OR '.join("permit_location_name like '%"+n+"%'" for n in houses)
    return ENDPOINT+'?'+urlencode({'$select':','.join(SIGN_FIELDS),'$where':where,
                                  '$limit':LIMIT,'$order':'permit_id,permit_number,permit_in_date'})


def validate(leads, rows):
    require(isinstance(rows,list) and len(rows)<LIMIT,'SIGN_TRUNCATED_OR_ERROR')
    houses={subject(l)[0].split()[0] for l in leads}
    parents={l['source_record_id'] for l in leads}
    seen=set()
    for r in rows:
        require(isinstance(r,dict) and set(r)<=set(SIGN_FIELDS) and all(isinstance(v,str) for v in r.values())
                and all(r.get(k,'').strip() for k in ('permit_id','permit_number','permit_status','permit_sub_type'))
                and (r.get('permit_parent_id') in parents or any(h in r.get('permit_location_name','') for h in houses)),
                'INVALID_SIGN_ROW')
        key=_hash(_json_bytes(r))
        require(key not in seen,'DUPLICATE_SIGN_ROW')
        seen.add(key)


def normalize(value):
    tokens=re.sub(r'#\s*',' UNIT ',str(value or '').upper().replace('.','').replace(',',' ')).split()
    return ' '.join(WORDS.get(t,t) for t in tokens)


def _distance(lead,row):
    if not (row.get('longitude') or row.get('latitude')):
        return None
    try:
        x,y=float(row['longitude']),float(row['latitude'])
        u,v=lead['longitude'],lead['latitude']
        if not (-99<x<-97 and -99<u<-97 and 29<y<31 and 29<v<31):
            return math.inf
        return math.hypot(math.radians(y-v),math.radians(x-u)*math.cos(math.radians((y+v)/2)))*6371000
    except (KeyError,TypeError,ValueError,OverflowError):
        return math.inf


def assess(lead,rows):
    street,bldg,unit=subject(lead)
    matches=[];unclear=[];others=[]
    for index,row in enumerate(rows):
        linked=lead['source_record_id']==row.get('permit_parent_id')
        label=normalize(row.get('permit_location_name'))
        parts=street_parts(label)
        close=_distance(lead,row)
        same_point=close is not None and close<=MAX_METERS
        same_street=normalize(street)
        selector=f'$[{index}]'
        if linked:
            good=(label==normalize(lead['address']) and row.get('permit_sub_type','').upper() in ('SIGN','SIGN PERMIT')
                  and (close is None or same_point))
            (matches if good else unclear).append(selector)
        elif parts and parts[0]==same_street:
            if (parts[1] and bldg and parts[1]!=bldg) or (parts[2] and unit and parts[2]!=unit):
                others.append(selector)
            else:
                unclear.append(selector)
        elif parts and [w for w in parts[0].split() if w not in ('N','S','E','W')] == [
                w for w in same_street.split() if w not in ('N','S','E','W')]:
            unclear.append(selector)
        elif (not parts and close is not None and math.isfinite(close) and close>1000
              and label.split()[:1]==street.split()[:1] and '1/2' not in label
              and not label.startswith(same_street+' ') and set(same_street.split()[1:-1]).isdisjoint(
                  set(label.split()[1:])-{'N','S','E','W'})
              and any(w in label.split()[1:] for w in ('ST','AVE','LN','DR','RD','BLVD','TRL','CT','CIR','WAY','CV','PKWY'))
              and same_street.split()[-1] not in label.split()[1:]):
            # Same house number on an unrelated street with a different suffix and a distant point.
            continue
        elif same_point or label.startswith(same_street+' ') or (not parts and label.split()[:1]==street.split()[:1]):
            unclear.append(selector)
    return dict(leadId=lead['id'],status='MATCH_FOUND' if matches else 'AMBIGUOUS' if unclear else 'NO_MATCH_IN_SCOPE',
                scope='AUSTIN_PUBLIC_SB_ALL_PUBLISHED_DATES_HOUSE_OR_PARENT',jurisdictionComplete=False,
                sameApplication=matches,uncertain=unclear,otherUnits=others,exclude=False,supplierSelection='UNKNOWN')


def projection(lead, rows, observed_at):
    item=assess(lead,rows)
    previous=lead['sign_check_status']
    require(not lead['sign_checked_at'] or _instant(lead['sign_checked_at']) < _instant(observed_at),
            'OLDER_SIGN_CAPTURE')
    require(not (previous=='MATCH_FOUND' and item['status']!='MATCH_FOUND')
            and not (previous=='AMBIGUOUS' and item['status']=='NO_MATCH_IN_SCOPE'),
            'SIGN_HISTORY_NEEDS_REVIEW')
    return {**item, 'sb_rows':sum(len(item[k]) for k in ('sameApplication','uncertain','otherUnits')),
            'rule':RULE,'checkedAt':observed_at,'sourceDelay':'UNKNOWN','includesPending':True,
            'historicalConstructionCheck':'NOT_RUN_THIS_OBSERVATION'}


def scope(data):
    require(data['projectRef']==PROJECT_REF and 0<len(data['leads'])<=25
            and all(l['region_key']=='US:TX:CITY:AUSTIN' and l['region_id']==87 for l in data['leads']), 'SIGN_REGION')
    latest=max(s['source_version'] for s in data['versions'])
    current=[s for s in data['versions'] if s['source_version']==latest]
    require(len(current)==1,'SIGN_CATALOG')
    s=current[0]
    require(s['source_key']==KEY and s['source_kind']=='SIGN_APPLICATION' and s['api_endpoint']==ENDPOINT
            and s['source_url']==POLICY and s['sample_readable'] is True and s['status'] in ('VERIFIED','ACTIVE')
            and s['permission_status']=='PUBLIC_READ' and s['permission_url']==POLICY and s.get('rule')==RULE
            and s.get('sign_fields')==','.join(SIGN_FIELDS)
            and [87,'SIGN_EXCLUSION'] in s['routes'], 'SIGN_PERMISSION_OR_ROUTE')
    return s


def fetch(data,directory):
    s=scope(data)
    url=sign_url(data['leads'])
    t=PublicReadTransport(directory,request_limit=2)
    t.prepare(ENDPOINT)
    response=t.read(url)
    t.capture({**response,'url':url,'kind':'SIGN_SCOPE','sourceId':s['id'],
               'sourceVersion':s['source_version'],'permissionUrl':POLICY})
    require(response['status']==200 and len(response['body'])<=8000000,'SIGN_RESPONSE')
    _instant(response['observedAt'])
    rows=_json(response['body'])
    validate(data['leads'],rows)
    result=[assess(l,rows) for l in data['leads']]
    with os.fdopen(os.open(directory/'result.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:
        f.write(_json_bytes(result))
    return dict(requests=t.requests,records=len(rows),leads=len(result),linked=sum(i['status']=='MATCH_FOUND' for i in result),
                ambiguous=sum(i['status']=='AMBIGUOUS' for i in result),writesToDatabase=0)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',type=Path,required=True)
    parser.add_argument('--snapshot-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    try:
        raw=args.snapshot.read_bytes()
        require(_hash(raw)==args.snapshot_hash,'SIGN_SNAPSHOT_HASH')
        print(fetch(_json(raw)['rows'][0]['result'],args.output))
    except (ValueError,KeyError,OSError,IndexError,TypeError) as e:
        raise SystemExit(str(e) if re.fullmatch('PERMIT_COHORT_[A-Z_]+',str(e)) else type(e).__name__) from None
