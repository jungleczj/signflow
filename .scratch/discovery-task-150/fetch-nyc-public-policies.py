"""Bounded policy evidence; no business data, no access-control bypass."""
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
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-policy'
OUT.mkdir(mode=0o700, exist_ok=True)
MAN = OUT / 'requests.json'
ctx = ssl.create_default_context(cafile=certifi.where())
rules = {}
requests = [
 ('robots-nyc', 'https://www.nyc.gov/robots.txt'),
 ('robots-open-data-manual', 'https://cityofnewyork.github.io/robots.txt'),
 ('city-terms', 'https://www.nyc.gov/main/terms-of-use'),
 ('city-privacy', 'https://www.nyc.gov/main/nyc-gov-privacy-policy'),
 ('open-data-public-policy', 'https://cityofnewyork.github.io/opendatatsm/publicpolicies.html'),
 ('dob-official-dataset-directory', 'https://www.nyc.gov/site/buildings/dob/building-applications-permits.page'),
]
for name, url in requests:
 entries = json.loads(MAN.read_text()) if MAN.exists() else []
 origin = urllib.parse.urlsplit(url).netloc
 old = next((row for row in entries if row['name'] == name), None)
 if old:
  body = (ROOT / old['path']).read_bytes() if old.get('path') else b''
  status = old.get('status')
 else:
  assert len(entries) < 6
  if name.startswith('robots-') is False:
   if origin not in rules or not rules[origin].can_fetch('SignFlow-public-source-review', url):
    print(json.dumps({'name': name, 'outcome': 'NOT_RUN_ROBOTS_UNAVAILABLE_OR_DENIED'})); continue
  if any(row.get('status') in (401,403,429) and urllib.parse.urlsplit(row['url']).netloc == origin for row in entries): continue
  time.sleep(1.1)
  entry = {'name': name, 'url': url, 'observedAt': dt.datetime.now(dt.timezone.utc).isoformat()}
  body = b''; status = None
  try:
   req = urllib.request.Request(url, headers={'User-Agent':'SignFlow-public-source-review/1.0'})
   with urllib.request.urlopen(req, context=ctx, timeout=25) as response:
    status=response.status;entry['finalUrl']=response.url;body=response.read(1_000_001)
  except urllib.error.HTTPError as error:
   status=error.code;body=error.read(100001)
  except Exception as error:entry['errorType']=type(error).__name__
  entry.update({'status':status,'bytes':len(body)})
  if body:
   path=OUT/(name+'.response')
   with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as file:file.write(body)
   entry.update({'path':str(path.relative_to(ROOT)),'rawHash':'sha256:'+hashlib.sha256(body).hexdigest()})
  entries.append(entry)
  if not MAN.exists():os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
  MAN.write_text(json.dumps(entries,indent=2))
  print(json.dumps({'name':name,'status':status,'bytes':len(body),'errorType':entry.get('errorType')}),flush=True)
 if name.startswith('robots-') and status in (200,404):
  parser=urllib.robotparser.RobotFileParser()
  parser.parse(body.decode(errors='replace').splitlines() if status==200 else ['User-agent: *','Disallow:'])
  rules[origin]=parser
