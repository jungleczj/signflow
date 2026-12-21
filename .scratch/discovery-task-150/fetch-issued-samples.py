"""Whitelisted public fields from registered sources, never owner/contact fields.

Issued construction can still be an active renovation; issuance is not opening,
sign installation, or supplier selection. Samples remain unqualified research.
"""
from pathlib import Path
import datetime as dt
import hashlib
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT = Path(__file__).resolve().parents[2]
KEY = sys.argv[1]
assert KEY in ('la', 'chicago')
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-three-issued-review' / KEY
OUT.mkdir(mode=0o700, exist_ok=True)
configs = {
 'la': {'host': 'data.lacity.org', 'dataset': 'pi9x-tg5x', 'date': 'submitted_date', 'scope': 'work_desc',
        'fields': 'permit_nbr,primary_address,zip_code,permit_group,permit_type,permit_sub_type,use_code,use_desc,submitted_date,issue_date,cofo_date,status_desc,work_desc,lat,lon'},
 'chicago': {'host': 'data.cityofchicago.org', 'dataset': 'ydr8-5enu', 'date': 'application_start_date', 'scope': 'work_description',
             'fields': 'id,permit_,permit_status,permit_milestone,permit_type,application_start_date,issue_date,street_number,street_direction,street_name,work_type,work_description,latitude,longitude'},
}
c = configs[KEY]
robot_path = ROOT / 'private/discovery-contact-review-20261205/task150-source-probe' / ('robots-' + c['host'] + '.response')
parser = urllib.robotparser.RobotFileParser()
parser.parse(robot_path.read_text().splitlines())
date = c['date'] + " >= '2026-11-07T00:00:00' AND " + c['date'] + " < '2026-12-07T00:00:00'"
shop = '(' + ' OR '.join('upper(' + c['scope'] + ") like '%" + term + "%'" for term in ['RESTAURANT', 'RETAIL', 'STOREFRONT', 'COFFEE', 'CAFE', 'BAKERY', 'SALON', 'DELICATESSEN']) + ')'
manifest = OUT / 'requests.json'
ctx = ssl.create_default_context(cafile=certifi.where())
for name, params in [
 ('storefront-count', {'$select': 'count(*) as records', '$where': date + ' AND ' + shop, '$limit': '1'}),
 ('storefront-rows', {'$select': c['fields'], '$where': date + ' AND ' + shop, '$order': c['date'] + ' DESC', '$limit': '100'}),
]:
 entries = json.loads(manifest.read_text()) if manifest.exists() else []
 if any(e['name'] == name for e in entries): continue
 if any(e.get('status') in (401, 403, 429) for e in entries): break
 assert len(entries) < 2
 url = 'https://' + c['host'] + '/resource/' + c['dataset'] + '.json?' + urllib.parse.urlencode(params)
 assert parser.can_fetch('SignFlow-public-source-review', url)
 time.sleep(1.1)
 entry = {'name': name, 'url': url, 'observedAt': dt.datetime.now(dt.timezone.utc).isoformat()}
 body = b''
 try:
  req = urllib.request.Request(url, headers={'User-Agent': 'SignFlow-public-source-review/1.0', 'Accept': 'application/json'})
  with urllib.request.urlopen(req, context=ctx, timeout=25) as response:
   entry['status'] = response.status
   body = response.read(5_000_001)
 except urllib.error.HTTPError as error:
  entry['status'] = error.code
  body = error.read(500001)
 except Exception as error:
  entry['errorType'] = type(error).__name__
 if body:
  path = OUT / (name + '.response')
  with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as file: file.write(body)
  entry.update({'path': str(path.relative_to(ROOT)), 'rawHash': 'sha256:' + hashlib.sha256(body).hexdigest(), 'bytes': len(body)})
 entries.append(entry)
 if not manifest.exists(): os.close(os.open(manifest, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
 manifest.write_text(json.dumps(entries, indent=2))
 count = None
 if entry.get('status') == 200:
  result = json.loads(body)
  count = result[0].get('records') if name.endswith('count') and result else len(result)
 print(json.dumps({'source': KEY, 'name': name, 'status': entry.get('status'), 'count': count, 'errorType': entry.get('errorType')}), flush=True)
