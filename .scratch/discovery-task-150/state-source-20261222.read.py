"""Recheck registered state-level source boundaries with metadata and aggregates only.

No permit records, contacts, database writes, source activation or outreach.
"""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode, urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from accela_public_search import _redact
from discovery_archive_packet import _hash, _json, _private_file
from primary_application_fields import Document
from run_discovery import PublicReadTransport, ScanError

RULE = 'state-source-boundary-review-v1'
REF = 'cqgahycxekkmjgowwldo'
DE = 'https://enterprise.firstmap.delaware.gov/arcgis/rest/services/PlanningCadastre/DE_Planning_Development/FeatureServer/2'
OR = 'https://buildingpermits.oregon.gov/'
MD = 'https://planning.maryland.gov/Pages/OurWork/Building-Permit-Reporting-Dashboard-Data-Documentation-Methodology.aspx'


class RecordedTransport:
    """Replay only exact saved response bytes, URLs, and terminal outcomes."""
    def __init__(self, directory, manifest_hash):
        self.directory = directory
        raw = _private_file(directory, 'manifest.json').read_bytes()
        require(_hash(raw) == manifest_hash, 'REPLAY_MANIFEST')
        self.rows = iter(_json(raw))
        self.manifest = []
        self.requests = 0
        self.robots = None

    def _read(self, url, accept=None):
        item = next(self.rows)
        require(item['url'] == url and item['exactOriginalBytes'], 'REPLAY_REQUEST')
        body = _private_file(self.directory, item['rawFile']).read_bytes()
        require(_hash(body) == item['rawHash'] == item['originalHash'] and len(body) == item['bytes'], 'REPLAY_BODY')
        self.requests += 1
        return dict(status=item['status'], body=body, observedAt=item['observedAt'])

    def read(self, url):
        require(self.robots and self.robots.can_fetch('SignFlow-public-source-review', url), 'REPLAY_POLICY')
        return self._read(url)

    def read_html(self, url):
        return self.read(url)

    def capture(self, response):
        body = response.pop('body')
        self.manifest.append(dict(response,rawHash=_hash(body),bytes=len(body)))


def require(ok, code):
    if not ok:
        raise ScanError('STATE_SOURCE_' + code)


def capture(transport, response, url, kind):
    body = response['body']
    html = bool(re.search(rb'(?i)<(?:!doctype|html|form)\b', body[:2000]))
    safe = _redact(body) if html else body
    transport.capture(dict(response, body=safe, url=url, kind=kind,
        originalHash=_hash(body), exactOriginalBytes=safe == body))
    require(response['status'] == 200, 'HTTP_' + str(response['status']))
    return body


def prepare(transport, target):
    # Preserve robots-first behavior while refusing HTML presented as policy.
    transport.origin = urlsplit(target)
    robots_url = transport.origin.scheme + '://' + transport.origin.netloc + '/robots.txt'
    response = transport._read(robots_url, accept='text/html')
    body = response['body']
    safe = _redact(body)
    transport.capture(dict(response, body=safe, url=robots_url, kind='ROBOTS',
        originalHash=_hash(body), exactOriginalBytes=safe == body))
    require(response['status'] in (200, 404), 'ROBOTS_UNAVAILABLE')
    require(response['status'] == 404 or not re.search(rb'(?i)<(?:!doctype|html|form)\b', body[:2000])
        and re.search(rb'(?im)^\s*User-agent\s*:', body), 'ROBOTS_NOT_POLICY')
    from urllib.robotparser import RobotFileParser
    transport.robots = RobotFileParser()
    transport.robots.parse(body.decode().splitlines() if response['status'] == 200 else [])
    require(transport.robots.can_fetch('SignFlow-public-source-review', target), 'ROBOTS_DISALLOWED')
    require(not transport.robots.request_rate('SignFlow-public-source-review')
        and (transport.robots.crawl_delay('SignFlow-public-source-review') or 0) <= 1,
        'ROBOTS_RATE_REVIEW')


def registered(registry, source_id, key):
    row, = [s for s in registry['sources'] if s['id'] == source_id and s['key'] == key]
    require(row['version'] == max(s['version'] for s in registry['sources'] if s['key'] == key), 'SOURCE_VERSION')
    require(row['status'] in ('DISCOVERED', 'VERIFIED') and row['permission'] in ('REVIEW_REQUIRED','PUBLIC_READ'), 'SOURCE_BOUNDARY')
    return row


def inspect_de(transport, source):
    require(source['endpoint'] == DE + '/query' and source['configuration']['publication_stage'] == 'APPROVED_DEVELOPMENT_APPLICATION_ONLY', 'DE_SCOPE')
    prepare(transport, DE)
    url = DE + '?f=json'
    metadata = _json(capture(transport, transport.read(url), url, 'METADATA'))
    fields = metadata['fields']
    require(metadata['name'] == 'Development Applications' and isinstance(fields, list), 'DE_METADATA')
    require(any(field['name'] == 'P_YEAR' and field['type'] == 'esriFieldTypeString' for field in fields), 'DE_YEAR_FIELD')
    stats = [{'statisticType':'count','onStatisticField':'OBJECTID','outStatisticFieldName':'records'},
        {'statisticType':'min','onStatisticField':'P_YEAR','outStatisticFieldName':'first_year'},
        {'statisticType':'max','onStatisticField':'P_YEAR','outStatisticFieldName':'last_year'}]
    url = DE + '/query?' + urlencode(dict(f='json',where='1=1',returnGeometry='false',outStatistics=json.dumps(stats,separators=(',',':'))))
    data = _json(capture(transport, transport.read(url), url, 'YEAR_AGGREGATE'))
    require(data.get('exceededTransferLimit') is not True and len(data['features']) == 1, 'DE_AGGREGATE')
    attributes = data['features'][0]['attributes']
    require(all(isinstance(key,str) for key in attributes) and
        len({key.casefold() for key in attributes})==len(attributes), 'DE_STATS_ALIAS_COLLISION')
    values = {key.casefold():value for key,value in attributes.items()}
    require(set(values) == {'records','first_year','last_year'} and type(values['records']) is int, 'DE_STATS')
    return dict(sourceId=18,sourceVersion=source['version'],outcome='METADATA_AND_ANNUAL_COVERAGE_READ',
        **values, fields=[dict(name=f['name'],type=f['type']) for f in fields],
        applicationDayPresent=any(f['type']=='esriFieldTypeDate' for f in fields),
        contactFieldsPresent=any(re.search(r'applicant|contact|phone|email|owner|tenant|contractor',f['name'],re.I) for f in fields),
        recentApplicationCount=None,storefrontCandidates=None,earlyLeadReady=False)


