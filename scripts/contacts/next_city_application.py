"""Private Chicago *issued only* review. Never an APPLICATIONS checkpoint.

Use --through-exclusive YYYY-MM-DD, --registry <DB snapshot>, --output <new private dir>
and --live for bounded official reads. Omit --live to verify and replay these exact bytes.
Only the aggregate review is printed. No DB writes, publishing or outreach.
"""
import argparse
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlencode

from chicago_storefront import review_storefront_application
from primary_source_rows import CHICAGO, parse_source_row
from run_discovery import PublicReadTransport, ScanError

ENDPOINT = 'https://data.cityofchicago.org/resource/ydr8-5enu.json'
REGION = 'US:IL:CITY:CHICAGO'
ROOT = Path(__file__).resolve().parents[2] / 'private/discovery-contact-review-20261205'
FIELDS = ('permit_', 'permit_type', 'permit_status', 'application_start_date', 'issue_date',
          'street_number', 'street_direction', 'street_name', 'work_description', 'latitude', 'longitude')
TERMS = ('RESTAURANT', 'RETAIL', 'STOREFRONT', 'COFFEE', 'CAFE', 'BAKERY', 'SALON', 'DELI')
LIMIT = 100


def check(value, reason):
    if not value:
        raise ScanError(reason)


def digest(body):
    return 'sha256:' + sha256(body).hexdigest()


def find_source(registry):
    # The generic scanner expressly requires APPLICATION. Keep this separate.
    cities = [x for x in registry['regions'] if x['key'] == REGION]
    versions = [x for x in registry['sources'] if x['key'] == CHICAGO]
    check(len(cities) == 1 and versions, 'CHICAGO_SOURCE_REQUIRED')
    latest = max(x['version'] for x in versions)
    selected = [x for x in versions if x['version'] == latest]
    check(len(selected) == 1, 'CHICAGO_VERSION_AMBIGUOUS')
    source = selected[0]
    config = source['configuration']
    primary = config.get('primaryContactRecipe', {})
    check(source['kind'] == 'ISSUED_PERMIT' and source['endpoint'] == ENDPOINT
          and source['permissionUrl'] == 'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html'
          and source['status'] in ('VERIFIED','ACTIVE') and source['permission'] == 'PUBLIC_READ'
          and source['platform'] == 'SOCRATA'
          and source['publicationStage'] == 'MIXED_ISSUED_CONSTRUCTION_PERMITS'
          and config.get('sourceTimeSemantics') == 'SOURCE_APPLICATION_START_DAY'
          and config.get('applicationDateField') == 'application_start_date'
          and config.get('cohortLimit') == LIMIT and config.get('requiresSiteDisclaimer')
          and primary.get('kind') == 'CHICAGO_PERMIT' and primary.get('idField') == 'permit_'
          and primary.get('addressFields') == ['street_number','street_direction','street_name']
          and primary.get('ruleVersion') == 'primary-application-fields-v1'
          and primary.get('feedFieldsReviewed') is True and primary.get('noConfidenceCalculation') is True,
          'CHICAGO_REVIEW_REQUIRES_VERIFIED_ISSUED_SOURCE')
    routes = {x['purpose'] for x in registry['routes']
              if x['sourceId'] == source['id'] and x['regionId'] == cities[0]['id']}
    mapped = {x['sourceField'] for x in registry['fieldMappings'] if x['sourceId'] == source['id']}
    check({'DISCOVER','CONTACT'} <= routes and set(('permit_', 'application_start_date',
          'issue_date', 'work_description')) <= mapped, 'CHICAGO_ROUTE_OR_MAPPING_REQUIRED')
    return source


def query(fields, where, limit, order=None):
    params = {'$select':fields, '$where':where, '$limit':limit}
    if order:
        params['$order'] = order
    return ENDPOINT + '?' + urlencode(params)


