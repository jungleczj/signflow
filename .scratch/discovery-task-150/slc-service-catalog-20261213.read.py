"""Inspect published services to locate a current version, without guessing record APIs."""
from pathlib import Path
from urllib.parse import urlsplit
import sys,os,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
t=PublicReadTransport(d/'slc-service-catalog',request_limit=3)
urls=['https://maps.slc.gov/server/rest/services/Accela?f=pjson',
 'https://maps.slc.gov/server/rest/services?f=pjson']
os.umask(0o077)
t.prepare(urls[0])
for url in urls:
 r=t.read(url);t.capture(dict(r,url=url,kind='SERVICE_CATALOG'))
 if r['status']!=200:raise SystemExit('HTTP_STOP')
 x=json.loads(r['body'])
 if x.get('error'):raise SystemExit('SERVICE_ERROR')
 print(json.dumps(dict(url=url,folders=x.get('folders'),services=x.get('services')),indent=2))
