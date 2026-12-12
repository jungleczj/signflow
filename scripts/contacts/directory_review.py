"""Regional, read-only directory research. Never certifies a contact or writes DB.

Input sites must come from the private discovery archive export. A directory
match is a hypothesis: corroboration, permission/suppression, buyer authority
and the unique highest-confidence gate remain separate archive operations.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import argparse
import json
import math
import os
import re

from directory_worker import SourceBackend, SourceError, address_parts, address_key, candidates, norm, source_bounds

SOURCE_KEY='contact:overture-places'


def geographic_bounds(site):
    """Stable small tiles, with a boundary margin; no city-default substitution."""
    lon,lat=site.get('longitude'),site.get('latitude')
    if any(type(value) not in (int,float) or not math.isfinite(value) for value in (lon,lat)) or not -180<=lon<=180 or not -90<=lat<=90:
        return None
    x=math.floor(lon*10)/10;y=math.floor(lat*10)/10
    bounds=[max(-180,round(x-.002,6)),max(-90,round(y-.002,6)),min(180,round(x+.102,6)),min(90,round(y+.102,6))]
    return source_bounds({'bounds':bounds})


def _source(registry,region,mode):
    if mode not in ('ACTIVE','REVIEW'):raise ValueError('CONTACT_MODE_INVALID')
    versions=[s for s in registry['sources'] if s['key']==SOURCE_KEY]
    if not versions:raise ValueError('CONTACT_SOURCE_NOT_REGISTERED')
    version=max(s['version'] for s in versions);latest=[s for s in versions if s['version']==version]
    if len(latest)!=1:raise ValueError('CONTACT_SOURCE_VERSION_AMBIGUOUS')
    source=latest[0]
    if source.get('kind')!='CONTACT' or source.get('permission') not in ('PUBLIC_READ','APPROVED') or source.get('status') in ('PAUSED','REJECTED'):
        raise ValueError('CONTACT_SOURCE_NOT_PERMITTED')
    if source.get('status') not in (('ACTIVE',) if mode=='ACTIVE' else ('DISCOVERED','VERIFIED','ACTIVE')):
        raise ValueError('CONTACT_SOURCE_NOT_ACTIVE')
    by_key={r['key']:r for r in registry['regions']};by_id={r['id']:r for r in registry['regions']}
    current=by_key.get(region);ancestors=set()
    if not current or current.get('type') not in ('CITY','COUNTY'):raise ValueError('CONTACT_REGION_NOT_REGISTERED')
    while current:
        if current['id'] in ancestors:raise ValueError('CONTACT_REGION_PARENT_CYCLE')
        ancestors.add(current['id']);current=by_id.get(current.get('parentId'))
    if not any(r.get('sourceId')==source['id'] and r.get('regionId') in ancestors and r.get('purpose')=='CONTACT' for r in registry['routes']):
        raise ValueError('CONTACT_REGION_ROUTE_REQUIRED')
    return source


def _name(value):
    return re.sub(r'(?:\s+(?:llc|inc|ltd|corp))+$','',norm(value))


def _matches(site,place,*,identity=False):
    tags=place['tags'];address=address_parts(site['streetAddress'])
    if not address or address_key(site['streetAddress'])!=address_key(tags.get('addr:housenumber','')+' '+tags.get('addr:street','')):
        return False
    if norm(site['city'])!=norm(tags.get('addr:city','')):return False
    if tags.get('addr:state') and norm(site['state'])!=norm(tags['addr:state']):return False
    if site.get('postalCode') and tags.get('addr:postcode') and site['postalCode'][:5]!=tags['addr:postcode'][:5]:return False
    if not identity:return True
    # Missing/conflicting suite information cannot select a tenant in a center.
    if norm(address[2])!=norm(tags.get('addr:unit','')):return False
    if tags.get('name') and any(_name(tags['name'])==_name(hint) for hint in site['hints']):return True
    return False


def review_sites(registry,sites,*,backend_factory=SourceBackend,capture,mode='ACTIVE'):
    if not isinstance(sites,list) or not 1<=len(sites)<=40 or len({s.get('opportunityId') for s in sites if isinstance(s,dict)})!=len(sites):raise ValueError('CONTACT_SITE_BATCH_INVALID')
    groups={};results={};source=None
    for site in sites:
        if not isinstance(site,dict) or any(not isinstance(site.get(k),str) or not site[k] or len(site[k])>1000 for k in ('opportunityId','regionKey','streetAddress','city','state')) or not isinstance(site.get('hints'),list) or len(site['hints'])>20 or any(not isinstance(h,str) or len(h)>300 for h in site['hints']):raise ValueError('CONTACT_SITE_INVALID')
        source=_source(registry,site['regionKey'],mode)
        bounds=geographic_bounds(site)
        if bounds is None:results[site['opportunityId']]={'opportunityId':site['opportunityId'],'outcome':'SOURCE_REGION_REQUIRED'}
        else:groups.setdefault(bounds,[]).append(site)
    if len(groups)>8:raise ValueError('CONTACT_GEOGRAPHIC_BATCH_LIMIT')
    def run_group(job):
        bounds,local_sites=job;rows={};key=sha256(json.dumps(bounds).encode()).hexdigest()[:20]
        try:
            backend=backend_factory(bounds)
            features,meta=backend.load_identities()
            capture(key+':identities',{'format':'PROJECTED_PARQUET_ROWS_JSON_V1','sourceKey':SOURCE_KEY,'sourceVersion':source['version'],'bounds':bounds,'features':features,'metadata':meta})
            values=[row for feature in features for row in candidates(feature,meta) if row['operatingStatus']!='PERMANENTLY_CLOSED']
            selected={}
            for site in local_sites:
                possible=[row for row in values if _matches(site,row['place'])]
                exact={row['recordId'] for row in possible if _matches(site,row['place'],identity=True)}
                outcome='IDENTITY_UNKNOWN' if not site['hints'] else 'NO_IDENTITY_MATCH_IN_SCOPE' if not exact else 'AMBIGUOUS_IDENTITY' if len(exact)>1 else 'CANDIDATE_REQUIRES_CORROBORATION'
                operating_status=next((row['operatingStatus'] for row in possible if row['recordId'] in exact),'UNKNOWN') if len(exact)==1 else 'UNKNOWN'
                rows[site['opportunityId']]={'opportunityId':site['opportunityId'],'outcome':outcome,'addressCandidates':len({row['recordId'] for row in possible}),'operatingStatus':operating_status}
                if len(exact)==1:selected[site['opportunityId']]=next(iter(exact))
            if selected:
                ids=sorted(set(selected.values()));contacts,contact_meta=backend.load_contacts(ids)
                capture(key+':contacts',{'format':'PROJECTED_PARQUET_ROWS_JSON_V1','sourceKey':SOURCE_KEY,'sourceVersion':source['version'],'bounds':bounds,'features':contacts,'metadata':contact_meta,'selectedIds':ids})
                if contact_meta.get('version')!=meta.get('version'):raise SourceError('CONTACT_RELEASE_MISMATCH')
                returned={row['id']:row for row in contacts}
                if not set(returned)<=set(ids):raise SourceError('CONTACT_UNREQUESTED_RECORD_RETURNED')
                for opportunity,record_id in selected.items():
                    if record_id not in returned:rows[opportunity]['outcome']='CONTACT_RECORD_NOT_RETURNED'
                    else:
                        props=returned[record_id].get('properties',{})
                        rows[opportunity]['publicChannelCandidate']=any(props.get(k) for k in ('phones','emails','websites','socials'))
        except Exception as error:
            reason=error.code if isinstance(error,SourceError) else 'CONTACT_SOURCE_FAILED'
            rows={s['opportunityId']:{'opportunityId':s['opportunityId'],'outcome':'SOURCE_UNAVAILABLE','reason':reason} for s in local_sites}
        return rows
    with ThreadPoolExecutor(max_workers=2) as pool:
        for rows in pool.map(run_group,groups.items()):results.update(rows)
    return {'sourceKey':SOURCE_KEY,'sourceVersion':source['version'],'mode':mode,'results':[results[s['opportunityId']] for s in sites],
            'qualifiedContacts':0,'cloudWrites':0,'sourceActivations':0,'buyerAuthority':'UNASSESSED'}


class PrivateCapture:
    def __init__(self,directory):
        self.directory=directory;directory.mkdir(parents=True,mode=0o700,exist_ok=False)
    def __call__(self,key,value):
        raw=json.dumps(value,ensure_ascii=False,separators=(',',':')).encode()
        if len(raw)>20_000_000:raise SourceError('CONTACT_SNAPSHOT_SIZE_LIMIT')
        digest=sha256(raw).hexdigest();path=self.directory/(sha256(key.encode()).hexdigest()[:20]+'-'+digest+'.json')
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(raw)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',type=Path,required=True);parser.add_argument('--sites',type=Path,required=True)
    parser.add_argument('--raw-directory',type=Path,required=True);parser.add_argument('--report',type=Path,required=True);parser.add_argument('--review',action='store_true')
    args=parser.parse_args()
    private=Path(__file__).resolve().parents[2]/'private'
    if not all(p.resolve().is_relative_to(private.resolve()) for p in (args.registry,args.sites,args.raw_directory)):raise SystemExit('PRIVATE_RESEARCH_PATH_REQUIRED')
    registry=json.loads(args.registry.read_text())['rows'][0]['registry'];payload=json.loads(args.sites.read_text())
    report=review_sites(registry,payload['sites'],capture=PrivateCapture(args.raw_directory),mode='REVIEW' if args.review else 'ACTIVE')
    args.report.write_text(json.dumps(report,indent=2));print(json.dumps(report))
