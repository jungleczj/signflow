"""Produce and execute bounded work from versioned region routes, without DB writes.

Default CLI only plans. Explicit --execute uses the existing permission-aware
transport, fixed scanner and source-specific reviewers. Source/HTTP failures are
work items, never empty opportunity counts. No contact or raw business values
are serialized into this queue. All active/review modes keep their normal gates.
"""
from collections import Counter
from copy import deepcopy
from datetime import date, timedelta
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import json
import os

from fixed_source_scan import ScanError, registered_source, _recipe
from source_dispatch import discovery_plan, RULES

DENIED = (401, 403, 429)


def _hash(value):
    return 'sha256:' + sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def _unwrap(value):
    if isinstance(value, dict) and 'rows' in value:
        value = value['rows'][0]['registry']
    if not isinstance(value, dict) or any(not isinstance(value.get(k), list) for k in ('regions', 'sources', 'routes', 'fieldMappings')):
        raise ValueError('SOURCE_REGISTRY_INVALID')
    return value


def _action(reasons):
    if any(r in reasons for r in ('SOURCE_ACCESS_DENIED', 'ORIGIN_ACCESS_DENIED')):
        return 'WAIT_ACCESS_CLEARANCE'
    if 'SOURCE_READ_UNAVAILABLE' in reasons:
        return 'WAIT_SOURCE_RECOVERY'
    if 'STALE_APPLICATION_SOURCE' in reasons:
        return 'FIND_CURRENT_APPLICATION_SOURCE'
    if 'PARENT_COVERAGE_UNVERIFIED' in reasons:
        return 'VERIFY_PARENT_COVERAGE'
    if 'PARENT_SCAN_REQUIRED' in reasons:
        return 'REUSE_PARENT_SCAN'
    if any(r in reasons for r in ('ISSUED_ONLY_SOURCE', 'APPLICATION_RECORD_SOURCE_NOT_CONFIGURED', 'NO_SOURCE_ROUTE')):
        return 'FIND_APPLICATION_SOURCE'
    return 'REVIEW_NEW_SOURCE_VERSION' if reasons else 'SCAN_APPLICATIONS'