def review(source, through, get):
    since = through - timedelta(days=30)
    terms = ' OR '.join(f"upper(work_description) like '%{term}%'" for term in TERMS)
    where = (f"application_start_date >= '{since}T00:00:00' AND application_start_date < '{through}T00:00:00'"
             " AND permit_type='PERMIT - RENOVATION/ALTERATION' AND permit_status='ACTIVE'"
             f" AND ({terms})")
    counts, _ = get(query('count(*) as records', where, 1), 'COUNT')
    check(len(counts) == 1 and re.fullmatch(r'[0-9]+', str(counts[0].get('records'))), 'INVALID_COUNT')
    expected = int(counts[0]['records'])
    check(expected <= LIMIT, 'COHORT_OVER_BUDGET')
    rows, cohort = get(query(','.join(FIELDS), where, LIMIT, 'application_start_date DESC,permit_ ASC'), 'COHORT')
    check(len(rows) == expected and len({row.get('permit_') for row in rows}) == expected, 'COHORT_CHANGED_OR_PARTIAL')
    candidates = []
    for index, row in enumerate(rows):
        value = row.get('application_start_date')
        check(isinstance(value,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?',value),
              'INVALID_APPLICATION_START')
        applied = date.fromisoformat(value[:10])
        check(since <= applied < through and row['permit_type'] == 'PERMIT - RENOVATION/ALTERATION'
              and row['permit_status'] == 'ACTIVE' and re.fullmatch(r'1\d{8}', str(row['permit_'])), 'COHORT_SCOPE_MISMATCH')
        result = review_storefront_application(row, since, through)
        if not result:
            continue
        check(row.get('issue_date') and date.fromisoformat(row['issue_date'][:10]) >= applied, 'ISSUE_DATE_INVALID')
        check(all(str(row.get(field) or '').strip() for field in ('street_number','street_direction','street_name')),
              'PRIMARY_ADDRESS_INCOMPLETE')
        channels = [f'contact_{i}_{field}' for i in range(1,16) for field in ('type','name')]
        original, evidence = get(query(','.join([*FIELDS,*channels]), f"permit_='{row['permit_']}'", 2), 'PRIMARY')
        check(len(original) == 1 and all(row.get(k) == original[0].get(k) for k in FIELDS), 'PRIMARY_SOURCE_CONFLICT')
        primary = parse_source_row(CHICAGO, original[0])
        candidates.append({'sourceKey':CHICAGO,'sourceVersion':source['version'],'permission':source['permission'],
            'application':result,'cohort':{**cohort,'rowIndex':index},'primarySource':{**evidence,'rowIndex':0},
            'primary':primary,'contactsSection':'NOT_RUN','signScope':'NOT_RUN','externalChannels':'NOT_RUN',
            'siteOrSuiteVerification':'REVIEW_REQUIRED','siteDisclaimer':source['configuration']['requiresSiteDisclaimer']})
    report = {'sourceKey':CHICAGO,'sourceVersion':source['version'],'regionKey':REGION,
              'coverage':'ISSUED_ONLY','pendingCoverage':'NOT_PROVEN','since':since.isoformat(),
              'throughExclusive':through.isoformat(),'dateSemantics':'REVIEW_START_NOT_FIRST_FILING',
              'keywordCohortRows':len(rows),'reviewCandidates':len(candidates),
              'originalSubjects':sum(len(c['primary']['subjects']) for c in candidates),
              'primaryRowsChecked':len(candidates),'detailsContactsAndAttachments':'NOT_RUN',
              'signScope':'NOT_RUN','externalChannels':'NOT_RUN','archiveCommitted':False,
              'watermarkAdvanced':False, 'observedAt':cohort['observedAt'], 'cohortHash':cohort['rawHash']}
    return report, candidates


def run(registry_path, through, output, live):
    check(output.resolve().is_relative_to(ROOT.resolve()) and registry_path.resolve().is_relative_to(ROOT.resolve()),
          'PRIVATE_DIRECTORY_REQUIRED')
    raw = registry_path.read_bytes()
    registry = json.loads(raw)['rows'][0]['registry']
    source = find_source(registry)
    if live:
        transport = PublicReadTransport(output, request_limit=12)
        transport.prepare(ENDPOINT)
        robot = transport.manifest[0]
        if robot['status'] == 200:
            check(b'user-agent:' in (output/robot['rawFile']).read_bytes().lower(), 'ROBOTS_INVALID')
        check((transport.robots.crawl_delay('SignFlow-public-source-review') or 0) <= 1,
              'ROBOTS_LONGER_DELAY_REQUIRES_REVIEW')
    else:
        manifest = json.loads((output/'manifest.json').read_bytes())
        check(manifest[0].get('kind') == 'ROBOTS' and manifest[0]['status'] in (200,404)
              and manifest[0]['url'] == 'https://data.cityofchicago.org/robots.txt', 'ROBOTS_REQUIRED')
        for item in manifest:
            filename = item['rawFile']
            check(re.fullmatch('[a-f0-9]{64}\\.response', filename)
                  and digest((output/filename).read_bytes()) == item['rawHash'] == 'sha256:'+filename[:-9],
                  'SNAPSHOT_HASH_MISMATCH')
        pending = iter(manifest[1:])

    def get(url, kind):
        if live:
            response = transport.read(url)
            transport.capture({**response,'url':url,'kind':kind,'sourceKey':CHICAGO,
                               'sourceVersion':source['version'],'registryHash':digest(raw)})
            item = transport.manifest[-1]
            body = response['body']
        else:
            item = next(pending, None)
            check(item and item['kind'] == kind and item['url'] == url and item['registryHash'] == digest(raw)
                  and item['sourceKey'] == CHICAGO and item['sourceVersion'] == source['version'], 'REPLAY_SCOPE_MISMATCH')
            body = (output/item['rawFile']).read_bytes()
        if item['status'] != 200:
            raise ScanError(f"SOURCE_HTTP_{int(item['status'])}")
        observed = datetime.fromisoformat(item['observedAt'].replace('Z','+00:00'))
        check(observed.utcoffset() == timedelta(0) and observed <= datetime.now(timezone.utc),
              'INVALID_OBSERVATION_TIME')
        check(len(body) <= 8_000_000, 'RESPONSE_TOO_LARGE')
        result = json.loads(body)
        check(type(result) is list and all(type(row) is dict for row in result), 'INVALID_SOURCE_RESPONSE')
        return result, {k:item[k] for k in ('url','observedAt','rawHash')}

    report, candidates = review(source, through, get)
    record = json.dumps({'report':report,'candidates':candidates},sort_keys=True).encode()
    path = output/'review.private.json'
    if live:
        with path.open('xb') as handle:
            handle.write(record)
    else:
        check(next(pending,None) is None and record == path.read_bytes(), 'REPLAY_MISMATCH')
    return report


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--through-exclusive',type=date.fromisoformat,required=True)
    parser.add_argument('--registry',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--live',action='store_true')
    args = parser.parse_args()
    try:
        print(json.dumps(run(args.registry,args.through_exclusive,args.output,args.live),sort_keys=True))
    except Exception as error:
        safe = str(error) if isinstance(error,ScanError) and re.fullmatch('[A-Z0-9_]+',str(error)) else type(error).__name__
        print(json.dumps({'outcome':'STOPPED','reason':safe}))
        sys.exit(1)
