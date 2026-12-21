"""Audit the city-published SHAPE PHX application layer and its recent type coverage."""
import argparse
from datetime import date, datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode, urlsplit
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _hash, _instant, _private_file
from run_discovery import PublicReadTransport, ScanError

SERVICE = 'https://mapportal.phoenix.gov/pds/rest/services/ShapePHX/ShapePHX_Application_Points/MapServer'
LAYER = SERVICE + '/0'
AGENT = 'SignFlow-public-source-review'
GROUPS = ('APPLICATION_TYPE', 'SUBTYPE')
FIELDS = ('OBJECTID', 'NAME', 'ADDRESS', 'STATUS', 'ID', 'CREATED_DATE', *GROUPS)


def check(value, reason):
    if not value:
        raise ScanError('PHOENIX_SHAPE_' + reason)


def scope(through):
    since = through - timedelta(days=30)
    where = f"CREATED_DATE >= TIMESTAMP '{since} 00:00:00' AND CREATED_DATE < TIMESTAMP '{through} 00:00:00'"
    stats = json.dumps([dict(statisticType='count', onStatisticField='OBJECTID', outStatisticFieldName='records'),
                        dict(statisticType='max', onStatisticField='CREATED_DATE', outStatisticFieldName='last_created')])
    aggregate = LAYER + '/query?' + urlencode(dict(f='json', where=where, outStatistics=stats,
        groupByFieldsForStatistics=','.join(GROUPS), returnGeometry='false'))
    return [('SERVICE', SERVICE+'?f=json'), ('LAYER', LAYER+'?f=json'), ('TYPES', aggregate)]


def review(read, through):
    service, layer, aggregate = (read(kind,url) for kind,url in scope(through))
    check(service.get('mapName') == 'Production Publish'
          and 'weekly' in service.get('serviceDescription','').lower()
          and service.get('serviceItemId') == '464a32ed43b8437a83ff344d41f6fc79', 'SERVICE')
    fields = {f['name']: f for f in layer.get('fields',[])}
    check(layer.get('name') == 'ShapePHX Application Points' and layer.get('supportsStatistics') is True
          and set(FIELDS) <= fields.keys() and fields['CREATED_DATE']['type'] == 'esriFieldTypeDate', 'LAYER')
    check(not aggregate.get('exceededTransferLimit') and isinstance(aggregate.get('features'),list)
          and len(aggregate['features']) < 2000, 'GROUP_LIMIT')
    groups = set()
    rows = []
    for feature in aggregate['features']:
        raw = feature['attributes']
        values = {k.upper(): v for k,v in raw.items()}
        check(len(raw) == len(values) and set(values) == {*GROUPS,'RECORDS','LAST_CREATED'}, 'GROUP_KEYS')
        type_labels = [values[k] for k in GROUPS]
        check(all(v is None or isinstance(v,str) and len(v)<=100 and not re.search(r'[\x00-\x1f\x7f]',v)
                  for v in type_labels), 'GROUP_TYPE')
        group = tuple(type_labels)
        check(group not in groups, 'GROUP_DUPLICATE')
        groups.add(group)
        check(type(values['RECORDS']) is int and values['RECORDS'] > 0
              and type(values['LAST_CREATED']) is int, 'GROUP_DATE_OR_COUNT')
        rows.append((type_labels, values['RECORDS'], _instant(
            datetime.fromtimestamp(values['LAST_CREATED']/1000,timezone.utc).isoformat())))
    def matching_count(pattern):
        return sum(count for labels,count,_ in rows if any(re.search(pattern,label or '') for label in labels))
    latest = max((stamp for _,_,stamp in rows),default=None)
    return dict(applicationSummaryRows=sum(count for _,count,_ in rows), groupCount=len(groups),
        subtypePopulatedGroups=sum(labels[1] is not None for labels,_,_ in rows),
        explicitTenantImprovement=matching_count(r'(?i)\btenant improvement\b'),
        explicitCommercialBuilding=matching_count(r'(?i)\bcommercial (?:building|construction|remodel|alteration|permit)\b'),
        signType=matching_count(r'(?i)\bsign(?:age|s)?\b'),
        planningType=matching_count(r'(?i)\b(?:rezon\w*|zon\w*|plan\w*|hearing|variance|use permit|interpretation|pre.?app\w*)\b'),
        latestCreatedUtc=latest.isoformat() if latest else None,
        dateField='CREATED_DATE', submissionDateConfirmed=False,
        sourceHasAttachments=layer.get('hasAttachments'), contactsStatus='NOT_RUN',
        attachmentStatus='NOT_RUN', cloudWrites=0)


