"""Fictional rows and DB-shaped receipts; no live IO or personal values."""
from copy import deepcopy
import base64,hashlib,json,unittest
from primary_existing_receipt import receipt_from_existing_original
from primary_archive_sql import NYC_RECIPE,NYC_ENDPOINT,NYC_POLICY,STRUCTURED_SOURCES
from primary_structured_runner import run_primary_rows,primary_row_request
from primary_source_rows import NYC,CHICAGO,SEATTLE

def digest(b):return 'sha256:'+hashlib.sha256(b).hexdigest()
def fixture():
 source=dict(id=345,key=NYC,version=4,kind='APPLICATION',endpoint=NYC_ENDPOINT,status='VERIFIED',permission='PUBLIC_READ',
  permissionUrl=NYC_POLICY,configurationHash='sha256:'+'c'*64,
  configuration={'primaryContactRecipe':deepcopy(NYC_RECIPE)})
 parent_body=b'[{"job_filing_number":"B00000001-I1","house_no":"100","street_name":"Fictional St"}]'
 parent=dict(id=700,source_id=345,source_record_id='B00000001-I1',raw_hash=digest(parent_body),
  address='100 Fictional St',unit=None,raw_payload={'body':base64.b64encode(parent_body).decode()})
 binding=dict(sourceId=345,sourceVersion=4,leadId=39,leadKey='US:FIXTURE:LEAD:39',regionKey='US:NY:CITY:NEW_YORK_CITY',
  renovationRecordId=700,parentRecord=dict(id=700,recordId='B00000001-I1',sourceId=345,sourceVersion=4,sourceKey=NYC,
   rawHash=digest(parent_body)),recordNeedle='B00000001-I1',addressNeedle='100 Fictional St',unitNeedle=None,
  actorKey='system:task150:current')
 binding['url']=primary_row_request(source,binding)
 manifest=dict(projectRef='cqgahycxekkmjgowwldo',organization='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
  registry={'sources':[source]},binding=binding)
 row=dict(job_filing_number='B00000001-I1',house_no='100',street_name='Fictional St',
  applicant_first_name='Fixture',applicant_last_name='Applicant',applicant_business_name='Fixture Studio')
 body=json.dumps([row],sort_keys=True).encode()
 capture=dict(captureCommitted=True,rawHash=digest(body),rawFile=digest(body)[7:]+'.response',metadataFile='capture-3.json')
 response=dict(url=binding['url'],status=200,body=body,contentType='application/json',observedAt='2020-02-01T00:00:00Z')
 result=run_primary_rows(source,binding,transport=lambda *a,**k:deepcopy(response),capture=lambda e:deepcopy(capture))
 extraction=dict(ruleVersion='primary-application-fields-v1',leadKey=binding['leadKey'],
  applicationRecordId=parent['source_record_id'],parentRecordId=700,previousCandidates=[],
  subjects=deepcopy(result['archiveCommands'][0]['primaryExtraction']['subjects']),contacts=[],confidenceCalculated=False,
  detailsStatus='NOT_RUN',contactsStatus='NOT_RUN',attachmentsStatus='NOT_RUN',
  structuredRow=dict(ruleVersion='official-structured-primary-fields-v1',capturedSource=dict(id=345,version=4),
   rowSelector='$[0]',idField=NYC_RECIPE['idField'],addressFields=NYC_RECIPE['addressFields'],unitField=NYC_RECIPE['unitField']))
 original=dict(id=900,source_id=345,source_record_id=parent['source_record_id'],source_url=binding['url'],
  observed_at='2020-01-15T00:00:00Z',raw_hash=digest(body),permission_status='PUBLIC_READ',permission_url=NYC_POLICY,
  actor_key='system:task150:old',raw_payload=dict(format='HTTP_RESPONSE_BODY_BASE64_V1',httpStatus=200,method='GET',kind='ORIGINAL',
   body=base64.b64encode(body).decode(),primaryExtraction=extraction))
 receipt=dict(id=1000,search_key='task150:old:lead39:PRIMARY',lead_id=39,source_id=345,evidence_record_id=900,
  outcome='FOUND',result_count=1,notes='PRIMARY_ARCHIVE_V1:sha256:'+'b'*64,actor_key=original['actor_key'],checked_at='2020-01-15T00:00:01Z')
 snapshot=dict(projectRef=manifest['projectRef'],organization=manifest['organization'],observedAt='2020-03-01T00:00:00Z',
  source=dict(source,latest=True),parent=parent,lead=dict(id=39,key=binding['leadKey'],regionKey=binding['regionKey'],
   parentRecordId=700,parentRecordHash=parent['raw_hash'],parentSourceRecordId=parent['source_record_id'],
   address=parent['address'],unit=None),originals=[original],receipts=[receipt])
 return manifest,result,body,snapshot

