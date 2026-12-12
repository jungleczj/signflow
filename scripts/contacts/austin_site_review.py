"""Corroborate a PR site with the official street reference, never infer tenants.

Only the base address and point are matched. Building and unit values are
verbatim PR tokens, not verified independently by the address locator.
"""
import argparse
import math
import re
from urllib.parse import urlencode
from pathlib import Path

from discovery_archive_packet import _hash, _json, _instant
from review_permit_cohort import TX, parse_original, require, checks_for, resolve
from run_discovery import PublicReadTransport

KEY = 'TX-AUSTIN-ADDRESS-LOCATOR'
ENDPOINT = 'https://maps.austintexas.gov/arcgis/rest/services/Shared/Locators/MapServer/0/query'
# Review heuristic, not a cadastral boundary. Both the literal and point must agree.
MAX_METERS = 60
STREET = re.compile(r'([0-9]{1,7}(?: [A-Z0-9]+)+ (?:ST|BLVD|LN|DR|RD|WAY|AVE|CIR|PKWY|TRL|CT|CV))'
                    r'(?: BLDG ([A-Z0-9-]{1,12}))?(?: UNIT ([A-Z0-9-]{1,12}))?')


PARCEL_KEY = 'TX-AUSTIN-ISSUED-CONSTRUCTION'
PARCEL_ENDPOINT = 'https://data.austintexas.gov/resource/3syk-w9eu.json'
PARCEL_PERMISSION = 'https://data.austintexas.gov/d/3syk-w9eu'
PARCEL_FIELDS = 'tcad_id,original_address1,original_city,original_state,latitude,longitude'
PARCEL_RULE = 'austin-pr-parcel-site-v1'


def parcel_source(registry, region_id):
    versions = [s for s in registry['sources'] if s['key'] == PARCEL_KEY]
    require(versions, 'NO_PARCEL_SOURCE')
    latest = max(v['version'] for v in versions)
    current = [s for s in versions if s['version'] == latest]
    require(len(current) == 1, 'AMBIGUOUS_PARCEL')
    source = current[0]
    require(source['endpoint'] == PARCEL_ENDPOINT and source['kind'] == 'ISSUED_PERMIT'
            and source['permission'] == 'PUBLIC_READ' and source['permissionUrl'] == PARCEL_PERMISSION
            and source['status'] in ('VERIFIED','ACTIVE') and source['configuration'].get('siteRule') == PARCEL_RULE
            and any(r['regionId'] == region_id and r['sourceId'] == source['id'] and r['purpose'] == 'IDENTITY'
                    for r in registry['routes']), 'PARCEL_ROUTE')
    return source


def parcel_url(rows):
    require(1 <= len(rows) <= 50 and all(isinstance(r.get('appraisal_id'), str)
            and re.fullmatch('[0-9]{10}', r['appraisal_id']) for r in rows), 'INVALID_PARCEL')
    ids = sorted(set(r['appraisal_id'] for r in rows))
    where = 'tcad_id in (' + ','.join("'" + x + "'" for x in ids) + ')'
    return PARCEL_ENDPOINT + '?' + urlencode({'$select':PARCEL_FIELDS+',count(*) as records',
                                               '$where':where, '$group':PARCEL_FIELDS, '$limit':1000})