def replay(path, pin, through):
    raw = _private_file(path,'manifest.json').read_bytes()
    check(_hash(raw) == pin, 'MANIFEST_HASH')
    items = json.loads(raw)
    check(len(items) == 4, 'MANIFEST_SCOPE')
    robot = items[0]
    origin = urlsplit(SERVICE)
    check(robot['kind']=='ROBOTS' and robot['url']==f'{origin.scheme}://{origin.netloc}/robots.txt'
          and robot['status'] in (200,404), 'ROBOTS')
    policy = RobotFileParser()
    policy.parse(read_body(path,robot).decode().splitlines() if robot['status']==200 else [])
    delay = policy.crawl_delay(AGENT) or 0
    check(not policy.request_rate(AGENT), 'ROBOTS_RATE')
    captured = iter(zip(items,items[1:]))
    def read(kind,url):
        previous,item = next(captured)
        check(item['kind']==kind and item['url']==url and item['status']==200 and policy.can_fetch(AGENT,url)
              and (_instant(item['observedAt'])-_instant(previous['observedAt'])).total_seconds()>=delay, 'CAPTURE_SCOPE')
        return json.loads(read_body(path,item))
    return review(read,through)


def read_body(path,item):
    check(re.fullmatch(r'[a-f0-9]{64}[.]response',item['rawFile']), 'FILE_NAME')
    raw = _private_file(path,item['rawFile']).read_bytes()
    check(len(raw)==item['bytes'] and _hash(raw)==item['rawHash'], 'RESPONSE_HASH')
    return raw


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--through',type=date.fromisoformat,required=True)
    parser.add_argument('--manifest-hash')
    args = parser.parse_args()
    os.umask(0o077)
    if args.manifest_hash:
        summary = replay(args.output,args.manifest_hash,args.through)
        print(json.dumps(dict(summary,replayRequests=0,manifestHash=args.manifest_hash),sort_keys=True))
        return 0
    transport = PublicReadTransport(args.output,request_limit=4)
    try:
        transport.prepare(LAYER)
        robot = transport.manifest[0]
        policy = transport.robots
        check(robot['status']==404 or re.search(rb'(?im)^\s*user-agent\s*:',read_body(args.output,robot)), 'ROBOTS_BODY')
        check(not policy.request_rate(AGENT) and (policy.crawl_delay(AGENT) or 0)<=1, 'ROBOTS_RATE')
        def read(kind,url):
            response = transport.read(url)
            transport.capture(dict(response,kind=kind,url=url))
            check(response['status']==200, f'HTTP_{response["status"]}')
            data = json.loads(response['body'])
            check(isinstance(data,dict) and 'error' not in data, 'RESPONSE')
            return data
        summary = review(read,args.through)
        reason = None
    except (ScanError, OSError, ValueError, KeyError, TypeError) as error:
        reason = str(error) if isinstance(error,ScanError) else type(error).__name__
        summary = {}
    manifest = args.output/'manifest.json'
    print(json.dumps(dict(summary,reason=reason,requests=transport.requests,
        statuses=[i['status'] for i in transport.manifest],
        manifestHash=_hash(manifest.read_bytes()) if manifest.exists() else None),sort_keys=True))
    return 0 if reason is None else 2


if __name__ == '__main__':
    raise SystemExit(main())