def structured_fixture(key,*,missing_parent=False,empty=False):
 endpoint,policy,recipe=STRUCTURED_SOURCES[key]
 source_id,version,record_id={NYC:(345,4,'B00000001-I1'),CHICAGO:(346,3,'100000001'),SEATTLE:(350,4,'7000000-CN')}[key]
 source=dict(id=source_id,key=key,version=version,kind='APPLICATION',endpoint=endpoint,status='VERIFIED',permission='PUBLIC_READ',
  permissionUrl=policy,configurationHash='sha256:'+'c'*64,configuration={'primaryContactRecipe':deepcopy(recipe)})
 if key==NYC:
  row=dict(job_filing_number=record_id,house_no='100',street_name='Fictional St',borough='Brooklyn')
  if not empty:row.update(applicant_first_name='Fixture',applicant_last_name='Applicant')
 elif key==CHICAGO:
  row=dict(permit_=record_id,street_number='100',street_direction='E',street_name='Fictional St')
  if not empty:row.update(contact_1_name='Fixture Contractor',contact_1_type='CONTRACTOR')
 else:
  row=dict(permitnum=record_id,originaladdress1='100 Fictional St')
  if not empty:row.update(contractorcompanyname='Fixture Construction')
 address=' '.join(row[field] for field in recipe['addressFields'])
 body=json.dumps([row],sort_keys=True).encode();raw_hash=digest(body)
 parent=dict(id=700,source_id=source_id,source_record_id=record_id,raw_hash=raw_hash,source_url=endpoint,
  observed_at='2019-12-01T00:00:00Z',permission_status='PUBLIC_READ',permission_url=policy,
  address=None if missing_parent else address,unit=None,
  raw_payload=dict(format='http-response-bytes-base64-v1',body=base64.b64encode(body).decode()))
 binding=dict(sourceId=source_id,sourceVersion=version,leadId=39,leadKey='US:FIXTURE:LEAD:39',regionKey='US:FIXTURE:CITY',
  renovationRecordId=700,parentRecord=dict(id=700,recordId=record_id,sourceId=source_id,sourceVersion=version,sourceKey=key,
   rawHash=raw_hash,address=parent['address'],unit=None),recordNeedle=record_id,addressNeedle=address,unitNeedle=None,
  actorKey='system:task150:current')
 registry=dict(projectRef='cqgahycxekkmjgowwldo',sources=[source])
 if missing_parent:
  from primary_parent_site import derive_parent_site
  binding['originalSiteProof']=dict(parent=deepcopy(parent),proof=derive_parent_site(registry,parent))
 binding['url']=primary_row_request(source,binding)
 manifest=dict(projectRef=registry['projectRef'],organization='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',registry=registry,binding=binding)
 capture=dict(captureCommitted=True,rawHash=raw_hash,rawFile=raw_hash[7:]+'.response',metadataFile='capture-3.json')
 response=dict(url=binding['url'],status=200,body=body,contentType='application/json',observedAt='2020-02-01T00:00:00Z')
 result=run_primary_rows(source,binding,transport=lambda *a,**kw:deepcopy(response),capture=lambda e:deepcopy(capture))
 subjects=deepcopy(result['archiveCommands'][0]['primaryExtraction']['subjects'])
 extraction=dict(ruleVersion='primary-application-fields-v1',leadKey=binding['leadKey'],applicationRecordId=record_id,
  parentRecordId=700,subjects=subjects,contacts=[],confidenceCalculated=False,
  detailsStatus='NOT_RUN',contactsStatus='NOT_RUN',attachmentsStatus='NOT_RUN',
  structuredRow=dict(ruleVersion='official-structured-primary-fields-v1',capturedSource=dict(id=source_id,version=version),
   rowSelector='$[0]',**{k:deepcopy(recipe[k]) for k in ('idField','addressFields','unitField')}))
 if not subjects:extraction['structuredRow']['mappedFieldsOutcome']='EMPTY_MAPPED_FIELDS'
 original=dict(id=900,source_id=source_id,source_record_id=record_id,source_url=binding['url'],observed_at='2020-01-15T00:00:00Z',
  raw_hash=raw_hash,permission_status='PUBLIC_READ',permission_url=policy,actor_key='system:task150:old',
  raw_payload=dict(format='HTTP_RESPONSE_BODY_BASE64_V1',httpStatus=200,method='GET',kind='ORIGINAL',
   body=base64.b64encode(body).decode(),primaryExtraction=extraction))
 receipt=dict(id=1000,search_key='task150:old:lead39:PRIMARY',lead_id=39,source_id=source_id,evidence_record_id=900,
  outcome='FOUND' if subjects else 'NOT_FOUND',result_count=len(subjects),notes='PRIMARY_ARCHIVE_V1:sha256:'+'b'*64,
  actor_key=original['actor_key'],checked_at='2020-01-15T00:00:01Z')
 snapshot=dict(projectRef=manifest['projectRef'],organization=manifest['organization'],observedAt='2020-03-01T00:00:00Z',
  source=dict(source,latest=True),parent=deepcopy(parent),lead=dict(id=39,key=binding['leadKey'],regionKey=binding['regionKey'],
   parentRecordId=700,parentRecordHash=raw_hash,parentSourceRecordId=record_id,address=address,unit=None),originals=[original],receipts=[receipt])
 return manifest,result,body,snapshot