def match_parcel(row, groups):
    """Corroborate only the location. Never infer a tenant, contact or event from a previous permit."""
    if not isinstance(groups, list) or not 0 < len(groups) < 1000:
        return None
    parts = street_parts(row.get('project_name'))
    xy = row.get('location')
    if (not parts or not isinstance(row.get('appraisal_id'), str) or not re.fullmatch('[0-9]{10}', row['appraisal_id'])
            or not isinstance(xy, dict) or xy.get('type') != 'Point' or not isinstance(xy.get('coordinates'), list)
            or len(xy['coordinates']) != 2 or not all(type(n) in (int,float) for n in xy['coordinates'])):
        return None
    x,y = xy['coordinates']
    if not (-99 < x < -97 and 29 < y < 31):
        return None
    found, distances = [], []
    for i, group in enumerate(groups):
        if not isinstance(group, dict):
            return None
        if (group.get('tcad_id') != row['appraisal_id'] or group.get('original_city') != 'AUSTIN'
                or group.get('original_state') != 'TX' or group.get('original_address1') != row['project_name']):
            continue
        if not re.fullmatch('[1-9][0-9]{0,8}', str(group.get('records'))):
            return None
        found.append(f'$[{i}]')
        coords = group.get('longitude'),group.get('latitude')
        if coords == (None,None):
            continue
        if not all(isinstance(v,str) and re.fullmatch('-?[0-9]{1,3}(?:[.][0-9]+)?',v) for v in coords):
            return None
        a,b = map(float,coords)
        distance = math.hypot(math.radians(y-b), math.radians(x-a)*math.cos(math.radians((y+b)/2))) * 6371000
        if distance > MAX_METERS:
            return None
        distances.append(distance)
    if not found:
        return None
    return dict(siteRule=PARCEL_RULE,address=row['project_name'],building=parts[1],unit=parts[2],
                city='Austin',stateCode='TX',longitude=x,latitude=y,parcelSelectors=found,
                coordinateCheck='WITHIN_60M' if distances else 'REFERENCE_MISSING',
                siteStatus='EXACT_PARCEL_AND_COMPLETE_ADDRESS')


def read_parcels(registry, region_id, rows, directory):
    source = parcel_source(registry, region_id)
    url = parcel_url(rows)
    t = PublicReadTransport(directory,request_limit=2)
    t.prepare(source['endpoint'])
    response = t.read(url)
    t.capture({**response,'url':url,'kind':'SITE_ONLY','sourceId':source['id'],'sourceVersion':source['version'],
               'permissionUrl':source['permissionUrl']})
    require(response['status'] == 200 and len(response['body']) <= 8_000_000, 'PARCEL_RESPONSE')
    groups = _json(response['body'])
    ids = {r['appraisal_id'] for r in rows}
    require(isinstance(groups,list) and len(groups)<1000 and all(isinstance(g,dict) and g.get('tcad_id') in ids
            and set(g) <= set(PARCEL_FIELDS.split(','))|{'records'} for g in groups), 'PARCEL_SCOPE')
    return sum(match_parcel(r,groups) is not None for r in rows)


def street_parts(value):
    match = STREET.fullmatch(value) if isinstance(value, str) else None
    return match.groups() if match else None


def locator_url(rows):
    streets = sorted({p[0] for r in rows if (p := street_parts(r.get('project_name')))})
    require(0 < len(streets) <= 50, 'NO_STREET_SCOPE')
    where = 'FULL_STREET_NAME IN (' + ','.join("'" + v + "'" for v in streets) + ')'
    return ENDPOINT + '?' + urlencode(dict(f='json', where=where, outFields='PLACE_ID,FULL_STREET_NAME,CITY,STATE',
                                           returnGeometry='true', outSR=4326, resultRecordCount=200))


def match_site(row, data):
    parts = street_parts(row.get('project_name'))
    point = row.get('location') or {}
    if (not parts or not isinstance(point, dict) or point.get('type') != 'Point'
            or not isinstance(data, dict) or data.get('exceededTransferLimit') or 'error' in data
            or not isinstance(data.get('spatialReference'), dict) or data['spatialReference'].get('wkid') != 4326
            or not isinstance(data.get('features'), list) or len(data['features']) >= 200):
        return None
    if not all(isinstance(f, dict) and isinstance(f.get('attributes'), dict) for f in data['features']):
        return None
    street, building, unit = parts
    ids = [(i, f) for i, f in enumerate(data['features'])
           if f['attributes'].get('FULL_STREET_NAME') == street]
    if len(ids) != 1:
        return None
    i, feature = ids[0]
    attr = feature['attributes']
    geom = feature.get('geometry') or {}
    if not isinstance(geom,dict) or attr.get('CITY') != 'AUSTIN' or attr.get('STATE') != 'TX' or type(attr.get('PLACE_ID')) is not int:
        return None
    xy = point.get('coordinates')
    if not isinstance(xy, list) or len(xy) != 2:
        return None
    x, y = xy
    u, v = geom.get('x'), geom.get('y')
    if not all(type(n) in (int, float) and math.isfinite(n) for n in (x, y, u, v)):
        return None
    if not (-99 < x < -97 and -99 < u < -97 and 29 < y < 31 and 29 < v < 31):
        return None
    distance = math.hypot(math.radians(y-v), math.radians(x-u)*math.cos(math.radians((y+v)/2))) * 6371000
    if distance > MAX_METERS:
        return None
    return dict(address=street + (' BLDG ' + building if building else ''), unit=unit, building=building,
                latitude=y, longitude=x, placeId=attr['PLACE_ID'], locatorSelector=f'$.features[{i}]',
                distanceMeters=round(distance, 1), unitSource='PR_ONLY' if unit else None,
                siteStatus='EXACT_BASE_STREET_AND_NEARBY_POINT')


