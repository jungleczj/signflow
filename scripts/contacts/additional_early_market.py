"""Portland OR intake queue, private research only. No source activation.

The city page links a separate public queue of submitted packets. This is
not the PortlandMaps report, and a packet is not a qualified storefront.
Replay is offline by default. Live mode requires a fresh guide + robots.
"""
import argparse
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

from run_discovery import PublicReadTransport, ScanError

ROOT = Path(__file__).resolve().parents[2] / 'private/discovery-contact-review-20261205'
CITY = 'US:OR:CITY:PORTLAND'
ORIGIN = 'https://www.portland.gov'
GUIDE = ORIGIN + '/ppd/public-records/research-recent-permit-applications-and-land-use-intakes'
STATUS = ORIGIN + '/ppd/get-permit/check-permit-status'
PDF = ORIGIN + '/ppd/documents/daily-permit-request-list/download'
AGENT = 'SignFlow-public-source-review'
SLUGS = {'ROBOTS':ORIGIN+'/robots.txt', 'PPD_RECORDS':GUIDE,
         'SITE_GUIDE':ORIGIN+'/help/about', 'PPD_APPLICATION_STATUS':STATUS}
ROW = re.compile(r'\s*(\d+)\s+(\d\d-\d\d-\d{4})\s+\d\d:\d\d:\d\d\s+[AP]M\s+'
                 r'(\d\d-\d{6}-[A-Z]{4})\s+(.+?)\s+(\d+)\s*', re.I)


def require(condition, code):
    if not condition:
        raise ScanError(code)


def digest(raw):
    return 'sha256:' + sha256(raw).hexdigest()


def verify_registry(registry):
    regions = [x for x in registry['regions'] if x['key'] == CITY]
    sources = [x for x in registry['sources'] if x['key'] == 'OR-PORTLAND-PERMIT-REPORTS']
    require(len(regions) == 1 and sources, 'PORTLAND_UNREGISTERED')
    latest = max(x['version'] for x in sources)
    current = [x for x in sources if x['version'] == latest]
    require(len(current) == 1, 'PORTLAND_AMBIGUOUS')
    source = current[0]
    require(source['kind'] == 'APPLICATION' and source['status'] in ('VERIFIED', 'ACTIVE')
            and source['configuration'].get('evidence_url') == GUIDE
            and source.get('permission', 'REVIEW_REQUIRED') in ('REVIEW_REQUIRED', 'PUBLIC_READ', 'APPROVED')
            and any(x['regionId'] == regions[0]['id'] and x['sourceId'] == source['id']
                    and x['purpose'] == 'DISCOVER' for x in registry['routes']), 'PORTLAND_GUIDE_UNVERIFIED')
    return source


def parse_queue(text):
    """Parse DevHub only. Keep the submitted nominal day, not its ambiguous clock."""
    pages = [page for page in text.split('\f') if page.strip()]
    entries, seen, as_of = [], set(), None
    require(0 < len(pages) <= 200, 'QUEUE_PAGE_COUNT')
    for index, page in enumerate(pages, 1):
        lines = [x for x in page.splitlines() if x.strip()]
        require(len(lines) >= 6 and ' '.join(lines[0].split()) ==
                f'DevHub Permit Request Queue Page {index} of {len(pages)}', 'QUEUE_PAGE_MISSING')
        require(lines[1].strip() == 'As of' and ' '.join(lines[3].split()) ==
                'Processing Order Submittal Date Intake Number Address Request #', 'QUEUE_HEADER_CHANGED')
        report_date = datetime.strptime(lines[2].strip(), '%m/%d/%Y %I:%M %p').date()
        require(as_of in (None,report_date) and lines[-1].strip().startswith('Generated '),
                'QUEUE_REPORT_CHANGED')
        as_of = report_date
        for line in lines[4:-1]:
            record = ROW.fullmatch(line)
            if not record:
                # PDF can wrap the final portion of an address onto the next line.
                require(entries and entries[-1]['page'] == index and
                        re.fullmatch(r' {64,68}[\w#., /-]{1,30}',line), 'QUEUE_UNKNOWN_LINE')
                entries[-1]['address'] += ' ' + line.strip()
                continue
            position, raw_day, intake, address, request = record.groups()
            day = datetime.strptime(raw_day,'%m-%d-%Y').date()
            require(day <= as_of and intake not in seen and int(position) == len(entries)+1,
                    'QUEUE_INCONSISTENT_ROW')
            seen.add(intake)
            entries.append({'page':index, 'position':int(position), 'intakeNumber':intake,
                            'requestNumber':request, 'address':address, 'submitted':day.isoformat()})
    return {'entries':entries, 'asOf':as_of.isoformat(), 'pageCount':len(pages)}


