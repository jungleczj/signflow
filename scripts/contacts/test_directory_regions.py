"""Bounded geographic source requests; no real business/contact fixtures."""
import unittest
from unittest.mock import patch
from types import SimpleNamespace
import json
from directory_worker import source_bounds,SourceBackend
import directory_worker as worker

class DirectoryRegionContracts(unittest.TestCase):
 def test_defaults_preserve_existing_austin_scope(self):
  self.assertEqual(source_bounds({}),(-97.95,30.1,-97.6,30.5))
 def test_explicit_small_registered_city_bounds_are_supported(self):
  self.assertEqual(source_bounds({'bounds':[-122.38,47.58,-122.27,47.69]}),(-122.38,47.58,-122.27,47.69))
 def test_rejects_unbounded_invalid_and_nonfinite_windows(self):
  for b in [[],[1,2,3],[-180,-90,180,90],[-122,48,-123,47],[-122,47,float('nan'),48],[-122,47,float('inf'),48],['-122',47,-121,48],[-122,47,-120,49]]:
   with self.subTest(bounds=b):
    with self.assertRaisesRegex(Exception,'INVALID_SOURCE_BOUNDS'):source_bounds({'bounds':b})

 def test_backend_passes_exact_region_bounds_to_isolated_overture_child(self):
  bounds=(-122.38,47.58,-122.27,47.69)
  response={'features':[],'metadata':{'provider':'OVERTURE','version':'2026-11-18.0','context':{'version':'2026-11-18.0','files':[]}}}
  with patch('directory_worker.subprocess.run',return_value=SimpleNamespace(returncode=0,stdout=json.dumps(response))) as child:
   SourceBackend(bounds=bounds).load_identities()
  self.assertEqual(json.loads(child.call_args.kwargs['input'])['bounds'],list(bounds))

 def test_alltheplaces_filters_by_selected_region_instead_of_fixed_austin(self):
  backend=SourceBackend(bounds=(-122.38,47.58,-122.27,47.69))
  backend.atp_latest={'output_url':'https://alltheplaces-data.openaddresses.io/runs/fixture/','run_id':'fixture'}
  backend.atp_spiders=[{'spider':'syntheticbrand_us','features':2}]
  features=[{'id':'seattle','geometry':{'coordinates':[-122.33,47.61]},'properties':{}},
            {'id':'austin','geometry':{'coordinates':[-97.74,30.27]},'properties':{}}]
  with patch('directory_worker.fetch_json',return_value={'features':features}):
   values,_=backend.load_atp([{'hints':['Syntheticbrand']}])
  self.assertEqual(len(values),1);self.assertIn('seattle',values[0]['id'])

 def test_protocol_uses_separate_cached_directories_for_explicit_geographic_scopes(self):
  seen=[]
  class LocalDirectory:
   state='READY';expires=0
   def __init__(self,bounds):self.bounds=bounds;seen.append(bounds)
   def handle(self,command):return {'id':command['id'],'state':'READY','results':[],'scope':list(self.bounds)}
  router=worker.RegionalDirectories(factory=LocalDirectory)
  a=router.handle({'id':'a','op':'status','bounds':[-97.95,30.1,-97.6,30.5]})
  b=router.handle({'id':'b','op':'status','bounds':[-122.38,47.58,-122.27,47.69]})
  again=router.handle({'id':'c','op':'status','bounds':[-122.38,47.58,-122.27,47.69]})
  self.assertEqual(len(seen),2);self.assertNotEqual(a['scope'],b['scope']);self.assertEqual(b['scope'],again['scope'])

 def test_non_austin_lookup_without_geographic_scope_fails_before_source_access(self):
  seen=[];router=worker.RegionalDirectories(factory=lambda bounds:seen.append(bounds))
  result=router.handle({'id':'missing','op':'lookup','sites':[{'opportunityId':'synthetic','streetAddress':'100 Example St','city':'Seattle','state':'WA'}]})
  self.assertEqual(result['state'],'FAILED');self.assertEqual(result['errorCode'],'SOURCE_REGION_REQUIRED');self.assertEqual(seen,[])

 def test_invalid_scope_does_not_allocate_a_directory(self):
  seen=[];router=worker.RegionalDirectories(factory=lambda bounds:seen.append(bounds))
  result=router.handle({'id':'bad','op':'status','bounds':[-180,-90,180,90]})
  self.assertEqual(result['errorCode'],'INVALID_SOURCE_BOUNDS');self.assertEqual(seen,[])

 def test_capacity_does_not_evict_a_running_source_context(self):
  class Busy:
   state='PENDING';expires=0
   def handle(self,command):return {'id':command['id'],'state':'PENDING','results':[]}
  router=worker.RegionalDirectories(factory=lambda bounds:Busy(),max_regions=1)
  router.handle({'id':'one','op':'warm','bounds':[-97.95,30.1,-97.6,30.5]})
  self.assertEqual(router.handle({'id':'two','op':'warm','bounds':[-122.38,47.58,-122.27,47.69]})['errorCode'],'SOURCE_REGION_CAPACITY')

if __name__=='__main__':unittest.main()
