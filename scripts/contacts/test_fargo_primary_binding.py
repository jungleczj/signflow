import hashlib,json,unittest
from datetime import datetime,timezone
from copy import deepcopy
from fargo_primary_binding import verify_fargo_primary_binding,validate_fargo_report_binding

HEADERS=['Project','Address','Filed','Type','Description','Inspections','Planning','Engineering','Health','Fire']
BASE='https://permits.fargond.gov/'
def digest(b):return 'sha256:'+hashlib.sha256(b).hexdigest()

class FargoPrimaryBindingTests(unittest.TestCase):
 def fixture(self):
  project='2612-9999-NEWC';address='100 Example Ave N'
  row='<tr><td><a href="PrmtView.aspx?ref=FAKE1">'+project+'</a></td><td>'+address+'</td>'
  row+=''.join('<td>'+x+'</td>' for x in ['12/01/2026','New Building','New bakery','','','','',''])+'</tr>'
  body=('<table><tr>'+''.join('<th>'+h+'</th>' for h in HEADERS)+'</tr>'+row+'</table>').encode()
  source=dict(id=338,version=4,key='us-nd-fargo-commercial-plan-reviews',kind='APPLICATION',status='VERIFIED',permission='PUBLIC_READ',
   endpoint=BASE+'Dashboard.aspx?report=permitReviewsPrmtTableDiv',permissionUrl='https://www.fargond.gov/terms-of-use',
   configuration=dict(primaryContactRecipe=dict(kind='FARGO_PERMIT',detailLink='EXACT_REPORT_PROJECT_ANCHOR'),
    scanRecipe=dict(platform='HTML_TABLE',select=HEADERS,tableIndex=0)))
  report=dict(body=body,rawHash=digest(body),status=200,url=source['endpoint'],sourceId=338,sourceVersion=4,
   archiveRecordId=900001,observedAt='2026-12-01T00:00:00Z')
  parent=dict(id=900001,recordId=project,rawHash=digest(body),sourceId=338,sourceVersion=4)
  binding=dict(sourceId=338,sourceVersion=4,regionKey='US:ND:CITY:FARGO',renovationRecordId=900001,parentRecord=parent,
   recordNeedle=project,addressNeedle=address,unitNeedle=None)
  detail=b'<h4>100 Example Ave N</h4><table><tr><td>Contact Type</td><td>GC</td></tr></table>'
  return source,binding,report,detail,BASE+'PrmtView.aspx?ref=FAKE1',digest(detail)
 def test_report_anchor_binds_real_shape_without_visible_project_number(self):
  args=self.fixture();proof=verify_fargo_primary_binding(*args)
  self.assertTrue(proof['recordBindingVerified']);self.assertFalse(proof['visibleRecordNeedleRequired'])
  self.assertEqual(proof['parentRecordId'],900001)
  self.assertNotIn('contactValue',proof);self.assertNotIn('address',proof)
 def test_pre_network_proof_does_not_claim_detail_was_read(self):
  a=self.fixture();proof=validate_fargo_report_binding(*a[:3])
  self.assertEqual(proof['expectedDetailUrl'],a[4])
  self.assertTrue(proof['reportBindingVerified']);self.assertNotIn('recordBindingVerified',proof)
 def test_private_json_manifest_body_is_hash_bound_and_does_not_accept_two_bodies(self):
  import base64
  a=list(self.fixture());raw=a[2].pop('body');a[2]['bodyBase64']=base64.b64encode(raw).decode()
  self.assertTrue(verify_fargo_primary_binding(*a)['recordBindingVerified'])
  a[2]['body']=raw
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_REPORT_BODY'):verify_fargo_primary_binding(*a)
  a[2].pop('body');a[2]['bodyBase64']='bad%%%'
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_REPORT_BODY'):verify_fargo_primary_binding(*a)
 def test_wrong_ref_and_cross_origin_cannot_use_same_address(self):
  for url in [BASE+'PrmtView.aspx?ref=FAKE2','https://other.example.org/PrmtView.aspx?ref=FAKE1',
    BASE+'PrmtView.aspx?ref=FAKE1&ref=FAKE2',BASE+'Other.aspx?ref=FAKE1']:
   a=list(self.fixture());a[4]=url
   with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_other_project_at_same_address_is_not_parent(self):
  a=list(self.fixture());a[1]['parentRecord']['recordId']='2612-8888-NEWC';a[1]['recordNeedle']='2612-8888-NEWC'
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_multiple_actual_project_anchors_fail(self):
  a=list(self.fixture());a[2]['body']=a[2]['body'].replace(b'</td><td>100',
    b'<a href="PrmtView.aspx?ref=FAKE2">2612-9999-NEWC</a></td><td>100',1)
  a[2]['rawHash']=digest(a[2]['body']);a[1]['parentRecord']['rawHash']=a[2]['rawHash']
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_unlabelled_second_link_or_anchor_outside_parent_row_fails(self):
  for body_edit in [lambda b:b.replace(b'</a></td>',b'</a><a href="PrmtView.aspx?ref=FAKE2"></a></td>',1),
   lambda b:b.replace(b'<a href="PrmtView.aspx?ref=FAKE1">2612-9999-NEWC</a>',b'2612-9999-NEWC')+
    b'<a href="PrmtView.aspx?ref=FAKE1">2612-9999-NEWC</a>']:
   a=list(self.fixture());a[2]['body']=body_edit(a[2]['body'])
   a[2]['rawHash']=digest(a[2]['body']);a[1]['parentRecord']['rawHash']=a[2]['rawHash']
   with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_wrong_hash_parent_or_source_fails(self):
  cases=[lambda a:a[2].update(rawHash='sha256:'+'0'*64),
   lambda a:a[1]['parentRecord'].update(rawHash='sha256:'+'0'*64),
   lambda a:a[1].update(renovationRecordId=900002),lambda a:a[2].update(archiveRecordId=900002),
   lambda a:a[0].update(key='us-ny-nyc-dob-now-job-application-filings'),lambda a:a[2].update(sourceVersion=3),
   lambda a:a[0].update(permission='REVIEW_REQUIRED'),lambda a:a[0].update(status='PAUSED'),
   lambda a:a[0].update(permissionUrl='https://other.example.org/terms'),
   lambda a:a[0].update(kind='CATALOG'),lambda a:a[1].update(regionKey='US:TX:CITY:AUSTIN'),
   lambda a:a[2].update(url='https://other.example.org/report'),lambda a:a.__setitem__(5,'sha256:'+'0'*64)]
  for change in cases:
   a=list(self.fixture());change(a)
   with self.subTest(change=cases.index(change)):
    with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_unit_conflict_and_wrong_detail_address_fail(self):
  a=list(self.fixture());a[1]['unitNeedle']='Suite 101'
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
  a=list(self.fixture());a[3]=b'<h4>1000 Example Ave N</h4>';a[5]=digest(a[3])
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
 def test_explicit_unit_is_bound_to_both_report_and_detail(self):
  a=list(self.fixture());a[2]['body']=a[2]['body'].replace(b'100 Example Ave N',b'100 Example Ave N Suite 101')
  a[2]['rawHash']=digest(a[2]['body']);a[1]['parentRecord']['rawHash']=a[2]['rawHash']
  a[1].update(addressNeedle='100 Example Ave N Suite 101',unitNeedle='Suite 101')
  a[3]=b'<h4>100 Example Ave N Suite 101</h4>';a[5]=digest(a[3])
  self.assertTrue(verify_fargo_primary_binding(*a)['recordBindingVerified'])
  a[3]=b'<h4>100 Example Ave N Suite 102</h4>';a[5]=digest(a[3])
  with self.assertRaisesRegex(ValueError,'FARGO_PRIMARY_'):verify_fargo_primary_binding(*a)
