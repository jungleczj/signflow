"""Incremental original fields must use the actual record and clear source contract."""
import unittest
from datetime import datetime,timezone
from austin_original_contacts import selected_parents,request_url,batch_from_capture,ScanError
from discovery_archive_packet import _hash,_json_bytes
from tempfile import TemporaryDirectory
from pathlib import Path

NOW=datetime(2026,12,13,1,0,tzinfo=timezone.utc)
def row():
 return dict(id=1,parent_id=2,source_record_id='123',parent_observed='2026-12-01T00:00:00Z',
  last_primary=dict(observedAt='2026-12-12T01:00:00Z',parentId=2,sourceVersion=2,
       primaryRule='austin-pr-primary-fields-v2'),
  unit=None,address='100 FIXTURE ST',applied_on='2026-12-01',raw_hash='sha256:'+'b'*64,
  latitude=30.3,longitude=-97.7,address_record_id=3,field_record_id=2,candidates=[])
def source():
 return dict(id=330,key='TX-AUSTIN-PLAN-REVIEW',version=2,
  endpoint='https://data.austintexas.gov/resource/n8ck-xkda.json',
  permissionUrl='https://data.austintexas.gov/d/n8ck-xkda',configurationHash='sha256:'+'a'*64)
class AustinOriginalTests(unittest.TestCase):
 def test_skip_current_original_and_expire_without_cutting_off_historic_applications(self):
  self.assertEqual(selected_parents([row()],source(),NOW),[])
  self.assertEqual(len(selected_parents([dict(row(),last_primary=None)],source(),NOW)),1)
  for p in (dict(row(),parent_id=5),dict(row(),last_primary=dict(row()['last_primary'],observedAt='2026-12-01T00:00:00Z')),
            dict(row(),last_primary=dict(row()['last_primary'],sourceVersion=1))):
   self.assertEqual(len(selected_parents([p],source(),NOW)),1)
 def test_scope_limits_duplicates_and_future_proof_stop(self):
  for parents in ([row()]*51,[row(),row()],[dict(row(),last_primary=dict(row()['last_primary'],observedAt='9999-01-01T00:00:00Z'))]):
   with self.assertRaises(ScanError):selected_parents(parents,source(),NOW)
  with self.assertRaises(ScanError):request_url(source(),[dict(row(),source_record_id="123')")])
 def test_exact_request_phone_fields_and_no_date_truncation(self):
  url=request_url(source(),[row()])
  from urllib.parse import urlsplit,parse_qs
  q=parse_qs(urlsplit(url).query)
  self.assertEqual(q['$where'],["folderrsn in ('123')"])
  self.assertIn('applicant_phone',q['$select'][0])
  self.assertIn('owner_phone',q['$select'][0])
  self.assertIn('other_phone',q['$select'][0])
  self.assertNotIn('applied_date >',q['$where'][0])

 def test_complete_original_capture_preserves_roles_and_rejects_wrong_site(self):
  import base64,json
  from austin_pr_archive import render_roles,role_plan
  from austin_original_contacts import RULE
  p=dict(row(),last_primary=None,lead_key='FIXTURE-LEAD')
  value=dict(folderrsn='123',permit_number='2026-000001',propertyrsn='500',project_name=p['address'],
    applied_date='2026-12-01T00:00:00.000',location=dict(type='Point',coordinates=[-97.7,30.3]),
    web_link=dict(url='https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=123'),
    applicant_full_name='Synthetic Applicant',applicant_organization_name='Synthetic Company',
    applicant_phone='512-555-0112',owner_full_name='Synthetic Owner',owner_phone='512-555-0113')
  s=source()
  with TemporaryDirectory() as tmp:
   path=Path(tmp);entries=[]
   for body,kind,url in [
    (b'User-agent: *\nAllow: /','ROBOTS','https://data.austintexas.gov/robots.txt'),
    (_json_bytes([value]),'ORIGINAL_FIELDS',request_url(s,[p])),
   ]:
    h=_hash(body);name=h[7:]+'.response';(path/name).write_bytes(body)
    item=dict(kind=kind,url=url,rawHash=h,rawFile=name,bytes=len(body),status=200,
      observedAt='2026-12-12T00:00:00Z')
    if kind=='ORIGINAL_FIELDS':
     item.update(sourceId=s['id'],sourceVersion=s['version'],permissionUrl=s['permissionUrl'])
    entries.append(item)
   manifest=_json_bytes(entries);(path/'manifest.json').write_bytes(manifest)
   result=batch_from_capture(s,[p],path,_hash(manifest))
   self.assertEqual(result['parsed']['123']['ruleVersion'],RULE)
   self.assertEqual([c['role'] for c in result['parsed']['123']['contacts']],['APPLICANT','PROPERTY_OWNER'])
   pre=dict(region='US:TX:CITY:AUSTIN',observedAt='2026-12-12T01:00:00Z',parents=[p],
     source=[dict(source_key=s['key'],id=s['id'],source_version=s['version'],config_hash=s['configurationHash'],
       permission_status='PUBLIC_READ',permission_url=s['permissionUrl'],status='VERIFIED',
       api_endpoint=s['endpoint'],routes=[[87,'DISCOVER']])])
   cmd=role_plan(result,pre)
   self.assertEqual(len(cmd['entries'][0]['channels']),2)
   self.assertFalse(cmd['entries'][0]['extraction']['confidenceCalculated'])
   self.assertEqual(cmd['entries'][0]['extraction']['attachmentsStatus'],'NOT_RUN')
   sql=render_roles(result,pre)
   self.assertNotIn('update private.',sql)
   self.assertIn('AUSTIN_PARENT_DRIFT',sql)
   for changed in (dict(p,address='OTHER SITE'),dict(p,latitude=31.1),dict(p,applied_on='2026-12-02'),
                   dict(p,address_record_id=None),dict(p,field_record_id=999)):
    with self.assertRaises(ValueError):batch_from_capture(s,[changed],path,_hash(manifest))
