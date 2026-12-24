"""Review all DB routes, replay complete application captures, and backfill archived leads.

Use a new private run directory. Default is offline. --scan reads only eligible
application routes. --originals reads exact archived permits. --external requires
--originals and only attempts proven missing channels. No cloud writes here.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

from city_readiness import build_queue
from discovery_archive_packet import build_packet, write_packet, _hash, _json, _json_bytes, _instant
from dynamic_source_registry import select_region_sources
from external_backfill import review_external_backfill, site_from_scope
from fixed_source_scan import scan_source, ScanError
from primary_batch_plan import plan_primary_batch, write_private_plan, PROJECT_REF, ORGANIZATION
from primary_parent_site import derive_parent_site, CONTRACTS
from run_discovery import run_registry, REVIEWERS
from run_primary_contacts import run_manifest
from seattle_fargo_original import original_plan, SOURCES

ACTOR = 'system:task150:regional-run-v1'


def check(condition, reason):
    if not condition:
        raise ValueError('REGIONAL_' + reason)


def new_candidates(leads, source_key, candidates):
    seen = {r['parent']['source_record_id'] for r in leads if r['parentSourceKey'] == source_key}
    check(len({str(c['recordId']) for c in candidates}) == len(candidates), 'DUPLICATE_ID')
    return [c for c in candidates if str(c['recordId']) not in seen]


def primary_plan(registry, scope, documents):
    """No 30-day filter on contacts. Retain archived source version and unit."""
    check(registry.get('projectRef') == scope.get('projectRef') == PROJECT_REF
          and scope['organization'] == ORGANIZATION and scope['count'] == len(scope['leads'])
          and len({x['lead']['id'] for x in scope['leads']}) == scope['count'], 'SCOPE')
    sources = {s['key']: s for s in sorted(registry['sources'], key=lambda s: s['version'])}
    regions = {r['key']: r['id'] for r in registry['regions']}
    saved = defaultdict(list)
    for doc in documents:
        saved[doc['leadId']].append(doc)
    check(set(saved) <= {r['lead']['id'] for r in scope['leads']}, 'SCOPE_DOCUMENT_DRIFT')
    targets = []
    for item in scope['leads']:
        lead, parent, region = item['lead'], item['parent'], item['regionKey']
        if region in SOURCES:
            continue
        check(lead['region_id'] == regions[region] and lead['renovation_record_id'] == parent['id']
              and lead['unit'] == parent['unit'] and parent['address'] in (None, lead['address']), 'PARENT')
        key = item['parentSourceKey']
        source = sources[key]
        binding = dict(sourceId=source['id'], sourceVersion=source['version'], leadId=lead['id'],
            leadKey=lead['lead_key'], regionKey=region, renovationRecordId=parent['id'],
            addressNeedle=parent['address'], unitNeedle=parent['unit'],
            parentRecord=dict(id=parent['id'], recordId=parent['source_record_id'], sourceId=parent['source_id'],
                sourceKey=key, sourceVersion=item['parentSourceVersion'], rawHash=parent['raw_hash'],
                address=parent['address'], unit=parent['unit']))
        if parent['address'] is None and key in CONTRACTS:
            binding.update(addressNeedle=lead['address'], originalSiteProof=dict(
                parent=parent, proof=derive_parent_site(registry, parent)))
        targets.append(binding)
        for doc in saved[lead['id']]:
            original = doc['record']
            payload = original['raw_payload']
            proof = payload['primaryExtraction']
            check(doc['sourceKey'] == 'contact:tdlr-tenant' and proof['leadKey'] == lead['lead_key']
                  and proof['parentRecordId'] == parent['id']
                  and proof['applicationRecordId'] == parent['source_record_id']
                  and payload['httpStatus'] == 200, 'DOCUMENT_BINDING')
            current = sources[doc['sourceKey']]
            published = dict(sourceId=original['source_id'], sourceVersion=doc['sourceVersion'],
                recordId=original['source_record_id'], url=original['source_url'], rawHash=original['raw_hash'],
                observedAt=original['observed_at'], status=payload['httpStatus'],
                permission=original['permission_status'], bodyBase64=payload['body'])
            targets.append(dict(binding, sourceId=current['id'], sourceVersion=current['version'],
                                publishedDocument=published))
    plan = plan_primary_batch(registry, targets, project_ref=PROJECT_REF, organization=ORGANIZATION, actor=ACTOR)
    extra, links = original_plan(registry, scope, ACTOR)
    plan['entries'].extend(extra['entries'])
    plan['entries'].sort(key=lambda e: (e['leadId'], e['sourceId']))
    plan['inputTargets'] += extra['inputTargets']
    plan['counts'] = dict(Counter(e['action'] for e in plan['entries']))
    plan['allReady'] = bool(plan['entries']) and all(e['action']=='READY_MANIFEST' for e in plan['entries'])
    plan['publishedDetailLinks'] = links
    return plan


def save(path, data):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600),'wb') as file:
        file.write(_json_bytes(data) + b'\n')


def replay_report(source, job, directory, since, through):
    """HTML report has its own original binding. Never pass it as a JSON packet."""
    robots, page = _json((directory/'manifest.json').read_bytes())
    def body(item):
        digest = item['rawHash']
        check(re.fullmatch(r'sha256:[a-f0-9]{64}', digest)
              and item['rawFile'] == digest[7:]+'.response', 'REPORT_PATH')
        data = (directory/item['rawFile']).read_bytes()
        check(_hash(data) == digest and len(data) == item['bytes'], 'REPORT_HASH')
        return data
    from urllib.robotparser import RobotFileParser
    origin = urlsplit(source['endpoint'])
    check(robots['url'] == 'https://'+origin.netloc+'/robots.txt' and robots['kind']=='ROBOTS'
          and robots['status'] in (200,404) and _instant(robots['observedAt']) <= _instant(page['observedAt'])
          and _instant(page['observedAt']).date() >= through-timedelta(days=1), 'REPORT_POLICY')
    parser = RobotFileParser()
    policy = body(robots)
    parser.parse(policy.decode().splitlines() if robots['status']==200 else ['User-agent: *','Disallow:'])
    def read(url):
        check(url == page['url'] and parser.can_fetch('SignFlow-public-source-review',url), 'REPORT_URL')
        return dict(page, body=body(page))
    def compare(value):
        check({k:v for k,v in value.items() if k!='body'} ==
              {k:v for k,v in page.items() if k not in ('bytes','rawFile')}, 'REPORT_SCOPE')
    scan = scan_source(source, region_key=job['regionKey'], since=since, through=through,
                       mode='REVIEW',read=read,capture=compare)
    config = source['configuration']
    reviewer, key = REVIEWERS[config['candidateRule']], config['scanRecipe']['idField']
    candidates = [dict(recordId=row[key], facts=facts) for row in scan['records']
                  if (facts:=reviewer(row,since,through))]
    check(candidates == _json((directory/'candidate-facts.json').read_bytes()), 'REPORT_FACTS')
    return scan['recordCount'], candidates


def replay_job(job, registry, scope, since, through, captures, output):
    key = f"{job['regionKey']}:{job['sourceKey']}:{job['sourceVersion']}"
    directory = captures / sha256(key.encode()).hexdigest()[:24]
    if not (directory/'manifest.json').is_file():
        return dict(outcome='NOT_RUN', reason='CAPTURE_REQUIRED')
    source, = [s for s in registry['sources'] if s['id']==job['sourceId']]
    digest = _hash((directory/'manifest.json').read_bytes())
    if job['platform']=='HTML_TABLE':
        count, candidates = replay_report(source, job, directory, since, through)
        kind = 'HTML_REPORT'
    else:
        packet = build_packet(registry, capture_directory=directory, region_key=job['regionKey'],
            source_key=job['sourceKey'],source_id=job['sourceId'],source_version=job['sourceVersion'],
            since=since,through=through,mode='REVIEW',manifest_hash=digest)
        check(packet['scan']['allPagesComplete'],'INCOMPLETE_CAPTURE')
        count, candidates = len(packet['records']), packet['candidates']
        write_packet(packet, output / f"source-{source['id']}.packet.json")
        kind = 'APPLICATION_PACKET'
    fresh = new_candidates(scope['leads'], job['sourceKey'], candidates)
    return dict(outcome='COMPLETE',recordCount=count,candidateCount=len(candidates),newToScope=len(fresh),
                manifestHash=digest,captureKind=kind)


def read_originals(plan, scope, output, stopped, external):
    summary = {}
    for entry in plan['entries']:
        if entry['action']!='READY_MANIFEST':
            continue
        manifest = entry['manifest']
        binding = manifest['binding']
        origin = urlsplit(binding['url']).netloc
        key = (entry['leadId'],entry['sourceId'])
        if origin in stopped:
            summary[key] = dict(outcome='NOT_RUN',reason='ORIGIN_STOPPED')
            continue
        directory = output / f'original-{key[0]}-{key[1]}'
        try:
            result = run_manifest(manifest,directory)
            if (result['transportFailures'] or result['transportStops'] or
                    any(a.get('outcome') in ('UNAVAILABLE','NOT_ALLOWED') for a in result['attempts'])):
                stopped.add(origin)
            review = review_external_backfill(manifest,result,suppressed=False,site=site_from_scope(manifest,scope),
                capture_directory=directory/'missing' if external else None,review=True)
            save(directory/'external-review.json', review)
            commands = result['archiveCommands']
            summary[key] = dict(outcome=result['outcome'],surfaces=result['surfaces'],
                requests=result['transportRequests'],contacts=result['originalContactCount'] if commands else None,
                subjects=sum(len(c['primaryExtraction']['subjects']) for c in commands) if commands else None,
                external=review['outcome'],externalReason=review['reason'],missingFields=review['missingFields'],
                externalRequests=review['readerCalls'],archiveCommands=len(commands))
        except (OSError,ValueError,TypeError,KeyError) as error:
            stopped.add(origin)
            summary[key] = dict(outcome='UNAVAILABLE',reason=type(error).__name__)
    return summary


def run_regions(registry, scope, documents, since, through, output, *, captures=None,
                scan=False, originals=False, external=False, observations=None):
    check(not external or originals,'ORIGINALS_REQUIRED')
    check(not (scan and captures),'LIVE_OR_REPLAY')
    queue = build_queue(registry, since=since, through=through, observations=observations,mode='REVIEW')
    plan = primary_plan(registry,scope,documents)
    write_private_plan(plan,output/'primary')
    save(output/'queue.json',queue)
    jobs = defaultdict(list)
    for job in queue['jobs']:
        jobs[job['regionKey']].append(job)
    # Only allow exact current application routes accepted by both planners.
    ready = {(j['regionKey'],j['sourceId']) for j in queue['jobs'] if j['executable']}
    regions = {r['id']:r['key'] for r in registry['regions']}
    view = dict(registry,routes=[r for r in registry['routes'] if r['purpose']=='DISCOVER'
                and (regions[r['regionId']],r['sourceId']) in ready])
    live = {}
    stopped = set()
    if scan:
        captures = output/'applications'
        captures.mkdir(mode=0o700)
        result = run_registry(view,raw_directory=captures,since=since,through=through,mode='REVIEW')
        save(output/'scan.json',result)
        live = {(r['regionKey'],r['sourceKey']):r for r in result['reads']}
    captures = captures or output/'applications'
    report = {}
    for group in queue['regions']:
        key = group['regionKey']
        sources = select_region_sources(registry,key,include_candidates=True)
        item = dict(regionKey=key,regionType=group['regionType'],applications=[],candidateCount=None,
                    contactSourceIds=[s['id'] for s in sources],originals=[])
        report[key] = item
        for job in jobs[key]:
            row = dict(sourceId=job['sourceId'],version=job['sourceVersion'],action=job['action'],
                       reasons=job['reasons'],outcome='NOT_RUN')
            item['applications'].append(row)
            if not job['executable']:
                continue
            read = live.get((key,job['sourceKey']))
            if scan:
                check(read and read['sourceVersion']==job['sourceVersion'],'READ_BINDING')
                row['requests'] = read.get('requests',0)
                if read['outcome']!='COMPLETE':
                    row.update(outcome=read['outcome'],reason=read.get('reason','INCOMPLETE_SCAN'))
                    stopped.add(urlsplit(job['origin']).netloc)
                    continue
            try:
                replay = replay_job(job,registry,scope,since,through,captures,output)
                if read:
                    check(all(read[k]==replay.get(k) for k in ('recordCount','candidateCount')), 'REPLAY_COUNT')
                row.update(replay)
            except (ValueError, OSError, KeyError, ScanError) as e:
                row.update(outcome='STOPPED',reason=str(e) if re.fullmatch('[A-Z_]+',str(e)) else type(e).__name__)
        eligible = [r for r in item['applications'] if r['action']=='SCAN_APPLICATIONS']
        if eligible and all(r['outcome']=='COMPLETE' for r in eligible):
            item['candidateCount'] = sum(r['candidateCount'] for r in eligible)
    actual = read_originals(plan,scope,output,stopped,external) if originals else {}
    lead_regions = {i['lead']['id']:i['regionKey'] for i in scope['leads']}
    for entry in plan['entries']:
        key = (entry['leadId'], entry['sourceId'])
        report[lead_regions[key[0]]]['originals'].append(dict(leadId=key[0],sourceId=key[1],
            action=entry['action'],**actual.get(key,dict(outcome='NOT_RUN',reason=entry['reason']))))
    done = [j for r in report.values() for j in r['applications'] if j['outcome']=='COMPLETE']
    totals = dict(regions=len(report),regionTypes=queue['regionTypeCounts'],eligibleSources=len(ready),
        completeSources=len(done),regionsWithCompleteReads=sum(r['candidateCount'] is not None for r in report.values()),
        recordsRead=sum(r['recordCount'] for r in done),candidateRows=sum(r['candidateCount'] for r in done),
        newToScope=sum(r['newToScope'] for r in done),archivedLeads=scope['count'],primaryActions=plan['counts'],
        primaryOutcomes=dict(Counter(r['outcome'] for r in actual.values())),
        applicationRequests=sum(r.get('requests',0) for r in live.values()),
        originalRequests=sum(r.get('requests',0) for r in actual.values()),
        externalRequests=sum(r.get('externalRequests',0) for r in actual.values()))
    # Completing the registered scans cannot prove full geographic or contact coverage.
    return dict(window=queue['window'],mode='REVIEW',registryHash=queue['registryHash'],
        registryCapturedAt=registry.get('capturedAt'),scopeHash=_hash(_json_bytes(scope)),
        totals=totals,regions=list(report.values()),allRegionsComplete=False,cloudWrites=0,checkpointsAdvanced=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('registry','scope','documents','output'):
        parser.add_argument('--'+key,required=True,type=Path)
    parser.add_argument('--observations',type=Path)
    parser.add_argument('--captures',type=Path,help='Replay an existing applications directory')
    parser.add_argument('--through',type=date.fromisoformat,help='Exclusive end of 30-day application window')
    for flag in ('scan','originals','external'):
        parser.add_argument('--'+flag,action='store_true')
    args = parser.parse_args()
    def load(path,key):
        check(not path.is_symlink() and path.is_file() and path.stat().st_mode & 0o077==0,'PRIVATE_INPUT')
        row, = _json(path.read_bytes())['rows']
        return row[key]
    registry = load(args.registry,'registry')
    scope = load(args.scope,'scope')
    documents = load(args.documents,'documents')
    now = datetime.now(timezone.utc)
    if args.scan or args.originals:
        for obj in (registry,scope):
            check(now - _instant(obj['capturedAt']) < timedelta(hours=24),'REFRESH_SNAPSHOT')
    through = args.through or now.date()+timedelta(days=1)
    check(through <= now.date()+timedelta(days=1),'FUTURE_WINDOW')
    os.umask(0o077)
    args.output.mkdir(mode=0o700,parents=True,exist_ok=False)
    review = run_regions(registry,scope,documents,through-timedelta(days=30),through,args.output,
        captures=args.captures,scan=args.scan,originals=args.originals,external=args.external,
        observations=_json(args.observations.read_bytes()) if args.observations else None)
    save(args.output/'coverage.json',review)
    print(json.dumps(review['totals'],sort_keys=True))
    if (args.scan or args.captures) and review['totals']['completeSources'] != review['totals']['eligibleSources']:
        raise SystemExit(2)


if __name__=='__main__':
    main()
