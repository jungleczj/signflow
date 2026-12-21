"""Bounded anonymous NYC continuation; fixed published endpoints, saved bytes.

Raw descriptions may contain personal details: ignored 0600 files, counts only.
No cloud writes, outreach, owner/applicant field selection or access bypass.
"""
from pathlib import Path
import datetime as dt
import hashlib
import json
import os
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-source-review-v2'
BASE.mkdir(mode=0o700, exist_ok=True)
MANIFEST = BASE / 'requests.json'
CTX = ssl.create_default_context(cafile=certifi.where())
DATA = 'https://data.cityofnewyork.us'
MAX = 16


def private_write(path, body):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as file:
        file.write(body)


def fetch(name, url, limit=100):
    entries = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
    previous = next((e for e in entries if e['name'] == name), None)
    if previous:
        if previous.get('status') != 200:
            return None
        body = (ROOT / previous['path']).read_bytes()
        assert previous['rawHash'] == 'sha256:' + hashlib.sha256(body).hexdigest()
        return body
    assert len(entries) < MAX and limit <= 100
    origin = urllib.parse.urlsplit(url).netloc
    assert origin in ('data.cityofnewyork.us', 'www.nyc.gov', 'cityofnewyork.github.io')
    if any(urllib.parse.urlsplit(e['url']).netloc == origin and e.get('status') in (401, 403, 429) for e in entries):
        raise RuntimeError('SOURCE_ACCESS_BLOCKED_NO_RETRY')
    if origin == 'data.cityofnewyork.us':
        raw = (ROOT / 'private/discovery-contact-review-20261205/task150-source-probe/robots-data.cityofnewyork.us.response').read_text()
        parser = urllib.robotparser.RobotFileParser()
        parser.parse(raw.splitlines())
        assert parser.can_fetch('SignFlow-public-source-review', url)
    time.sleep(1.1)
    entry = {'name': name, 'url': url, 'observedAt': dt.datetime.now(dt.timezone.utc).isoformat(), 'maxRows': limit}
    body = b''
    try:
        request = urllib.request.Request(url, headers={'User-Agent': 'SignFlow-public-source-review/1.0', 'Accept': 'application/json,text/html'})
        with urllib.request.urlopen(request, context=CTX, timeout=25) as response:
            entry['status'] = response.status
            entry['finalUrl'] = response.url
            body = response.read(5_000_001)
    except urllib.error.HTTPError as error:
        entry['status'] = error.code
        body = error.read(500001)
    except Exception as error:
        entry['errorType'] = type(error).__name__
    entry['bytes'] = len(body)
    if body:
        path = BASE / (name + '.response')
        private_write(path, body)
        entry['path'] = str(path.relative_to(ROOT))
        entry['rawHash'] = 'sha256:' + hashlib.sha256(body).hexdigest()
    entries.append(entry)
    # Manifest is mutable progress; original response files never overwritten.
    if MANIFEST.exists():
        MANIFEST.write_text(json.dumps(entries, indent=2))
    else:
        private_write(MANIFEST, json.dumps(entries, indent=2).encode())
    print(json.dumps({'name': name, 'status': entry.get('status'), 'bytes': len(body), 'errorType': entry.get('errorType')}), flush=True)
    return body if entry.get('status') == 200 else None


def soda(name, dataset, params):
    return fetch(name, DATA + '/resource/' + dataset + '.json?' + urllib.parse.urlencode(params), int(params.get('$limit', 100)))


if __name__ == '__main__':
    date = "filing_date >= '2026-11-07T00:00:00' AND filing_date < '2026-12-07T00:00:00'"
    shop = '(' + ' OR '.join("upper(job_description) like '%" + word + "%'" for word in ['RESTAURANT', 'RETAIL', 'STOREFRONT', 'COFFEE', 'CAFE', 'BAKERY', 'SALON', 'DELI']) + ')'
    where = date + ' AND ' + shop + " AND general_construction_work_type_ = 'YES' AND job_filing_number like '%-I1' AND job_type in ('Alteration','Alteration CO') AND first_permit_date IS NULL"
    select = 'job_filing_number,filing_status,house_no,street_name,borough,work_on_floor,apt_condo_no_s,filing_date,first_permit_date,approved_date,signoff_date,sign,job_type,job_description,general_construction_work_type_,latitude,longitude,postcode,bin,block,lot'
    soda('initial-gc-cohort-count', 'w9ak-ipjd', {'$select': 'count(*) as records', '$where': where, '$limit': '1'})
    soda('initial-gc-cohort-rows', 'w9ak-ipjd', {'$select': select, '$where': where, '$order': 'filing_date DESC,job_filing_number', '$limit': '100'})
    fetch('sign-filings-metadata', DATA + '/api/views/nyis-y4yr.json')
    fetch('legacy-job-filings-metadata', DATA + '/api/views/ic3t-wcy2.json')
