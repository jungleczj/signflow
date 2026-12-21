"""Replay current regional captures and prepare only unarchived, site-bound candidates."""
from datetime import date
from pathlib import Path
import argparse
import json
import os
import sys
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import build_packet, _hash, _json_bytes
from discovery_archive_sql import build_archive_plan, render_discovery_archive_sql
from fixed_source_scan import scan_source
from run_discovery import REVIEWERS

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry = json.loads((D / 'registered-current-1221.private.json').read_bytes())['rows'][0]['registry']
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--preflight', type=Path)
parser.add_argument('--nyc-preflight', type=Path)
args = parser.parse_args()
prior = json.loads((D / 'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']['leads']

def save(name, data):
    file = D / name
    if file.exists():
        assert file.read_bytes() == data
    else:
        with os.fdopen(os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
            handle.write(data)

summaries = []
for folder, source_id, region in (
    ('austin-current-20261221', 330, 'US:TX:CITY:AUSTIN'),
    ('seattle-current-20261221', 350, 'US:WA:CITY:SEATTLE'),
    ('la-current-20261221', 332, 'US:CA:CITY:LOS_ANGELES'),
    ('nyc-current-20261221', 345, 'US:NY:CITY:NEW_YORK_CITY'),
    ('fargo-current-20261221', 338, 'US:ND:CITY:FARGO'),
):
    root = D.parent if source_id == 350 else D
    path, = (root / folder).glob('*/manifest.json')
    source = next(s for s in registry['sources'] if s['id'] == source_id)
    existing = {i['parent']['source_record_id'] for i in prior if i['parentSourceKey'] == source['key']}
    if source_id == 338:
        robot, response = json.loads(path.read_bytes())
        assert robot['kind'] == 'ROBOTS' and robot['status'] in (200,404) and response['status'] == 200
        body_files = [(path.parent / meta['rawFile']).read_bytes() for meta in (robot, response)]
        assert all(_hash(body) == meta['rawHash'] and len(body) == meta['bytes']
                   for meta,body in zip((robot,response),body_files))
        assert all((path.parent / meta['rawFile']).stat().st_mode & 0o077 == 0 for meta in (robot,response))
        policy = RobotFileParser()
        policy.parse(body_files[0].decode().splitlines() if robot['status'] == 200 else [])
        assert policy.can_fetch('SignFlow-public-source-review',source['endpoint'])
        assert response['url'] == source['endpoint'] and response['sourceVersion'] == source['version']
        captured = []
        first,last = date(2026,11,22),date(2026,12,22)
        scan = scan_source(source,region_key=region,since=first,through=last,mode='REVIEW',
                           read=lambda url: dict(response,body=body_files[1]),capture=captured.append)
        assert len(captured) == 1 and captured[0]['rawHash'] == response['rawHash'] and scan['allPagesComplete']
        review = REVIEWERS[source['configuration']['candidateRule']]
        key = source['configuration']['scanRecipe']['idField']
        facts = [dict(recordId=row[key],facts=result) for row in scan['records'] if (result := review(row,first,last))]
        assert facts == json.loads((path.parent / 'candidate-facts.json').read_bytes())
        new = [item for item in facts if item['recordId'] not in existing]
        summaries.append(dict(region=region, sourceId=source_id, requests=2, records=scan['recordCount'],
            candidates=len(facts),absentInPriorSnapshot=len(new),dates=sorted(i['facts']['appliedOn'] for i in new),
            manifestHash=_hash(path.read_bytes()), scope='PUBLISHED_REPORT_ONLY'))
        continue
    packet = build_packet(registry, capture_directory=path.parent, region_key=region,
        source_key=source['key'], source_id=source_id, source_version=source['version'],
        manifest_hash=_hash(path.read_bytes()), since=date(2026,11,22), through=date(2026,12,22), mode='REVIEW')
    new = [candidate for candidate in packet['candidates'] if candidate['recordId'] not in existing]
    summary = dict(region=region, sourceId=source_id, requests=len(packet['responses']),
        records=len(packet['records']), candidates=len(packet['candidates']), absentInPriorSnapshot=len(new),
        withSourceAddress=sum(bool(i['address']) for i in new),
        dates=sorted(i['appliedOn'] for i in new), manifestHash=_hash(path.read_bytes()))
    preflight_path = {332: args.preflight, 345: args.nyc_preflight}.get(source_id)
    if preflight_path:
        city = 'la' if source_id == 332 else 'nyc'
        preflight = json.loads(preflight_path.read_bytes())['rows'][0]['scope']
        assert preflight['discoverRouteExists']
        raw = _json_bytes(packet)
        inputs = dict(packet_bytes=raw, expected_packet_hash=_hash(raw), preflight=preflight,
            actor_key=f'system:task150:{city}-current:20261221', idempotency_key=f'task150:{city}-current:20261221:v1')
        plan = build_archive_plan(**inputs)
        expected = (6, 9) if source_id == 332 else (1, 4)
        assert len(plan['items']) == len(new) == expected[0] and len(plan['deferred']) == expected[1]
        assert all(i['identityStatus']=='UNKNOWN' and i['signCheckStatus']=='NOT_CHECKED'
                   and i['contactSearchStatus']=='NOT_RUN' and i['supplierSelection']=='UNKNOWN' for i in plan['items'])
        sql = render_discovery_archive_sql(**inputs).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;").encode()
        save(f'{city}-current-1221.packet.private.json', raw)
        save(f'{city}-current-1221.plan.private.json', _json_bytes(plan))
        save(f'{city}-current-1221.reviewed.sql', sql)
        summary.update(sqlHash=_hash(sql), newItems=len(plan['items']), deferredExisting=len(plan['deferred']),
            checkedAt=preflight['checkedAt'], preflightCounts=preflight['counts'],
            organization=plan['organization'], actor=plan['actorKey'], idempotency=plan['idempotencyKey'])
    summaries.append(summary)
print(json.dumps(dict(regions=summaries, cloudWrites=0), sort_keys=True))