def aggregate(queue, through):
    since = through - timedelta(days=30)
    current = sum(since <= date.fromisoformat(x['submitted']) < through for x in queue['entries'])
    return {'regionKey':CITY, 'coverage':'MIXED_ACTIVE_INTAKE_QUEUE_ONLY', 'reportAsOf':queue['asOf'],
            'queueRows':len(queue['entries']), 'pages':queue['pageCount'], 'dateField':'Submittal Date',
            'since':since.isoformat(), 'throughExclusive':through.isoformat(), 'withinWindow':current,
            'unresolvedUse':current, 'qualifiedStorefronts':None, 'contactStatus':'NOT_RUN',
            'attachmentsStatus':'NOT_RUN', 'signSearch':'NOT_RUN', 'archiveCommitted':False,
            'sourceActivated':False, 'watermarkAdvanced':False}


def parse_pdf(raw):
    require(raw.startswith(b'%PDF-') and len(raw) <= 2_000_000, 'QUEUE_PDF_INVALID')
    text = subprocess.run(['pdftotext','-layout','-','-'], input=raw, capture_output=True,
                          timeout=15, check=True).stdout.decode('utf-8')
    return parse_queue(text)


def changes(before, after):
    """Queue membership can change independently of application status."""
    require(before['asOf'] < after['asOf'], 'QUEUE_PREVIOUS_DATE_REQUIRED')
    old = {x['intakeNumber']:x for x in before['entries']}
    new = {x['intakeNumber']:x for x in after['entries']}
    common = old.keys() & new.keys()
    return {'previousAsOf':before['asOf'], 'previousRows':len(old),
            'firstObserved':len(new.keys()-old.keys()), 'stillPresent':len(common),
            'noLongerListed':len(old.keys()-new.keys()),
            'changedFields':{field:sum(old[k][field] != new[k][field] for k in common)
                             for field in ('address','submitted','requestNumber')}}


def compare(previous, current):
    require(previous.resolve().is_relative_to(ROOT.resolve()), 'PRIVATE_ONLY')
    if previous.resolve() == (ROOT/'task150-portland-city-reports').resolve():
        # The archived pilot pre-dates PublicReadTransport's hashed filenames.
        legacy = json.loads((previous/'requests.json').read_bytes())
        reports = [x for x in legacy if x.get('name') == 'daily-intake-pdf']
        require(len(reports) == 1 and reports[0]['url'] == reports[0]['finalUrl'] == PDF
                and reports[0]['status'] == 200, 'QUEUE_LEGACY_CAPTURE_REQUIRED')
        raw = (previous/'daily-intake-pdf.response').read_bytes()
        require(digest(raw) == reports[0]['rawHash'], 'QUEUE_LEGACY_CAPTURE_HASH')
    else:
        raw,_ = snapshot(previous,json.loads((previous/'manifest.json').read_bytes()),'INTAKE_QUEUE',PDF)
    return {**changes(parse_pdf(raw),current), 'previousHash':digest(raw)}


def snapshot(directory, manifest, kind, url):
    matches = [x for x in manifest if x['kind'] == kind]
    require(len(matches) == 1, 'QUEUE_CAPTURE_COUNT')
    item = matches[0]
    name = item['rawFile']
    require(re.fullmatch('[a-f0-9]{64}\\.response',name) and item['status'] == 200
            and item['url'] == url, 'QUEUE_CAPTURE_SCOPE')
    raw = (directory/name).read_bytes()
    require(digest(raw) == item['rawHash'] == 'sha256:'+name[:-9], 'QUEUE_CAPTURE_HASH')
    observed = datetime.fromisoformat(item['observedAt'].replace('Z','+00:00'))
    require(observed.utcoffset() == timedelta(0) and observed <= datetime.now(timezone.utc), 'QUEUE_TIME_INVALID')
    return raw,observed