def build_queue(registry, *, since, through, observations=None, mode='REVIEW'):
    registry = _unwrap(registry)
    if type(since) is not date or type(through) is not date or not since < through or mode not in ('ACTIVE', 'REVIEW'):
        raise ValueError('CITY_QUEUE_BOUNDS_INVALID')
    observations = observations or {}
    by_region = {r['id']: r for r in registry['regions']}
    by_source = {s['id']: s for s in registry['sources']}
    if len(by_region) != len(registry['regions']) or len(by_source) != len(registry['sources']):
        raise ValueError('CITY_QUEUE_DUPLICATE_ID')
    latest = {}
    for source in registry['sources']:
        if type(source.get('version')) is not int or source['version'] < 1:
            raise ValueError('SOURCE_VERSION_INVALID')
        previous = latest.get(source['key'])
        if previous and previous['version'] == source['version']:
            raise ValueError('SOURCE_VERSION_AMBIGUOUS')
        if not previous or previous['version'] < source['version']:
            latest[source['key']] = source
    # Preserve dispatch's existing semantics as reference, then add explicit
    # source-ID, directory and parent-coverage work instead of omitting regions.
    dispatch = discovery_plan(registry, mode=mode)
    jobs, regions = [], []
    for region in sorted(registry['regions'], key=lambda r: r['key']):
        if region['type'] not in ('STATE', 'CITY', 'COUNTY'):
            continue
        ancestor_ids, parent = [], region.get('parentId')
        while parent is not None:
            if parent in ancestor_ids or parent == region['id'] or parent not in by_region:
                raise ValueError('REGION_PARENT_INVALID')
            ancestor_ids.append(parent)
            parent = by_region[parent].get('parentId')
        candidates = {}
        for route in registry['routes']:
            if route.get('purpose') not in ('DISCOVER', 'DIRECTORY'):
                continue
            if route.get('sourceId') not in by_source or route.get('regionId') not in by_region:
                raise ValueError('SOURCE_ROUTE_INVALID')
            inherited = route['regionId'] != region['id']
            if inherited and (route['regionId'] not in ancestor_ids or by_region[route['regionId']]['type'] != 'STATE'):
                continue
            routed = by_source[route['sourceId']]
            # Prefer direct, latest routed source and DISCOVER for each key.
            rank = (not inherited, routed['version'], route['purpose'] == 'DISCOVER')
            if routed['key'] not in candidates or rank > candidates[routed['key']][0]:
                candidates[routed['key']] = (rank, route, routed)
        current_jobs = []
        for key, (_, route, routed) in sorted(candidates.items()):
            source = latest[key]
            inherited = route['regionId'] != region['id']
            reasons = []
            config = source.get('configuration') or {}
            # Persisted, reviewed source facts must outlive a one-off sidecar.
            # A new scrape/check time never refreshes the application date.
            if config.get('freshnessOutcome') == 'STALE_NOT_RECENT_COVERAGE':
                try:
                    latest_application = date.fromisoformat(config['latestAppliedDate'])
                    if latest_application < since:
                        reasons.append('STALE_APPLICATION_SOURCE')
                except (KeyError, TypeError, ValueError):
                    reasons.append('SOURCE_FRESHNESS_FACT_INVALID')
            endpoint = source.get('endpoint')
            origin = (urlsplit(endpoint).scheme + '://' + urlsplit(endpoint).netloc) if isinstance(endpoint, str) else None
            proofs = [x for x in observations.get('sources', []) if x.get('sourceId') == source['id'] and x.get('sourceKey') == key and x.get('sourceVersion') == source['version']]
            if any(type(x.get('status')) is int and x['status'] >= 500 for x in proofs):
                reasons.append('SOURCE_READ_UNAVAILABLE')
            if config.get('httpStatus') in DENIED or any(x.get('status') in DENIED for x in proofs):
                reasons.append('SOURCE_ACCESS_DENIED')
            if origin and any(x.get('origin') == origin and x.get('status') in DENIED for x in observations.get('origins', [])):
                reasons.append('ORIGIN_ACCESS_DENIED')
            for proof in proofs:
                if proof.get('applicationDateVerified') is True and proof.get('latestApplicationDate'):
                    if date.fromisoformat(proof['latestApplicationDate']) < since:
                        reasons.append('STALE_APPLICATION_SOURCE')
            if inherited:
                covered = route.get('coverageRegionKeys', [])
                reasons.append('PARENT_SCAN_REQUIRED' if region['key'] in covered else 'PARENT_COVERAGE_UNVERIFIED')
            if source['id'] != routed['id']:
                reasons.append('SOURCE_REGISTRY_LATEST_ROUTE_REQUIRED')
            if route['purpose'] != 'DISCOVER':
                reasons.append('DISCOVERY_ROUTE_REQUIRED')
            if source.get('kind') == 'ISSUED_PERMIT':
                reasons.append('ISSUED_ONLY_SOURCE')
            elif source.get('kind') != 'APPLICATION':
                reasons.append('APPLICATION_RECORD_SOURCE_NOT_CONFIGURED')
            else:
                try:
                    selected = registered_source(registry, region_key=by_region[route['regionId']]['key'], source_key=key)
                    _recipe(selected, mode)
                    if config.get('candidateRule') not in RULES:
                        raise ScanError('QUALIFICATION_RULE_NOT_CONFIGURED')
                except ScanError as error:
                    reasons.append(str(error))
            reasons = list(dict.fromkeys(reasons))
            job = {
                'regionKey': region['key'], 'regionType': region['type'],
                'sourceId': source['id'], 'sourceKey': key, 'sourceVersion': source['version'],
                'routedSourceId': routed['id'], 'routedSourceVersion': routed['version'],
                'routeRegionKey': by_region[route['regionId']]['key'], 'routePurpose': route['purpose'],
                'inheritedFromParent': inherited, 'origin': origin,
                'kind': source.get('kind'), 'publicationStage': source.get('publicationStage'),
                'platform': (config.get('scanRecipe') or {}).get('platform') or source.get('platform') or config.get('provider_platform'),
                'reasons': reasons, 'action': _action(reasons), 'executable': not reasons,
                'contactsAndDetails': 'SEPARATE_PRIMARY_DOCUMENT_QUEUE_REQUIRED',
                'signMatch': 'SEPARATE_SAME_SITE_UNIT_SCOPE_REQUIRED',
            }
            current_jobs.append(job)
        if not current_jobs:
            current_jobs = [{'regionKey': region['key'], 'regionType': region['type'], 'sourceId': None,
                'sourceKey': None, 'sourceVersion': None, 'reasons': ['NO_SOURCE_ROUTE'],
                'action': 'FIND_APPLICATION_SOURCE', 'executable': False}]
        for job in current_jobs:
            job['jobKey'] = _hash([region['key'], job.get('sourceId'), job.get('sourceVersion'), job['action']])
        jobs.extend(current_jobs)
        regions.append({'regionKey': region['key'], 'regionType': region['type'],
            'jobKeys': [j['jobKey'] for j in current_jobs], 'scanReady': any(j['executable'] for j in current_jobs)})
    jobs.sort(key=lambda j: (not j['executable'], j['action'], j['regionKey'], j.get('sourceKey') or ''))
    return {'version': 1, 'mode': mode, 'registryHash': _hash(registry), 'observationsHash': _hash(observations),
        'registryCapturedAt': registry.get('capturedAt'), 'projectRef': registry.get('projectRef'),
        'window': {'since': since.isoformat(), 'throughExclusive': through.isoformat()},
        'regions': regions, 'jobs': jobs, 'actionCounts': dict(Counter(j['action'] for j in jobs)),
        'regionTypeCounts': dict(Counter(r['regionType'] for r in regions)),
        'executableJobs': sum(j['executable'] for j in jobs),
        'allRegionsRunnable': bool(regions) and all(r['scanReady'] for r in regions),
        'dispatchReadyTargets': dispatch['readyTargets'],
        'cloudWrites': 0, 'contactsPublished': 0, 'checkpointsAdvanced': 0}


