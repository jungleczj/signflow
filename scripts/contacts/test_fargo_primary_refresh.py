from copy import deepcopy
from datetime import datetime,timezone
from hashlib import sha256
from base64 import b64decode
from unittest import TestCase
from test_fargo_worker_binding import fixture
from fargo_primary_refresh import build,render
from discovery_archive_packet import _hash

class FargoRefreshTest(TestCase):
 def fixture(self):
  s,b,body,url=fixture();report=b['fargoReport']
  db=dict(id=s['id'],source_key=s['key'],source_version=s['version'],source_kind=s['kind'],
   api_endpoint=s['endpoint'],permission_status=s['permission'],status=s['status'],permission_url=s['permissionUrl'],
   configuration=s['configuration'],configuration_hash='sha256:'+'a'*64)
  lead=dict(id=b['leadId'],lead_key=b['leadKey'],region_id=69,address=b['addressNeedle'],unit=b['unitNeedle'],
    applied_on='2026-12-01',renovation_record_id=b['renovationRecordId'])
  parent=dict(id=b['renovationRecordId'],source_id=s['id'],source_record_id=b['recordNeedle'],raw_hash=report['rawHash'])
  snap=dict(projectRef='cqgahycxekkmjgowwldo',organization='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
   observedAt=datetime.now(timezone.utc).isoformat(),lead=lead,parent=parent,sources=[db],existingChannels=[])
  response=dict(url=url,body=body,status=200,contentType='text/html',observedAt='2026-12-01T00:01:00Z')
  return snap,s,b,report,response
 def test_new_original_channels_are_unscored_unknown_authority_and_suppression(self):
  packet=build(*self.fixture());sql=render(packet)
  self.assertEqual(len(packet['contacts']),2);self.assertTrue(all(c['existingId'] is None for c in packet['contacts']))
  self.assertIn('PRIMARY_APPLICATION_RECORD',sql);self.assertIn('UNASSESSED',sql)
  self.assertNotIn('confidence_level',sql);self.assertNotIn('update private.',sql.lower())
  self.assertIn('FARGO_REFRESH_SOURCE_DRIFT',sql);self.assertIn('FARGO_REFRESH_PARENT_DRIFT',sql)
 def test_same_exact_known_channels_only_gain_evidence(self):
  args=list(self.fixture());p=build(*args)
  args[0]['existingChannels']=[dict(id=100+i,channel=c['channel'],valueHash=c['valueHash']) for i,c in enumerate(p['contacts'])]
  packet=build(*args);sql=render(packet)
  self.assertEqual([c['existingId'] for c in packet['contacts']],[100,101])
  self.assertNotIn('insert into private.discovery_contact_candidates',sql)
  self.assertIn('FARGO_REFRESH_EXISTING_CHANNEL_DRIFT',sql)
 def test_ambiguous_candidates_and_source_or_parent_drift_fail(self):
  for kind in ('duplicate','parent','source','time'):
   args=list(self.fixture());p=build(*args)
   if kind=='duplicate':args[0]['existingChannels']=[dict(id=i,channel=p['contacts'][0]['channel'],valueHash=p['contacts'][0]['valueHash']) for i in (1,2)]
   if kind=='parent':args[0]['parent']['raw_hash']='sha256:'+'b'*64
   if kind=='source':args[0]['sources'][0]['configuration']={}
   if kind=='time':args[0]['observedAt']='2020-01-01T00:00:00Z'
   with self.subTest(kind=kind),self.assertRaises(ValueError):build(*args)
 def test_renderer_reextracts_literal_contacts_and_binding_instead_of_trusting_flag(self):
  for edit in ('value','role','proof','raw','column','sqlid'):
   packet=build(*self.fixture())
   if edit=='value':packet['contacts'][0]['value']='2125550199'
   if edit=='role':packet['contacts'][0]['role']='OWNER'
   if edit=='proof':packet['evidence']['parentRecordId']=999
   if edit=='raw':packet['record']['raw_hash']='sha256:'+'c'*64
   if edit=='column':packet['record']['unexpected_column']='forbidden'
   if edit=='sqlid':packet['contacts'][0]['existingId']='1);select 99'
   with self.subTest(edit=edit),self.assertRaises(ValueError):render(packet)
 def test_deterministic_replay_and_original_hash(self):
  args=self.fixture();p=build(*args);q=build(*args)
  self.assertEqual(render(p),render(q))
  import json
  self.assertEqual(render(p),render(json.loads(json.dumps(p,sort_keys=True))))
  self.assertEqual(_hash(b64decode(p['record']['raw_payload']['body'])),p['record']['raw_hash'])
