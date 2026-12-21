"""Read-only recheck of the two approved public research records.

No contact values printed, no paid providers or DB write. Unknown source access
is recorded as unavailable, never a negative sign result.
"""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/recheck-20261206'
PRIVATE.mkdir(exist_ok=True)
spec = importlib.util.spec_from_file_location('source_probe', ROOT / '.scratch/austin-early-storefront-20261205/probe.py')
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)
cohort = json.loads((ROOT / '.scratch/austin-early-storefront-20261205/verified-candidates.json').read_text())


def fetch(url, label):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'SignFlowReadOnlyValidation/1.0'}), timeout=40) as response:
            raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise ValueError('SOURCE_SIZE_LIMIT')
        path = PRIVATE / (label + '.response')
        path.write_bytes(raw)
        os.chmod(path, 0o600)
        return raw
    except Exception:
        return None


def check(c):
    raw = fetch(c['source_url'], 'pr-' + c['project_id'])
    if raw is None:
        return {'recordId': c['project_id'], 'state': 'APPLICATION_SOURCE_UNAVAILABLE'}
    rows = json.loads(raw)
    if len(rows) != 1 or str(rows[0].get('folderrsn')) != c['project_id']:
        return {'recordId': c['project_id'], 'state': 'APPLICATION_IDENTITY_MISMATCH'}
    r = rows[0]
    result = {'recordId': c['project_id'], 'permitNumber': r.get('permit_number'),
              'address': r.get('project_name'), 'appliedOn': r.get('applied_date', '')[:10],
              'sourceStatus': r.get('status_current'),
              'sourceUrl': c['source_url'], 'sourceHash': 'sha256:' + hashlib.sha256(raw).hexdigest(),
              'observedAt': datetime.now(timezone.utc).isoformat(),
              'applicationUnchanged': r.get('applied_date', '')[:10] == c['applied_date'][:10],
              'storefrontUseStillExplicit': bool(re.search(r'\b(?:restaurant|coffee shop)\b', r.get('folder_description', ''), re.I)),
              'supplierSelection': 'UNKNOWN'}
    try:
        signs = probe.check_signs({'project_id': c['project_id'], 'original_address1': r['project_name'], 'applieddate': r['applied_date']}, include_history=True)
        result['signCheck'] = signs
        result['state'] = signs['status']
    except Exception:
        result['state'] = 'SIGN_SOURCE_UNAVAILABLE'
    return result


with ThreadPoolExecutor(max_workers=2) as pool:
    results = list(pool.map(check, cohort['candidates']))
audit = {'checkedAt': datetime.now(timezone.utc).isoformat(), 'mode': 'READ_ONLY',
         'items': results, 'sourceRequests': probe.EVENTS,
         'limitation': 'Negative match is scoped to queried public datasets and publication lag; not confirmation of absent application or supplier-open procurement.'}
(WORK / 'live-source-recheck.json').write_text(json.dumps(audit, indent=2))
print(json.dumps({'checked': len(results), 'states': [r['state'] for r in results],
                  'useStillStorefront': [r.get('storefrontUseStillExplicit') for r in results],
                  'DBWrites': 0, 'outreach': False}))
