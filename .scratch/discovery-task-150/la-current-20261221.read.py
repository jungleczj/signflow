"""Re-run the city's registered application recipe and record observed freshness."""
import argparse
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))

from fixed_source_scan import registered_source
from run_discovery import run_registry
from source_dispatch import discovery_plan

REGION = 'US:CA:CITY:LOS_ANGELES'
SOURCE = 'us-ca-los-angeles-submitted-building'
BUDGET = 8


def digest(body):
    return 'sha256:' + sha256(body).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', required=True, type=Path)
    parser.add_argument('--registry-hash', required=True)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--since', required=True, type=date.fromisoformat)
    parser.add_argument('--through', required=True, type=date.fromisoformat)
    args = parser.parse_args()
    raw_registry = args.registry.read_bytes()
    if digest(raw_registry) != args.registry_hash:
        raise SystemExit('REGISTRY_HASH_MISMATCH')
    registry = json.loads(raw_registry)['rows'][0]['registry']
    captured_at = datetime.fromisoformat(registry['capturedAt'])
    now = datetime.now(timezone.utc)
    if (registry.get('projectRef') != 'cqgahycxekkmjgowwldo' or
            not timedelta(0) <= now - captured_at <= timedelta(hours=24) or
            args.through - args.since != timedelta(days=30)):
        raise SystemExit('REGISTRY_OR_WINDOW_MISMATCH')
    source = registered_source(registry, region_key=REGION, source_key=SOURCE)
    ready = [target for region in discovery_plan(registry, region_key=REGION, mode='REVIEW')['regions']
             for target in region['targets'] if target['outcome'] == 'READY_TO_READ']
    recipe = source['configuration']['scanRecipe']
    if (len(ready) != 1 or ready[0]['sourceKey'] != SOURCE or
            source['endpoint'] != 'https://data.lacity.org/resource/gwh9-jnip.json' or
            recipe['dateField'] != 'submitted_date' or
            'refresh_time' not in recipe['select'] or recipe.get('maxPages', 5) + 1 > BUDGET):
        raise SystemExit('LA_SOURCE_OR_BUDGET_MISMATCH')

    os.umask(0o077)
    args.output.mkdir(mode=0o700, parents=True, exist_ok=False)
    result = run_registry(registry, raw_directory=args.output, since=args.since, through=args.through,
                          region_key=REGION, mode='REVIEW', concurrency=1)
    (args.output / 'run.private.json').write_text(json.dumps(result, indent=2))
    read, = result['reads']
    directory = args.output / sha256(f'{REGION}:{SOURCE}:{source["version"]}'.encode()).hexdigest()[:24]
    manifest_path = directory / 'manifest.json'
    manifest_bytes = manifest_path.read_bytes() if manifest_path.exists() else None
    manifest = json.loads(manifest_bytes) if manifest_bytes else []
    rows = []
    for response in manifest:
        body = (directory / response['rawFile']).read_bytes()
        if response['rawHash'] != digest(body):
            raise SystemExit('CAPTURE_HASH_MISMATCH')
        if response.get('page') and response['status'] == 200:
            payload = json.loads(body)
            if isinstance(payload, list):
                rows.extend(payload)
    observed_application_days = sorted({value[:10] for row in rows
                                        if isinstance(value := row.get('submitted_date'), str)})
    refresh_values = sorted({value for row in rows if isinstance(value := row.get('refresh_time'), str)})
    maximum_refresh_day = date.fromisoformat(refresh_values[-1][:10]) if refresh_values else None
    facts = directory / 'candidate-facts.json'
    summary = {
        'registryHash': args.registry_hash,
        'registryCapturedAt': registry['capturedAt'],
        'sourceId': source['id'], 'sourceVersion': source['version'], 'sourceKey': SOURCE,
        'configurationHash': source['configurationHash'], 'regionKey': REGION,
        'since': args.since.isoformat(), 'throughExclusive': args.through.isoformat(),
        'outcome': read['outcome'], 'reason': read.get('reason'), 'requests': read['requests'],
        'requestBudget': BUDGET, 'httpStatuses': [item['status'] for item in manifest],
        'allPagesComplete': read.get('allPagesComplete', False),
        'recordCount': read.get('recordCount'), 'candidateCount': read.get('candidateCount'),
        'submittedDateObservedFrom': observed_application_days[0] if observed_application_days else None,
        'submittedDateObservedThrough': observed_application_days[-1] if observed_application_days else None,
        'refreshTimeObservedFrom': refresh_values[0] if refresh_values else None,
        'refreshTimeObservedThrough': refresh_values[-1] if refresh_values else None,
        'distinctRefreshTimeValues': len(refresh_values),
        'observedRefreshLagDays': (now.date() - maximum_refresh_day).days if maximum_refresh_day else None,
        'catalogUpdatedThrough': source['configuration']['sourceUpdatedThrough'],
        'manifestHash': digest(manifest_bytes) if manifest_bytes else None,
        'candidateFactsHash': digest(facts.read_bytes()) if facts.exists() else None,
        'cloudWrites': 0, 'sourcesActivated': 0, 'checkpointsAdvanced': 0,
    }
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
