"""Read the registered Missoula guide after fresh robots; no permit queries."""
from pathlib import Path
from urllib.parse import urljoin
import argparse,json,sys,os,time,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
from primary_application_fields import Document
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--registry',type=Path,required=True)
parser.add_argument('--directory',type=Path,required=True)
parser.add_argument('--review',action='store_true')
args=parser.parse_args()
assert args.review,'EXPLICIT_REVIEW_REQUIRED'
D=args.directory;registry=args.registry
raw=registry.read_bytes();reg=json.loads(raw)['rows'][0]['registry']
s=max((s for s in reg['sources'] if s['key']=='us-mt-missoula-citizen-portal'),key=lambda s:s['version'])
assert reg['projectRef']=='cqgahycxekkmjgowwldo' and s['id']==60 and s['version']==1 and s['status']=='VERIFIED' and s['permission']=='REVIEW_REQUIRED'
assert s['url']=='https://www.missoula.gov/2942/Permit-Processes-and-Policies'
os.umask(0o077);t=PublicReadTransport(D,request_limit=14)
try:
 t.prepare(s['url'])
 rb=t.manifest[0];robot=(D/rb['rawFile']).read_bytes()
 if rb['status']==200 and not re.search(rb'user-agent\s*:',robot,re.I):raise ScanError('ROBOTS_BODY_REVIEW')
 delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
 if delay>60 or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
 if delay:time.sleep(delay)
 r=t.read_html(s['url']);t.capture(dict(r,url=s['url'],kind='REGISTERED_PUBLIC_GUIDE',sourceId=s['id'],sourceVersion=s['version']))
 if r['status']!=200:raise ScanError('GUIDE_HTTP_STOP')
 doc=Document(r['body']).root
 links=[dict(label=n.text(),url=urljoin(s['url'],n.attrs['href'])) for n in doc.walk() if n.tag=='a' and n.attrs.get('href') and re.search(r'permit|portal|report|appli|plan|data|record',n.text(),re.I) and not n.attrs['href'].startswith('javascript:')]
 print(json.dumps(dict(outcome='GUIDE_READ',sourceId=s['id'],sourceVersion=s['version'],registryHash=_hash(raw),requests=t.requests,
  rawHash=_hash(r['body']),publicLinks=links,cloudWrites=0,recordCount=None,contactCount=None),ensure_ascii=False))
except Exception as e:
 print(json.dumps(dict(outcome='UNAVAILABLE_NOT_ZERO',errorClass=type(e).__name__,reason=str(e) if isinstance(e,ScanError) else None,
  requests=t.requests,http=[dict(status=i['status'],bytes=i['bytes']) for i in t.manifest],cloudWrites=0,recordCount=None,contactCount=None)))
 raise SystemExit(2) from None