class ExistingReceiptTest(unittest.TestCase):
 def test_valid_historical_capture_needs_versioned_review_not_fake_current_receipt(self):
  a=list(fixture());source=a[0]['registry']['sources'][0];old=deepcopy(source);old.update(id=344,version=3)
  a[0]['registry']['sources'].append(old)
  a[3]['originals'][0]['raw_payload']['primaryExtraction']['structuredRow']['capturedSource']=dict(id=344,version=3)
  r=self.call(a)
  self.assertEqual(r['reason'],'HISTORICAL_CAPTURE_VERSION_REPLAY_REQUIRED')
  self.assertFalse(r['archiveCommitted']);self.assertNotIn('fingerprint',r)
 def test_chicago_legacy_single_id_in_is_exact_scope_only(self):
  from primary_existing_receipt import same_original_query
  from primary_source_rows import CHICAGO
  from urllib.parse import urlencode
  endpoint='https://data.cityofchicago.org/resource/ydr8-5enu.json'
  q={'$select':'permit_,street_name','$where':"permit_ = '100000001'",'$order':'permit_ ASC','$limit':'2'}
  current=endpoint+'?'+urlencode(q)
  legacy=endpoint+'?'+urlencode(dict(q,**{'$where':"permit_ in ('100000001')"}))
  self.assertTrue(same_original_query(legacy,current,CHICAGO,'100000001'))
  for changed in ("permit_ in ('100000001','100000002')","permit_ in ('100000002')","permit_ = '100000001' OR 1=1"):
   self.assertFalse(same_original_query(endpoint+'?'+urlencode(dict(q,**{'$where':changed})),current,CHICAGO,'100000001'))
  self.assertFalse(same_original_query(legacy+'&extra=1',current,CHICAGO,'100000001'))
  self.assertFalse(same_original_query(legacy.replace('data.cityofchicago.org','other.example'),current,CHICAGO,'100000001'))
  self.assertFalse(same_original_query(legacy,current,NYC,'100000001'))
 def call(self,a):return receipt_from_existing_original(a[0],a[1],original_body=a[2],snapshot=a[3])
 def test_three_fixed_sources_reuse_exact_existing_original_and_current_runner(self):
  for key in (NYC,CHICAGO,SEATTLE):
   for missing_parent in (False,True):
    with self.subTest(source=key,missing_parent=missing_parent):
     a=structured_fixture(key,missing_parent=missing_parent);before=deepcopy(a);receipt=self.call(a)
     self.assertTrue(receipt['archiveCommitted']);self.assertEqual(a,before)
     source=a[0]['registry']['sources'][0];command=a[1]['archiveCommands'][0]
     response={k:command['record'][k] for k in ('url','status','contentType','observedAt')};response['body']=a[2]
     repeated=run_primary_rows(source,a[0]['binding'],transport=lambda *a,**kw:response,capture=lambda e:command['captureReceipt'],receipt=receipt)
     self.assertEqual(repeated['outcome'],'UNCHANGED_ARCHIVED');self.assertEqual(repeated['archiveCommands'],[])
 def test_null_parent_requires_full_original_context_not_a_flag_or_derived_string(self):
  for key in (NYC,CHICAGO,SEATTLE):
   for change in (lambda a:a[0]['binding'].pop('originalSiteProof'),
    lambda a:a[0]['binding'].update(originalSiteProof={'verified':True}),
    lambda a:a[0]['binding']['originalSiteProof']['proof'].update(address='200 Other St'),
    lambda a:a[0]['binding']['originalSiteProof']['parent'].update(actor_key='system:modified'),
    lambda a:a[3]['parent']['raw_payload'].update(body=base64.b64encode(b'[]').decode()),
    lambda a:a[0]['binding'].update(unitNeedle='Suite 2')):
    a=list(structured_fixture(key,missing_parent=True));change(a)
    with self.subTest(source=key,change=str(change)):
     with self.assertRaises(ValueError):self.call(a)
 def test_all_fixed_source_contracts_and_latest_version_remain_required(self):
  for key in (CHICAGO,SEATTLE):
   for change in (lambda a:a[3]['source'].update(endpoint='https://other.example/data'),
    lambda a:a[0]['registry']['sources'][0]['configuration']['primaryContactRecipe'].update(addressFields=['guessed']),
    lambda a:a[0]['registry']['sources'].append(dict(a[0]['registry']['sources'][0],id=999,version=99)),
    lambda a:a[3]['source'].update(configurationHash='sha256:'+'0'*64)):
    a=list(structured_fixture(key));change(a)
    with self.assertRaises(ValueError):self.call(a)
 def test_chicago_seattle_empty_mapped_fields_need_exact_empty_db_receipt(self):
  for key in (CHICAGO,SEATTLE):
   a=list(structured_fixture(key,missing_parent=True,empty=True))
   self.assertTrue(self.call(a)['archiveCommitted'])
   a[3]['originals'][0]['raw_payload']['primaryExtraction']['structuredRow'].pop('mappedFieldsOutcome')
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_STORED_EMPTY_FIELD_PROOF'):self.call(a)
 def test_old_actor_and_observation_preserved_real_db_receipt_used(self):
  a=fixture();before=deepcopy(a);receipt=self.call(a)
  self.assertTrue(receipt['archiveCommitted']);self.assertEqual(receipt['fingerprint'],a[1]['fingerprint'])
  self.assertEqual(a,before)
  source=a[0]['registry']['sources'][0];binding=a[0]['binding'];command=a[1]['archiveCommands'][0]
  response={k:command['record'][k] for k in ('url','status','contentType','observedAt')};response['body']=a[2]
  r=run_primary_rows(source,binding,transport=lambda *a,**k:response,capture=lambda e:command['captureReceipt'],receipt=receipt)
  self.assertEqual(r['outcome'],'UNCHANGED_ARCHIVED');self.assertEqual(r['archiveCommands'],[])
 def test_missing_db_original_or_receipt_is_pending_not_archived(self):
  for field in ('originals','receipts'):
   a=list(fixture());a[3][field]=[];r=self.call(a)
   self.assertFalse(r['archiveCommitted']);self.assertEqual(r['outcome'],'EXISTING_ARCHIVE_PENDING')
   self.assertNotIn('fingerprint',r)
 def test_fake_fingerprint_flag_or_changed_run_command_cannot_pass(self):
  for change in [lambda a:a[1].update(fingerprint='sha256:'+'0'*64),
   lambda a:a[1]['archiveCommands'][0].update(actorKey='system:other'),
   lambda a:a[1]['archiveCommands'][0]['primaryExtraction']['subjects'].clear(),
   lambda a:a[1].update(archiveCommitted=True)]:
   a=list(fixture());change(a)
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_scope_source_config_permission_recipe_and_latest_rejected(self):
  changes=[lambda a:a[3].update(projectRef='wrong'),lambda a:a[3].update(organization='some-tenant'),
   lambda a:a[3]['source'].update(configurationHash='sha256:'+'d'*64),lambda a:a[3]['source'].update(latest=False),
   lambda a:a[3]['source'].update(permission='REVIEW_REQUIRED'),lambda a:a[3]['source'].update(version=3),
   lambda a:a[3]['source']['configuration']['primaryContactRecipe'].update(idField='wrong'),
   lambda a:a[0]['registry']['sources'].append(deepcopy(a[0]['registry']['sources'][0]))]
  for change in changes:
   a=list(fixture());change(a)
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_wrong_parent_hash_address_or_unit_rejected(self):
  changes=[lambda a:a[3]['parent'].update(id=701),lambda a:a[3]['parent'].update(raw_hash='sha256:'+'0'*64),
   lambda a:a[3]['parent'].update(source_record_id='B00000002-I1'),lambda a:a[3]['lead'].update(address='200 Other St'),
   lambda a:a[3]['parent'].update(unit='Suite 200')]
  for change in changes:
   a=list(fixture());change(a)
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_stored_original_bytes_url_source_or_subjects_must_match_actual(self):
  changes=[lambda d:d.update(raw_hash='sha256:'+'0'*64),lambda d:d.update(source_url=NYC_ENDPOINT+'?wrong'),
   lambda d:d.update(source_id=346),lambda d:d['raw_payload']['primaryExtraction']['subjects'].clear(),
   lambda d:d['raw_payload']['primaryExtraction']['structuredRow'].update(capturedSource=dict(id=345,version=3)),
   lambda d:d['raw_payload'].update(body=base64.b64encode(b'[]').decode()),
   lambda d:d['raw_payload']['primaryExtraction'].update(contacts=[{'channel':'PHONE'}]),
   lambda d:d.update(observed_at='2020-02-02T00:00:00Z')]
  for change in changes:
   a=list(fixture());change(a[3]['originals'][0])
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_receipt_must_refer_to_same_real_record_lead_source_and_subject_count(self):
  changes=[dict(evidence_record_id=901),dict(lead_id=40),dict(source_id=346),dict(result_count=2),dict(outcome='NOT_FOUND'),
   dict(actor_key='system:other'),dict(notes='fake'),dict(checked_at='2020-01-01T00:00:00Z')]
  for values in changes:
   a=list(fixture());a[3]['receipts'][0].update(values)
   with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_ambiguous_originals_or_conflicting_receipts_fail(self):
  a=list(fixture());a[3]['originals'].append(deepcopy(a[3]['originals'][0]))
  with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
 def test_empty_mapped_fields_need_actual_empty_proof_and_not_found_receipt(self):
  a=list(fixture());s=a[0]['registry']['sources'][0];binding=a[0]['binding'];old=a[1]['archiveCommands'][0]
  row=json.loads(a[2])[0]
  for key in ['applicant_first_name','applicant_last_name','applicant_business_name']:row.pop(key)
  body=json.dumps([row],sort_keys=True).encode();a[2]=body
  capture=deepcopy(old['captureReceipt']);capture.update(rawHash=digest(body),rawFile=digest(body)[7:]+'.response')
  response=dict(url=binding['url'],status=200,body=body,contentType='application/json',observedAt=old['record']['observedAt'])
  a[1]=run_primary_rows(s,binding,transport=lambda *a,**kw:response,capture=lambda e:capture)
  d=a[3]['originals'][0];d['raw_hash']=digest(body);d['raw_payload']['body']=base64.b64encode(body).decode()
  d['raw_payload']['primaryExtraction']['subjects']=[]
  d['raw_payload']['primaryExtraction']['structuredRow']['mappedFieldsOutcome']='EMPTY_MAPPED_FIELDS'
  a[3]['receipts'][0].update(result_count=0,outcome='NOT_FOUND')
  self.assertTrue(self.call(a)['archiveCommitted'])
  d['raw_payload']['primaryExtraction']['structuredRow'].pop('mappedFieldsOutcome')
  with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_STORED_EMPTY_FIELD_PROOF'):self.call(a)
  a=list(fixture());r=deepcopy(a[3]['receipts'][0]);r.update(id=1001,result_count=2);a[3]['receipts'].append(r)
  with self.assertRaisesRegex(ValueError,'PRIMARY_EXISTING_'):self.call(a)