def inspect_or(transport, source):
    require(source['url'] == OR and source.get('endpoint') is None, 'OR_SCOPE')
    prepare(transport, OR)
    body = capture(transport, transport.read_html(OR), OR, 'ENTRY_REDACTED')
    root = Document(body).root
    text = root.text()
    hrefs = sorted({n.attrs['href'] for n in root.walk() if n.tag=='a' and n.attrs.get('href')})
    # Only public navigation. No login, search POST, records or script endpoints.
    links = [h for h in hrefs if re.search(r'CapHome|Search|Permits',h,re.I) and not re.search(r'javascript:|__doPostBack',h,re.I)]
    return dict(sourceId=83,sourceVersion=source['version'],outcome='PUBLIC_ENTRY_REVIEW',
        publicSearchMentioned=bool(re.search(r'search.*(?:permit|record)|(?:permit|record).*search',text,re.I)),
        publicNavigation=links[:20],technicalControl=bool(re.search(r'captcha|access denied|verify you are human',text,re.I)),
        recordsRead=False,contacts='NOT_RUN',attachments='NOT_RUN',earlyLeadReady=False)


def inspect_md(transport, source):
    require(source['endpoint']=='https://opendata.maryland.gov/resource/bjy7-trsw.json'
        and source['kind']=='ISSUED_PERMIT' and source['configuration']['noApplicationDate'], 'MD_SCOPE')
    prepare(transport, MD)
    body = capture(transport, transport.read_html(MD), MD, 'METHODOLOGY_REDACTED')
    plain = Document(body).root.text()
    checks = dict(monthlyOrQuarterly=bool(re.search(r'monthly or quarterly',plain,re.I)),
        issueDateDefinition=bool(re.search(r'permit_issue_date.{0,100}Date the jurisdiction issued',plain,re.I)),
        optionalPendingStatus=bool(re.search(r'permit_status.{0,160}pending',plain,re.I)),
        rawFieldDiscarded=bool(re.search(r'discards raw fields not required',plain,re.I)))
    require(checks['issueDateDefinition'] and checks['monthlyOrQuarterly'], 'MD_METHODOLOGY')
    return dict(sourceId=366,sourceVersion=source['version'],outcome='OFFICIAL_METHOD_READ',**checks,
        recordDatasetRead=False,recentApplicationCount=None,contactFields='NOT_PUBLISHED_IN_REGISTERED_DICTIONARY',
        earlyLeadReady=False)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--registry',required=True,type=Path)
    p.add_argument('--output',required=True,type=Path)
    p.add_argument('--target',required=True,choices=('DE','MD','OR'))
    p.add_argument('--live',action='store_true')
    p.add_argument('--replay-hash')
    args=p.parse_args()
    require(bool(args.live) != bool(args.replay_hash),'EXPLICIT_REVIEW_READ_OR_REPLAY')
    raw=args.registry.read_bytes(); registry=_json(raw)['rows'][0]['registry']
    require(registry['projectRef']==REF,'PROJECT')
    source_id,key,reader={'DE':(18,'us-de-state-approved-development',inspect_de),
        'MD':(366,'us-md-statewide-building-permits-hb1193',inspect_md),
        'OR':(83,'OR-STATE-EPERMITTING-SEARCH',inspect_or)}[args.target]
    source=registered(registry,source_id,key)
    os.umask(0o077)
    transport=RecordedTransport(args.output,args.replay_hash) if args.replay_hash else PublicReadTransport(
        args.output,request_limit={'DE':3,'MD':2,'OR':2}[args.target])
    result=dict(sourceId=source_id,sourceVersion=source['version'],outcome='NOT_RUN',recentApplicationCount=None,
        roleFields=None,phoneFields=None,emailFields=None,contacts='NOT_RUN',attachments='NOT_RUN',earlyLeadReady=False)
    try:
        result.update(reader(transport,source))
    except (OSError,ValueError,KeyError,TypeError) as error:
        result.update(outcome='STOPPED',reason=str(error) if isinstance(error,ScanError) else type(error).__name__)
    if args.replay_hash:
        require(next(transport.rows,None) is None, 'REPLAY_UNCONSUMED')
    result.update(rule=RULE,registryHash=_hash(raw),requests=0 if args.replay_hash else transport.requests,
        capturedRequests=transport.requests,mode='REPLAY' if args.replay_hash else 'LIVE',
        observedAt=transport.manifest[-1]['observedAt'] if transport.manifest else None,cloudWrites=0,
        manifestHash=_hash((args.output/'manifest.json').read_bytes()) if (args.output/'manifest.json').exists() else None)
    print(json.dumps(result,sort_keys=True))


if __name__=='__main__':
    main()