def run(registry, guide, output, through, live, previous=None):
    require(all(p.resolve().is_relative_to(ROOT.resolve()) for p in (registry,guide,output)), 'PRIVATE_ONLY')
    raw_registry = registry.read_bytes()
    source = verify_registry(json.loads(raw_registry)['rows'][0]['registry'])
    require(guide.resolve() != output.resolve(), 'SEPARATE_OUTPUT_REQUIRED')
    if live and not guide.exists():
        t = PublicReadTransport(guide, request_limit=4)
        t.prepare(GUIDE)
        wait = t.robots.crawl_delay(AGENT) or 0
        require(wait <= 60, 'ROBOTS_DELAY_REVIEW')
        for kind,url in SLUGS.items():
            if kind == 'ROBOTS':
                continue
            time.sleep(wait)
            response = t.read(url)
            t.capture({**response,'kind':kind,'url':url})
            require(response['status'] == 200, 'GUIDE_STOPPED')
    guide_raw = (guide/'manifest.json').read_bytes()
    files = json.loads(guide_raw)
    require(len(files) == len(SLUGS), 'GUIDE_SCOPE')
    proof = {kind:snapshot(guide,files,kind,url) for kind,url in SLUGS.items()}
    require(('href="'+urlsplit(PDF).path+'"').encode() in proof['PPD_APPLICATION_STATUS'][0],
            'QUEUE_LINK_REQUIRED')
    robots = RobotFileParser()
    robots.parse(proof['ROBOTS'][0].decode().splitlines())
    wait = robots.crawl_delay(AGENT) or 0
    require(robots.can_fetch(AGENT, PDF) and wait <= 60, 'QUEUE_ROBOTS_STOPPED')
    binding = {'registryHash':digest(raw_registry),'guideManifestHash':digest(guide_raw),
               'region':CITY,'guideSourceVersion':source['version'],'guideSourceId':source['id']}
    if live:
        require(all(datetime.now(timezone.utc) - stamp < timedelta(hours=24)
                    for _,stamp in proof.values()), 'GUIDE_REFRESH_REQUIRED')
        t = PublicReadTransport(output,request_limit=1)
        t.origin = urlsplit(ORIGIN)
        t.robots = robots
        time.sleep(wait)
        response = t.read(PDF)
        t.capture({**response,**binding,'kind':'INTAKE_QUEUE','url':PDF})
    files = json.loads((output/'manifest.json').read_bytes())
    require(len(files) == 1 and all(files[0].get(k) == v for k,v in binding.items()), 'QUEUE_BINDING_CHANGED')
    raw,observed = snapshot(output,files,'INTAKE_QUEUE',PDF)
    require(all(t <= observed < t+timedelta(hours=24) for _,t in proof.values()), 'QUEUE_STALE_GUIDE')
    queue = parse_pdf(raw)
    report = {**aggregate(queue,through),'observedAt':observed.isoformat(),'rawHash':digest(raw)}
    record = json.dumps({'queue':queue, 'report':report},sort_keys=True).encode()
    review = output/'review.private.json'
    if live:
        with review.open('xb') as f:
            f.write(record)
    else:
        require(review.read_bytes() == record, 'QUEUE_REPLAY_CHANGED')
    if previous is not None:
        return {**report,'comparison':compare(previous,queue)}
    return report


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    for opt in ['registry','guide','output']:
        parser.add_argument('--'+opt,type=Path,required=True)
    parser.add_argument('--through-exclusive',type=date.fromisoformat,required=True)
    parser.add_argument('--previous',type=Path,help='Optional earlier private capture for membership comparison')
    parser.add_argument('--live',action='store_true')
    args = parser.parse_args()
    try:
        print(json.dumps(run(args.registry,args.guide,args.output,args.through_exclusive,args.live,args.previous)))
    except Exception as error:
        code = str(error) if isinstance(error,ScanError) and re.fullmatch('[A-Z0-9_]+',str(error)) else type(error).__name__
        print(json.dumps({'outcome':'STOPPED','reason':code}))
        sys.exit(1)
