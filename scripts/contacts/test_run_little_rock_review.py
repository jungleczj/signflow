"""No network: source scope, full-page review and precise private replay."""
from copy import deepcopy
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
from unittest.mock import patch
import contextlib,io,json,os,subprocess,sys,tempfile,unittest
from discovery_archive_packet import _hash,_json_bytes
from little_rock_application_fields import FIELDS,SOURCE_KEY,SOURCE_URL
from run_little_rock_review import binding,collect,query,replay,main,ENDPOINT,REGION
from run_discovery import ScanError

SINCE=date(2026,11,15);THROUGH=date(2026,12,15)
def row(n=1,**changes):
 r={k:None for k in FIELDS};r.update(OBJECTID=n,PermitNumber=str(n).zfill(9),AppDate='2026-12-04T21:04:26',
  PermitStatus='Open',PropertyAddress='Fictional site',PropertyCity='Little Rock',PropertyState='AR',
  WorkClass='ALT',WorkClassMapped='ALTERATION',PermitType='BLD',PermitDesc='BUILDING PERMIT',
  BldUseDesc='COMMERCIAL',ProjectDesc='Interior tenant improvements for new restaurant.')
 r.update(changes);return r
def metadata():
 return dict(name='Open Permits',type='Feature Layer',capabilities='Map,Query,Data',maxRecordCount=15000,
   advancedQueryCapabilities=dict(supportsPagination=True,supportsOrderBy=True),
   fields=[dict(name=k,type='esriFieldTypeOID' if k=='OBJECTID' else 'esriFieldTypeString') for k in FIELDS])
def registry(now):
 return dict(projectRef='cqgahycxekkmjgowwldo',capturedAt=(now-timedelta(minutes=1)).isoformat(),
  sources=[dict(id=9,key=SOURCE_KEY,version=1,url=SOURCE_URL,endpoint=ENDPOINT,kind='PUBLIC_SEARCH',
    status='VERIFIED',permission='REVIEW_REQUIRED',earlyLeadReady=False)],
  regions=[dict(id=9,key=REGION)],routes=[dict(sourceId=9,regionId=9,purpose='DIRECTORY')])
def features(rows,limited=False):return dict(features=[dict(attributes=r) for r in rows],exceededTransferLimit=limited)
class Reader:
 def __init__(self,pages,meta=None):
  self.data=[meta or metadata(),features([dict(AppDate='2026-12-04T21:04:26',OBJECTID=9999)])]+pages;self.calls=[]
 def __call__(self,url,kind):
  self.calls.append((url,kind));return dict(status=200,body=_json_bytes(self.data.pop(0)),observedAt='2026-12-13T09:00:00+00:00')

