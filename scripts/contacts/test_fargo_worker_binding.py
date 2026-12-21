"""Synthetic full worker contracts; actual archived-byte replay stays private."""
from copy import deepcopy
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
import test_fargo_primary_binding as binding_fixture
from primary_document_runner import run_primary_documents
from primary_backfill import process_primary_document
from run_primary_contacts import run_manifest

def fixture():
 source,binding,report,body,url,_=binding_fixture.FargoPrimaryBindingTests().fixture()
 source['configuration']['primaryContactRecipe']['contacts']='EXPLICIT_MAIN_TABLE_FIELDS'
 body=body.replace(b'</table>',b'<tr><td>Contact Name</td><td>Fixture GC</td></tr>'
  b'<tr><td>Business Associated With</td><td>Fixture Construction LLC</td></tr>'
  b'<tr><td>Contact Phone Number</td><td>2125550140</td></tr>'
  b'<tr><td>Contact Email</td><td>gc@example.invalid</td></tr></table>')
 binding.update(leadId=77,leadKey='FIXTURE:FARGO:77',url=url,actorKey='system:fixture-fargo-worker')
 binding['parentRecord'].update(address=binding['addressNeedle'],unit=binding.get('unitNeedle'))
 report={k:v for k,v in report.items() if k!='body'}|{'bodyBase64':b64encode(report['body']).decode()}
 binding['fargoReport']=report
 return source,binding,body,url

class FargoWorkerBindingTest(TestCase):
 def run_worker(self,source,binding,body,url):
  captures=[]
  def transport(requested,**limits):
   self.assertEqual(requested,url);self.assertFalse(limits['follow_redirects'])
   return dict(url=url,status=200,body=body,contentType='text/html',observedAt='2026-12-01T00:01:00Z')
  def capture(envelope):
   captures.append(envelope);return dict(captureCommitted=True,rawHash=envelope['rawHash'])
  return run_primary_documents(source,binding,transport=transport,capture=capture),captures
 def test_exact_report_chain_allows_missing_visible_project_and_preserves_roles(self):
  s,b,body,url=fixture();r,captured=self.run_worker(s,b,body,url)
  self.assertEqual(r['outcome'],'READY_TO_ARCHIVE');self.assertEqual(len(captured),1)
  self.assertEqual(r['originalContactCount'],2);self.assertFalse(r['archiveCommitted'])
  proof=r['archiveCommands'][0]['primaryExtraction']['recordBinding']
  self.assertTrue(proof['recordBindingVerified']);self.assertEqual(proof['parentRecordId'],b['renovationRecordId'])
  subject=r['archiveCommands'][0]['primaryExtraction']['subjects'][0]
  self.assertEqual(subject['businessName'],'Fixture Construction LLC')
  self.assertEqual(subject['fieldSelectors']['businessName'],'table[0] td:Business Associated With')
  for contact in r['archiveCommands'][0]['primaryExtraction']['contacts']:
   self.assertEqual(contact['role'],'CONTRACTOR');self.assertEqual(contact['buyerAuthority'],'UNKNOWN')
   self.assertNotIn('score',contact)
 def test_without_actual_report_proof_same_address_is_still_rejected(self):
  s,b,body,url=fixture();b.pop('fargoReport');r,_=self.run_worker(s,b,body,url)
  self.assertEqual(len(r['archiveCommands']),0);self.assertEqual(r['originalContactCount'],0)
 def test_wrong_ref_is_rejected_before_reading_the_detail(self):
  s,b,body,url=fixture();b['url']=url.replace('FAKE1','FAKE2')
  with self.assertRaises(ValueError):self.run_worker(s,b,body,url)
 def test_backfill_cannot_borrow_a_different_jobs_verified_chain(self):
  s,b,body,url=fixture()
  job=dict(leadId=b['leadId']+1,regionKey=b['regionKey'],sourceKey=s['key'],sourceVersion=s['version'],
    applicationRecordId=b['parentRecord']['recordId'],recordNeedle=b['recordNeedle'],addressNeedle=b['addressNeedle'],
    kind='FARGO_PERMIT',url=url,rawHash='sha256:'+sha256(body).hexdigest(),observedAt='2026-12-01T00:01:00Z',
    surfaces=dict(DETAIL='READ',CONTACTS='READ',ATTACHMENTS='NO_VISIBLE_LINKS'),
    fargoBindingContext=dict(source=s,binding={k:v for k,v in b.items() if k!='fargoReport'},report=b['fargoReport']))
  with self.assertRaisesRegex(ValueError,'PRIMARY_FARGO_'):process_primary_document(job,body)
 def test_exact_official_terms_cross_subdomain_is_accepted_without_general_permission_bypass(self):
  s,b,body,url=fixture();manifest=dict(projectRef='cqgahycxekkmjgowwldo',
    organization='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',registry=dict(sources=[s]),binding=b)
  class Transport:
   def __init__(self,*args):
    self.requests=1;self.total=len(body);self.failures=[];self.stops=[]
   def __call__(self,requested,**limits):return dict(url=requested,status=200,body=body,contentType='text/html',observedAt='2026-12-01T00:01:00Z')
   def capture(self,envelope):return dict(captureCommitted=True,rawHash=envelope['rawHash'])
   def save(self,*args):pass
  with TemporaryDirectory() as tmp,patch('run_primary_contacts.PublicOriginalTransport',Transport),patch(
    'run_primary_contacts.run_fixed_external_research',return_value={}):
   r=run_manifest(manifest,Path(tmp)/'capture')
   self.assertEqual(r['originalContactCount'],2)
  wrong=deepcopy(manifest);wrong['registry']['sources'][0]['permissionUrl']='https://other.example.org/terms'
  with self.assertRaises(ValueError):run_manifest(wrong,Path('unused'))
