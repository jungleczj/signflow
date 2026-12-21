"""Synthetic original rows only: no real records, addresses or contact values."""
import base64
from copy import deepcopy
from datetime import datetime,timezone,timedelta
from hashlib import sha256
import json
from unittest import TestCase

from primary_parent_site import derive_parent_site,verify_parent_site
from primary_source_rows import NYC,CHICAGO,SEATTLE

REF='cqgahycxekkmjgowwldo'
SPECS={
 NYC:(308,'https://data.cityofnewyork.us/resource/w9ak-ipjd.json',
  'https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje'),
 CHICAGO:(312,'https://data.cityofchicago.org/resource/ydr8-5enu.json',
  'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html'),
 SEATTLE:(318,'https://data.seattle.gov/resource/76t5-zqzr.json',
  'https://data.seattle.gov/d/76t5-zqzr'),
}
IDS={NYC:'job_filing_number',CHICAGO:'permit_',SEATTLE:'permitnum'}

def fixture(key=NYC):
 sid,url,policy=SPECS[key]
 source=dict(id=sid,key=key,version=2,endpoint=url,status='VERIFIED',permission='PUBLIC_READ',permissionUrl=policy)
 row={NYC:dict(job_filing_number='FIXTURE-I1',house_no='99999',street_name='FICTIONAL AVENUE',borough='Brooklyn'),
  CHICAGO:dict(permit_='999999999',street_number='99999',street_direction='N',street_name='FICTIONAL'),
  SEATTLE:dict(permitnum='9999999-CN',originaladdress1='99999 FICTIONAL AVE N')}[key]
 parent=dict(id=48,source_id=sid,source_record_id=row[IDS[key]],source_url=url+'?$limit=100',
  observed_at='2026-12-01T00:00:00+00:00',permission_status='PUBLIC_READ',permission_url=policy,
  address=None,unit=None)
 set_rows(parent,[row])
 return dict(projectRef=REF,sources=[source]),parent,row

def set_bytes(parent,body):
 parent['raw_hash']='sha256:'+sha256(body).hexdigest()
 parent['raw_payload']=dict(format='http-response-bytes-base64-v1',body=base64.b64encode(body).decode(),byte_count=len(body))

def set_rows(parent,rows):set_bytes(parent,json.dumps(rows,sort_keys=True,separators=(',',':')).encode())