class LittleRockReviewCLI(unittest.TestCase):
 def test_latest_registered_source_route_and_explicit_review_required(self):
  now=datetime.now(timezone.utc);r=registry(now);raw=_json_bytes(dict(rows=[dict(registry=r)]))
  self.assertEqual(binding(raw,_hash(raw),True,now)['id'],9)
  with self.assertRaises(ScanError):binding(raw,_hash(raw),False,now)
  for patcher in [lambda r:r['sources'][0].update(permission='PUBLIC_READ'),
   lambda r:r['sources'][0].update(endpoint='https://other.example.gov/query'),
   lambda r:r.update(routes=[]),lambda r:r.update(capturedAt=(now-timedelta(days=2)).isoformat()),
   lambda r:r['sources'].append(dict(r['sources'][0],id=99,version=2,status='PAUSED'))]:
   bad=deepcopy(r);patcher(bad);b=_json_bytes(dict(rows=[dict(registry=bad)]))
   with self.assertRaises(ScanError):binding(b,_hash(b),True,now)
 def test_appdate_string_half_open_query_not_issued_or_updated(self):
  reader=Reader([features([row()])]);r=collect(reader,SINCE,THROUGH)
  q=parse_qs(urlsplit(reader.calls[-1][0]).query)
  self.assertEqual(q['where'],["AppDate >= '2026-11-15T00:00:00' AND AppDate < '2026-12-15T00:00:00'"])
  self.assertNotIn('TIMESTAMP',q['where'][0]);self.assertNotIn('PermitIssueDate',q['where'][0])
  self.assertEqual(r['sourceLatestAppliedDate'],'2026-12-04');self.assertEqual(r['sourceLagDays'],10)
  self.assertEqual(r['reviews'][0]['status'],'QUALIFIED_CANDIDATE')
 def test_pagination_complete_before_cross_page_same_permit_fold(self):
  first=[row(n) for n in range(1,501)];second=[row(501,PermitNumber='000000500')]
  reader=Reader([features(first,True),features(second)])
  result=collect(reader,SINCE,THROUGH)
  self.assertEqual(result['pages'],2);self.assertEqual(len(result['reviews']),500)
  self.assertEqual(result['reviews'][-1]['duplicateCount'],1)
  self.assertEqual(parse_qs(urlsplit(reader.calls[-1][0]).query)['resultOffset'],['500'])
 def test_conflicting_same_number_stays_review(self):
  result=collect(Reader([features([row(),row(2,PermitNumber='000000001',PropertyAddress='Other fictional site')])]),SINCE,THROUGH)
  self.assertEqual(result['reviews'][0]['status'],'NEEDS_REVIEW')
  self.assertEqual(result['reviews'][0]['reason'],'SAME_PERMIT_ORIGINAL_FIELD_CONFLICT')
 def test_invalid_dates_metadata_order_and_incomplete_budget_fail(self):
  for pages in [[features([row(AppDate='2026-12-04T23:00:00Z')])],
    [features([row(AppDate='2026-12-15T00:00:00')])],[features([row(),row()])],
    [features([],True)], [features([row(2),row(1)])]]:
   with self.assertRaises(ScanError):collect(Reader(pages),SINCE,THROUGH)
  bad=metadata();bad['fields'][0]['type']='esriFieldTypeDate'
  with self.assertRaises(ScanError):collect(Reader([features([])],bad),SINCE,THROUGH)
  pages=[features([row(page*500+n) for n in range(1,501)],True) for page in range(6)]
  with self.assertRaisesRegex(ScanError,'PAGE_BUDGET_INCOMPLETE'):collect(Reader(pages),SINCE,THROUGH)
 def capture(self,directory,disallow=False,delay=60):
  robot=b'User-agent: *\nCrawl-delay: 60\n'+(b'Disallow: /server/\n' if disallow else b'Disallow:\n')
  requests=[('https://maps.littlerock.gov/robots.txt','ROBOTS',robot),
   (SOURCE_URL+'?f=pjson','METADATA',_json_bytes(metadata())),
   (query('AppDate IS NOT NULL',latest=True),'LATEST_APPLICATION',_json_bytes(features([dict(AppDate='2026-12-04T21:04:26',OBJECTID=1)]))),
   (query("AppDate >= '2026-11-15T00:00:00' AND AppDate < '2026-12-15T00:00:00'"),'APPLICATIONS',_json_bytes(features([row()])))]
  manifest=[]
  for n,(url,kind,body) in enumerate(requests):
   h=_hash(body);name=h[7:]+'.response';(directory/name).write_bytes(body)
   manifest.append(dict(url=url,kind=kind,status=200,rawHash=h,rawFile=name,bytes=len(body),
    observedAt=(datetime(2026,12,13,tzinfo=timezone.utc)+timedelta(seconds=n*delay)).isoformat()))
  raw=_json_bytes(manifest);(directory/'manifest.json').write_bytes(raw);return _hash(raw)
 def test_replay_requires_exact_queries_hashes_robots_and_crawl_delay(self):
  for disallow,delay in [(True,60),(False,59)]:
   with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp);pin=self.capture(p,disallow,delay)
    with self.assertRaises(ScanError):replay(p,pin)
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);pin=self.capture(p);read,complete=replay(p,pin)
   result=collect(read,SINCE,THROUGH);complete();self.assertEqual(len(result['reviews']),1)
   with self.assertRaises(ScanError):replay(p,'sha256:'+'0'*64)
   read,_=replay(p,pin)
   with self.assertRaises(ScanError):read(SOURCE_URL+'?f=json','METADATA')
 def test_cli_private_replay_and_no_active_recipe_or_cloud(self):
  with tempfile.TemporaryDirectory() as tmp:
   p=Path(tmp);pin=self.capture(p);now=datetime.now(timezone.utc)
   raw=_json_bytes(dict(rows=[dict(registry=registry(now))]));reg=p/'registry.private.json';reg.write_bytes(raw)
   args=['--review','--registry',str(reg),'--registry-hash',_hash(raw),'--directory',str(p),
    '--manifest-hash',pin,'--since','2026-11-15','--through-exclusive','2026-12-15']
   with patch('run_little_rock_review.PublicReadTransport') as live,contextlib.redirect_stdout(io.StringIO()):
    result=main(args);live.assert_not_called()
   self.assertEqual(result['cloudWrites'],0);self.assertFalse(result['activeScanRecipeConnected'])
   self.assertEqual(result['requestsIssued'],0);self.assertIsNone(result['cityOpportunityCount'])
   outputs=list(p.glob('review-*.private.json'));self.assertEqual(len(outputs),1)
   self.assertEqual(outputs[0].stat().st_mode&0o777,0o600)
   cmd=[sys.executable,str(Path(__file__).with_name('run_little_rock_review.py'))]+[x for x in args if x!='--review']
   run=subprocess.run(cmd,capture_output=True,text=True)
   self.assertEqual(run.returncode,2);self.assertEqual(json.loads(run.stdout)['outcome'],'UNAVAILABLE_NOT_ZERO')