def locator_source(registry, region_id):
    versions = [s for s in registry['sources'] if s['key'] == KEY]
    require(versions, 'LOCATOR_SCOPE')
    s, = [v for v in versions if v['version'] == max(x['version'] for x in versions)]
    require(s['kind'] == 'IDENTITY' and s['status'] in ('VERIFIED','ACTIVE')
            and s['permission'] == 'PUBLIC_READ' and s['endpoint'] == ENDPOINT
            and s['permissionUrl'] == ENDPOINT[:-6] and any(r['sourceId'] == s['id']
                and r['regionId'] == region_id and r['purpose'] == 'IDENTITY' for r in registry['routes']), 'LOCATOR_SCOPE')
    return s


def original_rows(registry, region_id, directory, expected_hash, *, legacy=False):
    source = resolve(registry, region_id, TX)
    meta = _json((directory/'manifest.json').read_bytes())
    robots, rec = meta
    require(robots['kind']=='ROBOTS' and robots['status'] in (200,404)
            and rec['kind']=='ORIGINAL_FIELDS' and rec['status']==200 and rec['sourceId']==source['id']
            and rec['sourceVersion']==source['version'] and rec['permissionUrl']==source['permissionUrl']
            and rec['rawHash']==expected_hash and re.fullmatch('sha256:[a-f0-9]{64}', expected_hash), 'ORIGINAL_METADATA')
    raw = (directory/(expected_hash[7:]+'.response')).read_bytes()
    require(_hash(raw)==rec['rawHash'], 'ORIGINAL_HASH')
    _instant(rec['observedAt'])
    rows = _json(raw)
    require(isinstance(rows,list) and len(rows) <= 50, 'ORIGINAL_ROWS')
    for row in rows:
        parse_original(row,rows,legacy=legacy)
    _, _, select, where = checks_for(TX,rows,legacy=legacy)[0]
    expected_url = source['endpoint'] + '?' + urlencode({'$select':select,'$where':where,'$limit':len(rows)+1})
    require(rec['url']==expected_url, 'ORIGINAL_URL')
    return rows


def read_locator(registry, region_id, rows, directory):
    source = locator_source(registry, region_id)
    url = locator_url(rows)
    transport = PublicReadTransport(directory, request_limit=2)
    transport.prepare(source['endpoint'])
    response = transport.read(url)
    transport.capture({**response, 'kind':'STREET_REFERENCE','url':url,'sourceId':source['id'],
                       'sourceVersion':source['version'],'permissionUrl':source['permissionUrl']})
    require(response['status']==200 and len(response['body']) <= 8_000_000, 'LOCATOR_RESPONSE')
    data = _json(response['body'])
    require(isinstance(data,dict) and 'error' not in data and not data.get('exceededTransferLimit')
            and isinstance(data.get('features'),list) and len(data['features'])<200, 'LOCATOR_INCOMPLETE')
    return sum(match_site(r,data) is not None for r in rows)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode',choices=('parcel','legacy-locator'),default='parcel')
    parser.add_argument('--registry',type=Path,required=True)
    parser.add_argument('--originals',type=Path,required=True)
    parser.add_argument('--original-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    reg=_json(args.registry.read_bytes())['rows'][0]['registry']
    region,=[r for r in reg['regions'] if r['key']=='US:TX:CITY:AUSTIN']
    rows=original_rows(reg,region['id'],args.originals,args.original_hash,legacy=args.mode=='legacy-locator')
    matched=(read_parcels if args.mode=='parcel' else read_locator)(reg,region['id'],rows,args.output)
    print(dict(reviewed=len(rows),matchedSites=matched,cloudWrites=0))