def execute_queue(registry, queue, *, execute, max_sources=1, only_job=None):
    registry = _unwrap(registry)
    if queue.get('registryHash') != _hash(registry):
        raise ValueError('CITY_QUEUE_REGISTRY_CHANGED')
    if type(max_sources) is not int or not 1 <= max_sources <= 101:
        raise ValueError('CITY_QUEUE_EXECUTION_BUDGET_INVALID')
    selected = [j for j in queue['jobs'] if j['executable'] and (only_job is None or j['jobKey'] == only_job)][:max_sources]
    if only_job and not selected:
        raise ValueError('CITY_QUEUE_JOB_NOT_EXECUTABLE')
    reads, stopped_origins = [], set()
    for job in selected:
        if job['origin'] in stopped_origins:
            reads.append({'jobKey': job['jobKey'], 'outcome': 'NOT_RUN', 'reason': 'ORIGIN_STOPPED'})
            continue
        source = registered_source(registry, region_key=job['routeRegionKey'], source_key=job['sourceKey'])
        if source['id'] != job['sourceId'] or source['version'] != job['sourceVersion']:
            raise ValueError('CITY_QUEUE_SOURCE_VERSION_CHANGED')
        result = execute(source=deepcopy(source), region_key=job['regionKey'], since=date.fromisoformat(queue['window']['since']),
                         through=date.fromisoformat(queue['window']['throughExclusive']), mode=queue['mode'])
        if not isinstance(result, dict) or result.get('outcome') not in ('COMPLETE', 'PARTIAL_BUDGET', 'STOPPED', 'NOT_RUN'):
            raise ValueError('CITY_QUEUE_EXECUTOR_RESULT_INVALID')
        # Only aggregate evidence leaves the private runtime. No raw records,
        # names, phones, emails or candidate facts enter the public report.
        row = {k: result[k] for k in ('outcome', 'reason', 'allPagesComplete', 'requests') if k in result}
        if result['outcome'] in ('COMPLETE', 'PARTIAL_BUDGET'):
            for key in ('recordCount', 'candidateCount'):
                if key in result:
                    if type(result[key]) is not int or result[key] < 0:
                        raise ValueError('CITY_QUEUE_EXECUTOR_COUNT_INVALID')
                    row[key] = result[key]
        if result['outcome'] == 'STOPPED':
            stopped_origins.add(job['origin'])
        reads.append({'jobKey': job['jobKey'], 'regionKey': job['regionKey'], 'sourceId': source['id'],
            'sourceKey': source['key'], 'sourceVersion': source['version'], **row})
    return {'registryHash': queue['registryHash'], 'reads': reads, 'cloudWrites': 0,
        'sourcesActivated': 0, 'checkpointsAdvanced': 0,
        'allRegionsRunnable': queue['allRegionsRunnable'] and len(reads) == queue['executableJobs'] and all(r['outcome'] == 'COMPLETE' for r in reads)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', required=True, type=Path)
    parser.add_argument('--observations', type=Path)
    parser.add_argument('--queue', required=True, type=Path)
    parser.add_argument('--since', required=True, type=date.fromisoformat)
    parser.add_argument('--through', required=True, type=date.fromisoformat)
    parser.add_argument('--mode', choices=['ACTIVE', 'REVIEW'], default='REVIEW')
    parser.add_argument('--execute', action='store_true')
    parser.add_argument('--raw-directory', type=Path)
    parser.add_argument('--report', type=Path)
    parser.add_argument('--only-job')
    parser.add_argument('--max-sources', type=int, default=1)
    parser.add_argument('--max-requests', type=int, default=8, help='Total HTTP request budget across selected sources')
    args = parser.parse_args()
    registry = _unwrap(json.loads(args.registry.read_text()))
    observations = json.loads(args.observations.read_text()) if args.observations else {}
    planned = build_queue(registry, since=args.since, through=args.through, observations=observations, mode=args.mode)
    if args.queue.exists():
        if args.execute:
            saved = json.loads(args.queue.read_text())
            if saved != planned:
                raise ValueError('CITY_QUEUE_INPUTS_CHANGED_REPLAN_REQUIRED')
        else:
            raise ValueError('CITY_QUEUE_OUTPUT_EXISTS_USE_NEW_PATH')
    else:
        args.queue.write_text(json.dumps(planned, indent=2) + '\n')
    if args.execute:
        if args.raw_directory is None or args.report is None or not 2 <= args.max_requests <= 8:
            raise ValueError('CITY_QUEUE_EXPLICIT_PRIVATE_RUNTIME_REQUIRED')
        if args.raw_directory.exists() or args.report.exists():
            raise ValueError('CITY_QUEUE_RUN_OUTPUT_EXISTS')
        # Import networking and reviewers only for an explicit execution.
        from run_discovery import PublicReadTransport, REVIEWERS
        from fixed_source_scan import scan_source
        args.raw_directory.mkdir(mode=0o700, parents=True)
        used = 0
        def read_source(*, source, region_key, since, through, mode):
            nonlocal used
            remaining = args.max_requests - used
            if remaining < 2:
                return {'outcome': 'NOT_RUN', 'reason': 'TOTAL_REQUEST_BUDGET'}
            path = args.raw_directory / sha256(f'{region_key}:{source["id"]}:{source["version"]}'.encode()).hexdigest()[:24]
            transport = PublicReadTransport(path, request_limit=remaining)
            try:
                transport.prepare(source['endpoint'])
                recipe = source['configuration']['scanRecipe']
                scan = scan_source(source, region_key=region_key, since=since, through=through,
                    read=transport.read, capture=transport.capture, mode=mode, page_size=100,
                    max_pages=min(recipe.get('maxPages', 5), remaining - transport.requests))
                classifier = REVIEWERS[source['configuration']['candidateRule']]
                candidates = [{'recordId': row[recipe['idField']], 'facts': facts}
                    for row in scan['records'] if (facts := classifier(row, since, through)) is not None]
                # Preserve the same PRIVATE derived artifact as run_discovery;
                # aggregate counts alone cannot feed reviewed archive replay.
                with os.fdopen(os.open(path / 'candidate-facts.json',
                        os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
                    json.dump(candidates, handle)
                    handle.flush(); os.fsync(handle.fileno())
                return {k: scan[k] for k in ('outcome', 'recordCount', 'allPagesComplete')} | {'candidateCount': len(candidates), 'requests': transport.requests}
            except Exception as error:
                return {'outcome': 'STOPPED', 'reason': str(error) if isinstance(error, ScanError) else type(error).__name__, 'requests': transport.requests}
            finally:
                used += transport.requests
        result = execute_queue(registry, planned, execute=read_source, max_sources=args.max_sources, only_job=args.only_job)
        args.report.write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps({'reads': result['reads'], 'requests': used, 'allRegionsRunnable': result['allRegionsRunnable']}))
    else:
        print(json.dumps({k: planned[k] for k in ('regionTypeCounts', 'actionCounts', 'executableJobs', 'allRegionsRunnable')}))


if __name__ == '__main__':
    main()
