import base64,gzip,json,os,tempfile,unittest
from copy import deepcopy
from datetime import datetime,timedelta,timezone
from pathlib import Path
from discovery_archive_packet import _hash,_json_bytes
from hub_catalog_archive import build,render,decode_record_body,ACTOR
from run_discovery import ScanError

class HubCatalogContract(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup);self.root=Path(self.tmp.name)
  self.host='https://data.example.gov';self.start=datetime(2026,12,12,tzinfo=timezone.utc)
  self.reg=dict(projectRef='cqgahycxekkmjgowwldo',sources=[dict(id=10,key='registered-city-guide',version=1,
    status='VERIFIED',permission='REVIEW_REQUIRED',configurationHash='sha256:'+'a'*64,
    url='https://city.example.gov/official-guide',endpoint=None)],
    regions=[dict(id=20,key='US:ZZ:CITY:EXAMPLE')],routes=[dict(sourceId=10,regionId=20,purpose='DIRECTORY')])
  self.robot=b'User-agent: *\nCrawl-delay: 60\nDisallow: /sites/\n'
  self.data={'@type':'dcat:Catalog','dataset':[dict(identifier='published-dataset-1',title='Public permit catalog',
    landingPage=self.host+'/datasets/one',license='https://example.gov/terms',modified='2026-12-11',accessLevel='public',
    contactPoint={'fn':'NOT_A_STORE_CONTACT_SENTINEL','hasEmail':'NOT_A_CHANNEL_SENTINEL'})]}
 def item(self,directory,kind,url,body,seconds,status=200):
  digest=_hash(body);name=digest[7:]+'.response';(directory/name).write_bytes(body)
  return dict(kind=kind,url=url,status=status,bytes=len(body),rawFile=name,rawHash=digest,
    observedAt=(self.start+timedelta(seconds=seconds)).isoformat())
 def packs(self,delay=61,robot=None,padding=False):
  result=[]
  for role,kind,url,body,seconds in [('ENTRY','OFFICIAL_DATA_DIRECTORY',self.host+'/',b'<html>Public data directory</html>',delay),
    ('FEED','OFFICIAL_DCAT_FEED',self.host+'/api/feed/dcat-us/1.1.json',_json_bytes(self.data),123)]:
   directory=self.root/(role+str(len(list(self.root.iterdir()))));directory.mkdir()
   items=[self.item(directory,'ROBOTS',self.host+'/robots.txt',self.robot if robot is None else robot,0),
    self.item(directory,kind,url,body,seconds)]
   raw=_json_bytes(items);(directory/'manifest.json').write_bytes(raw)
   result.append(dict(role=role,directory=directory,manifest_hash=_hash(raw)))
  return result
 def plan(self,packs=None,reg=None,existing=None):
  raw=_json_bytes(dict(rows=[dict(registry=reg or self.reg)]))
  return build(raw,_hash(raw),10,20,self.host+'/',packs or self.packs(),existing)
 def stored(self,packet):
  reg=deepcopy(self.reg);s=packet['items'][0]['source']
  reg['sources'].append(dict(id=100,key=s['source_key'],version=s['source_version'],kind=s['source_kind'],
    status=s['status'],permission=s['permission_status'],url=s['source_url'],endpoint=s['api_endpoint'],
    configuration=s['configuration'],configurationHash='sha256:'+'b'*64))
  r=packet['items'][0]['routes'][0]
  reg['routes'].append(dict(sourceId=100,regionId=20,purpose='DIRECTORY',priority=300,coverageScope=r['coverage_scope']))
  return reg
 def test_directory_only_no_contacts_no_business_activation(self):
  p=self.plan();s=p['items'][0]['source']
  self.assertEqual((s['source_kind'],s['status'],s['permission_status']),('CATALOG','DISCOVERED','REVIEW_REQUIRED'))
  self.assertFalse(s['sample_readable']);self.assertFalse(s['early_lead_ready'])
  self.assertEqual(p['counts'],dict(newSources=1,recordsToCheck=3,newCaptureIdentities=3,newRoutes=1,catalogDatasets=1,leads=0,contacts=0,active=0))
  self.assertNotIn('CONTACT_SENTINEL',json.dumps(s['configuration']))
  self.assertNotIn('CHANNEL_SENTINEL',json.dumps(s['configuration']))
  self.assertEqual(p['items'][0]['routes'][0]['region_id'],20)
  sql=render(p)
  self.assertIn('HUB_CATALOG_PARENT_DRIFT',sql)
  self.assertNotIn('insert into private.discovery_leads',sql)
  self.assertNotIn('update private.',sql)
 def test_existing_same_capture_is_zero_append_and_version_is_preserved(self):
  packs=self.packs();first=self.plan(packs);reg=self.stored(first)
  repeat=self.plan(packs,reg,first)
  self.assertEqual((repeat['counts']['newSources'],repeat['counts']['newCaptureIdentities'],repeat['counts']['newRoutes']),(0,0,0))
  self.assertEqual(repeat['items'][0]['source'],first['items'][0]['source'])
  self.assertEqual(repeat['items'][0]['records'],first['items'][0]['records'])
  sql=render(repeat)
  self.assertIn('insert into private.discovery_records',sql)
  self.assertIn('on conflict do nothing',sql)
  self.assertNotIn('insert into private.discovery_source_catalog',sql)
 def test_new_observation_appends_without_mutating_source_configuration(self):
  packs=self.packs();first=self.plan(packs);reg=self.stored(first)
  self.data['dataset'].append(dict(identifier='second',title='New dataset metadata'))
  newer=self.packs();nextplan=self.plan(newer,reg,first)
  self.assertEqual(nextplan['counts']['newCaptureIdentities'],1)
  self.assertEqual(nextplan['counts']['newSources'],0)
  self.assertEqual(nextplan['items'][0]['source'],first['items'][0]['source'])
 def test_robots_and_sixty_second_interval_are_enforced(self):
  for packs in [self.packs(delay=59),self.packs(robot=b'User-agent: *\nDisallow: /api/\n')]:
   with self.assertRaises(ScanError):self.plan(packs)
  with self.assertRaises(ScanError):self.plan(self.packs(delay=123))
 def test_hash_origin_duplicate_identifier_and_missing_route_fail_closed(self):
  packs=self.packs();bad=deepcopy(packs);bad[0]['manifest_hash']='sha256:'+'0'*64
  with self.assertRaises(ScanError):self.plan(bad)
  reg=deepcopy(self.reg);reg['routes']=[]
  with self.assertRaises(ScanError):self.plan(packs,reg)
 def test_renderer_rejects_sql_column_and_scope_injection(self):
  first=self.plan()
  for changed in [dict(first['items'][0]['source'],early_lead_ready=True),
    dict(first['items'][0]['source'],source_version='1);drop table forbidden;'),
    dict(first['items'][0]['source'],unexpected_column='anything')]:
   p=deepcopy(first);p['items'][0]['source']=changed
   with self.assertRaises(ScanError):render(p)
  p=deepcopy(first);p['regions'][0]['id']='20;select pg_sleep(99)'
  with self.assertRaises(ScanError):render(p)
  p=deepcopy(first);p['counts']['newSources']='1);select 999'
  with self.assertRaises(ScanError):render(p)
  self.data['dataset']*=2
  with self.assertRaises(ScanError):self.plan(self.packs())
 def test_complete_compressed_feed_replays_and_bounded_gzip_is_required(self):
  self.data['dataset'][0]['description']='metadata filler '*30000
  p=self.plan();rows=p['items'][0]['records'];r=next(r for r in rows if r['source_url'].endswith('1.1.json'))
  value=r['raw_payload'];self.assertEqual(value['format'],'HTTP_RESPONSE_BODY_BASE64_GZIP_V1')
  raw=decode_record_body(value);self.assertEqual(_hash(raw),r['raw_hash'])
  self.assertLess(len(render(p).encode()),100000)
  with self.assertRaises(ScanError):decode_record_body(value,max_bytes=100)
  for encoded in [gzip.compress(raw)[:-3],gzip.compress(raw)+gzip.compress(b'trailing'),gzip.compress(raw)+b'garbage']:
   bad=dict(value,body=base64.b64encode(encoded).decode())
   with self.assertRaises(ScanError):decode_record_body(bad)
  bad=dict(value,rawHash='sha256:'+'0'*64)
  with self.assertRaises(ScanError):decode_record_body(bad)
 def test_existing_source_and_parent_revision_drift_require_review(self):
  packs=self.packs();first=self.plan(packs);reg=self.stored(first)
  with self.assertRaises(ScanError):self.plan(packs,reg)
  reg['sources'][-1]['permission']='PUBLIC_READ'
  with self.assertRaises(ScanError):self.plan(packs,reg,first)
  reg=deepcopy(self.reg);reg['sources'].append(dict(reg['sources'][0],id=11,version=2))
  with self.assertRaises(ScanError):self.plan(packs,reg)