class PrimaryParentSite(TestCase):
 def test_nyc_literal_street_borough_and_missing_unit_are_separate(self):
  r,p,row=fixture();before=deepcopy(p);proof=derive_parent_site(r,p)
  self.assertEqual(proof['address'],'99999 FICTIONAL AVENUE')
  self.assertEqual(proof['addressVariants'],['99999 FICTIONAL AVENUE','99999 FICTIONAL AVENUE, Brooklyn'])
  self.assertIsNone(proof['unit']);self.assertEqual(proof['unitState'],'NOT_PUBLISHED')
  self.assertEqual(proof['rowSelector'],'$[0]');self.assertEqual(proof['fieldSelectors']['address'],['$[0].house_no','$[0].street_name'])
  self.assertEqual(proof['sourceVersion'],2);self.assertEqual(proof['parentRecordId'],48)
  self.assertEqual(verify_parent_site(proof,r,p),proof);self.assertEqual(p,before)

 def test_chicago_and_seattle_use_exact_published_components(self):
  for key,expected in [(CHICAGO,'99999 N FICTIONAL'),(SEATTLE,'99999 FICTIONAL AVE N')]:
   with self.subTest(key=key):
    r,p,_=fixture(key);proof=derive_parent_site(r,p)
    self.assertEqual(proof['address'],expected);self.assertEqual(proof['addressVariants'],[expected])
    self.assertEqual(proof['sourceKey'],key);self.assertIsNone(proof['unit'])

 def test_unique_exact_id_scans_real_array_and_checks_selection(self):
  r,p,row=fixture();other=dict(row,job_filing_number='OTHER-I1',house_no='88888')
  set_rows(p,[other,row]);p['raw_payload']['selection']=dict(jsonArrayIndex=1,originalRequestRowCount=2,
   job_filing_number=row['job_filing_number'],exactRecordRequestStatus=503)
  proof=derive_parent_site(r,p);self.assertEqual(proof['rowSelector'],'$[1]')
  self.assertEqual(proof['fieldSelectors']['recordId'],'$[1].job_filing_number')
  for delta in [dict(jsonArrayIndex=0),dict(originalRequestRowCount=1),dict(job_filing_number='OTHER-I1')]:
   bad=deepcopy(p);bad['raw_payload']['selection'].update(delta)
   with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_SELECTION'):derive_parent_site(r,bad)

 def test_duplicate_exact_record_is_ambiguous_even_when_identical(self):
  r,p,row=fixture();set_rows(p,[row,row])
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_EXACT_ROW'):derive_parent_site(r,p)
  set_rows(p,[dict(row,job_filing_number='OTHER-I1')])
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_EXACT_ROW'):derive_parent_site(r,p)

 def test_missing_or_conflicting_unit_is_not_silently_erased(self):
  r,p,row=fixture();row['apt_condo_no_s']='201';set_rows(p,[row])
  # A known row unit cannot be silently replaced with the parent's null unit.
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_UNIT'):derive_parent_site(r,p)
  p['unit']='201';proof=derive_parent_site(r,p)
  self.assertEqual(proof['unit'],'201');self.assertEqual(proof['unitState'],'PUBLISHED')
  p['unit']='202'
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_UNIT'):derive_parent_site(r,p)
  row.pop('apt_condo_no_s');set_rows(p,[row])
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_UNIT'):derive_parent_site(r,p)

 def test_blank_published_unit_is_distinct_from_missing_field(self):
  r,p,row=fixture();row['apt_condo_no_s']='';set_rows(p,[row])
  proof=derive_parent_site(r,p);self.assertIsNone(proof['unit']);self.assertEqual(proof['unitState'],'PUBLISHED_EMPTY')

 def test_parent_address_must_remain_null_and_no_lead_override(self):
  r,p,_=fixture();p['address']='99999 FICTIONAL AVENUE'
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_NULL_PARENT_ADDRESS'):derive_parent_site(r,p)
  p.pop('address')
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_NULL_PARENT_ADDRESS'):derive_parent_site(r,p)

 def test_source_identity_endpoint_and_scope_do_not_accept_another_registry(self):
  r,p,_=fixture()
  for mutate in [lambda r,p:r.update(projectRef='other'),lambda r,p:p.update(source_id=999),
   lambda r,p:r['sources'][0].update(key='UNREVIEWED'),lambda r,p:r['sources'][0].update(endpoint='https://other.example/query'),
   lambda r,p:p.update(source_url='https://other.example/query'),lambda r,p:p.update(permission_status='NOT_ALLOWED'),
   lambda r,p:r['sources'][0].update(permission='REVIEW_REQUIRED'),lambda r,p:p.update(permission_url='https://other.example/policy')]:
   rr,pp=deepcopy(r),deepcopy(p);mutate(rr,pp)
   with self.assertRaises(ValueError):derive_parent_site(rr,pp)

 def test_duplicate_registry_versions_and_parent_version_mismatch_reject(self):
  r,p,_=fixture();r['sources'].append(deepcopy(r['sources'][0]))
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_REGISTRY_SOURCE'):derive_parent_site(r,p)
  r,p,_=fixture();p['source_version']=3
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_PARENT_SOURCE_VERSION'):derive_parent_site(r,p)

 def test_hash_base64_size_json_and_original_field_types_are_verified(self):
  r,p,row=fixture()
  for mutate in [lambda q:q.update(raw_hash='sha256:'+'0'*64),lambda q:q['raw_payload'].update(body='notbase64'),
   lambda q:q['raw_payload'].update(byte_count=1),lambda q:q['raw_payload'].update(format='DERIVED_PROJECTION')]:
   q=deepcopy(p);mutate(q)
   with self.assertRaises(ValueError):derive_parent_site(r,q)
  for raw in [b'{}',b'[]',b'[1]',b'[{"job_filing_number":"FIXTURE-I1","house_no":"1","house_no":"2"}]']:
   q=deepcopy(p);set_bytes(q,raw)
   with self.assertRaises(ValueError):derive_parent_site(r,q)
  for field in ['house_no','street_name','borough']:
   q=deepcopy(p);bad=deepcopy(row);bad[field]=None;set_rows(q,[bad])
   with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_ROW_ADDRESS'):derive_parent_site(r,q)

 def test_proof_tampering_or_changed_original_requires_new_derivation(self):
  r,p,row=fixture();proof=derive_parent_site(r,p)
  for field,value in [('address','OTHER FICTIONAL SITE'),('rowSelector','$[1]'),('sourceVersion',4),('unit','201')]:
   bad=deepcopy(proof);bad[field]=value
   with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_PROOF_MISMATCH'):verify_parent_site(bad,r,p)
  row['house_no']='88888';set_rows(p,[row])
  with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_PROOF_MISMATCH'):verify_parent_site(proof,r,p)

 def test_no_time_cutoff_but_future_or_naive_observation_is_rejected(self):
  r,p,_=fixture();p['observed_at']='2010-01-01T00:00:00+00:00'
  self.assertEqual(derive_parent_site(r,p)['observedAt'],p['observed_at'])
  for observed in ['2026-12-01T00:00:00',(datetime.now(timezone.utc)+timedelta(days=1)).isoformat()]:
   p['observed_at']=observed
   with self.assertRaisesRegex(ValueError,'PRIMARY_PARENT_SITE_OBSERVATION'):derive_parent_site(r,p)
