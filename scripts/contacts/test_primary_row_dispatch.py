"""Control rows and exact captured bodies; no real personal/contact data."""
from copy import deepcopy
from hashlib import sha256
import json
from unittest import TestCase

from primary_row_dispatch import dispatch_primary_row


def inputs():
    row={'folderrsn':'12345','project_name':'100 Fixture St','suite':'Suite 1',
        'owner_full_name':'Fixture Owner','other_full_name':'Fixture Agent'}
    source={'id':7,'key':'TX-AUSTIN-PLAN-REVIEW','version':3,'status':'VERIFIED',
        'permission':'PUBLIC_READ','permissionUrl':'https://data.austintexas.gov/terms',
        'endpoint':'https://data.austintexas.gov/resource/n8ck-xkda.json',
        'configuration':{'primaryContactRecipe':{'kind':'AUSTIN_PLAN_REVIEW','idField':'folderrsn',
            'addressFields':['project_name'],'unitField':'suite'}}}
    record=record_for(source,row)
    binding={'leadId':1,'applicationRecordId':'12345','address':'100 Fixture St','unit':'Suite 1'}
    return source,record,row,binding


def record_for(source,row,**patch):
    body=json.dumps([row]).encode()
    return {'id':12,'sourceId':source['id'],'sourceKey':source['key'],'sourceVersion':source['version'],
        'recordId':next(row[k] for k in ('folderrsn','job_filing_number','permitnum','permit_','permit_nbr') if k in row),
        'url':source['endpoint']+'?$limit=1','status':200,'body':body,'rowIndex':0,
        'observedAt':'2026-12-08T08:00:00Z','rawHash':'sha256:'+sha256(body).hexdigest(),**patch}


class PrimaryRowDispatchTest(TestCase):
    def test_nyc_published_borough_suffix_matches_exact_structured_site(self):
        source,_,_,binding=inputs()
        source.update(key='us-ny-nyc-dob-now-job-application-filings',
                      endpoint='https://data.cityofnewyork.us/resource/w9ak-ipjd.json')
        source['configuration']['primaryContactRecipe'].update(kind='NYC_DOB_NOW',
            idField='job_filing_number',addressFields=['house_no','street_name'])
        row={'job_filing_number':'12345','house_no':'100','street_name':'Fictional St',
             'borough':'Manhattan','applicant_first_name':'Alex','applicant_last_name':'Fixture',
             'suite':'Suite 1'}
        binding.update(address='100 Fictional St, Manhattan')
        result=dispatch_primary_row(source,record_for(source,row),row,binding=binding)
        self.assertEqual(result['outcome'],'EXTRACTED')
        binding['address']='100 Fictional St, Brooklyn'
        with self.assertRaisesRegex(ValueError,'ADDRESS_BINDING_MISMATCH'):
            dispatch_primary_row(source,record_for(source,row),row,binding=binding)

    def nashville_inputs(self):
        source={'id':299,'key':'TN-NASHVILLE-APPLICATIONS','version':2,'status':'VERIFIED',
            'permission':'PUBLIC_READ','permissionUrl':'https://www.nashville.gov/terms',
            'endpoint':'https://services2.arcgis.com/Fixture/arcgis/rest/services/Applications/FeatureServer/0/query',
            'configuration':{'primaryContactRecipe':{'kind':'NASHVILLE_APPLICATION','idField':'Permit__',
                'addressFields':['Address']}}}
        row={'Permit__':'T2026000001','Address':'100 Fixture St',
             'Purpose':'Interior buildout for a new restaurant. POC: Alex Fixture 212-555-0140'}
        body=json.dumps({'features':[{'attributes':row}]}).encode()
        record={'id':42,'sourceId':299,'sourceKey':source['key'],'sourceVersion':2,
            'recordId':row['Permit__'],'url':source['endpoint']+'?f=json','status':200,'body':body,
            'rowIndex':0,'observedAt':'2026-12-08T08:00:00Z','rawHash':'sha256:'+sha256(body).hexdigest()}
        binding={'leadId':3,'applicationRecordId':row['Permit__'],'address':row['Address'],'unit':None}
        return source,record,row,binding

    def test_arcgis_original_poc_binds_exact_feature_and_keeps_unknown_authority(self):
        source,record,row,binding=self.nashville_inputs()
        result=dispatch_primary_row(source,record,row,binding=binding)
        self.assertEqual(result.get('outcome'),'EXTRACTED')
        primary=result['primaryExtraction']
        self.assertEqual(primary['provenance']['rowSelector'],'$.features[0].attributes')
        self.assertEqual(primary['subjects'][0]['role'],'PERMIT_CONTACT')
        self.assertEqual(primary['subjects'][0]['phone'],'212-555-0140')
        self.assertEqual(primary['subjects'][0]['buyerAuthority'],'UNKNOWN')
        self.assertEqual(primary['contacts'][0]['verificationMethod'],'PRIMARY_APPLICATION_RECORD')
        self.assertFalse(primary['confidenceCalculated'])
        self.assertEqual(result['pendingSurfaces'],['DETAIL','CONTACTS','ATTACHMENTS'])
        self.assertFalse(result['needsExternalLookup'])

    def test_existing_scanner_manifest_can_prove_its_real_unarchived_capture(self):
        source,record,row,binding=inputs()
        record.update(id=None,parentRecordId=12,captureReceipt={
            'captureCommitted':True,'rawHash':record['rawHash'],
            'rawFile':record['rawHash'][7:]+'.response','metadataFile':'manifest.json'})
        binding['parentRecordId']=12
        result=dispatch_primary_row(source,record,row,binding=binding)
        self.assertEqual(result['primaryExtraction']['provenance']['captureReceipt']['metadataFile'],'manifest.json')
        self.assertIsNone(result['primaryExtraction']['provenance']['recordId'])

    def test_arcgis_row_cannot_be_replaced_by_same_id_different_fields(self):
        source,record,row,binding=self.nashville_inputs()
        row['Purpose']='POC: Different Fixture 212-555-0141'
        with self.assertRaisesRegex(ValueError,'PRIMARY_ROW_CAPTURE_MISMATCH'):
            dispatch_primary_row(source,record,row,binding=binding)

    def test_arcgis_error_or_wrong_envelope_cannot_become_original_evidence(self):
        for payload in ({'error':{'code':403},'features':[]},[],{'features':{}},
                        {'features':[{'attributes':None}]},{'features':[{'other':{}}]}):
            source,record,row,binding=self.nashville_inputs()
            body=json.dumps(payload).encode();record.update(body=body,rawHash='sha256:'+sha256(body).hexdigest())
            with self.subTest(payload=payload),self.assertRaisesRegex(ValueError,'PRIMARY_ROW_CAPTURE_MISMATCH'):
                dispatch_primary_row(source,record,row,binding=binding)

    def test_historical_arcgis_without_observed_status_and_current_paused_source_are_not_publishable(self):
        source,record,row,binding=self.nashville_inputs();record.pop('status')
        with self.assertRaisesRegex(ValueError,'PRIMARY_ROW_CAPTURE_INVALID'):
            dispatch_primary_row(source,record,row,binding=binding)
        source,record,row,binding=self.nashville_inputs();source['status']='PAUSED'
        result=dispatch_primary_row(source,record,row,binding=binding)
        self.assertEqual(result['outcome'],'NOT_ALLOWED')
        self.assertNotIn('primaryExtraction',result);self.assertFalse(result['needsExternalLookup'])

    def test_known_recipe_preserves_name_only_roles_with_complete_record_provenance(self):
        s,r,row,b=inputs();result=dispatch_primary_row(s,r,row,binding=b)
        self.assertEqual(result.get('outcome'),'EXTRACTED')
        primary=result['primaryExtraction']
        self.assertEqual([v['role'] for v in primary['subjects']],['PROPERTY_OWNER','PERMIT_CONTACT'])
        self.assertEqual(primary['subjects'][1]['name'],'Fixture Agent')
        self.assertEqual(primary['subjects'][1]['fieldSelectors']['name'],'$.other_full_name')
        self.assertEqual(primary['contacts'],[]);self.assertEqual(primary['recordId'],'12345')
        self.assertEqual(primary['provenance']['recordId'],12)
        self.assertEqual(primary['provenance']['rowSelector'],'$[0]')
        self.assertEqual(primary['provenance']['rawHash'],r['rawHash'])
        self.assertEqual(result['pendingSurfaces'],['DETAIL','CONTACTS','ATTACHMENTS'])
        self.assertEqual(result['missingFields'],[]);self.assertFalse(result['needsExternalLookup'])
        self.assertNotIn('score',str(primary));self.assertFalse(primary['confidenceCalculated'])

    def test_private_unarchived_capture_never_borrows_parent_as_new_record_id(self):
        source,record,row,binding=inputs()
        record.update(id=None,parentRecordId=12,captureReceipt={
            'captureCommitted':True,'rawHash':record['rawHash'],
            'rawFile':record['rawHash'][7:]+'.response','metadataFile':'capture-3.json'})
        binding['parentRecordId']=12
        result=dispatch_primary_row(source,record,row,binding=binding)
        proof=result['primaryExtraction']['provenance']
        self.assertIsNone(proof['recordId'])
        self.assertEqual(proof['parentRecordId'],12)
        self.assertEqual(proof['captureReceipt'],record['captureReceipt'])
        self.assertEqual(proof['rawHash'],record['rawHash'])
        self.assertFalse(result['needsExternalLookup'])

    def test_transient_capture_requires_same_parent_and_actual_receipt_hash(self):
        from copy import deepcopy
        source,record,row,binding=inputs()
        record.update(id=None,parentRecordId=12,captureReceipt={
            'captureCommitted':True,'rawHash':record['rawHash'],
            'rawFile':record['rawHash'][7:]+'.response','metadataFile':'capture-3.json'})
        binding['parentRecordId']=12
        mutations=[lambda r,b:r.pop('captureReceipt'),
            lambda r,b:r['captureReceipt'].update(captureCommitted=False),
            lambda r,b:r['captureReceipt'].update(rawHash='sha256:'+'0'*64),
            lambda r,b:r['captureReceipt'].update(rawFile='../outside.response'),
            lambda r,b:r['captureReceipt'].update(metadataFile='../outside.json'),
            lambda r,b:b.update(parentRecordId=13),
            lambda r,b:(r.update(parentRecordId=1),b.update(parentRecordId=True)),
            lambda r,b:r.update(parentRecordId=True),
            lambda r,b:r.update(id=12)]
        for mutate in mutations:
            r,b=deepcopy(record),deepcopy(binding);mutate(r,b)
            with self.subTest(mutation=mutate),self.assertRaises(ValueError):
                dispatch_primary_row(source,r,row,binding=b)

    def test_all_existing_adapter_kinds_select_actual_fixed_fields_and_never_description_contacts(self):
        cases=[('NYC_DOB_NOW','us-ny-nyc-dob-now-job-application-filings','job_filing_number',
                {'applicant_first_name':'Alex','applicant_last_name':'Fixture'},['APPLICANT']),
            ('CHICAGO_PERMIT','us-il-chicago-issued-permits','permit_',
                {'contact_1_type':'OWNER','contact_1_name':'Fixture Owner'},['PROPERTY_OWNER']),
            ('SEATTLE_BUILDING','WA-SEATTLE-BUILDING-PERMITS','permitnum',
                {'contractorcompanyname':'Fixture Builder LLC'},['CONTRACTOR']),
            ('LOS_ANGELES_PERMIT','us-ca-los-angeles-submitted-building','permit_nbr',{},[])]
        for kind,key,idfield,fields,roles in cases:
            with self.subTest(kind=kind):
                s,_,_,b=inputs();s['key']=key
                s['configuration']['primaryContactRecipe'].update(kind=kind,idField=idfield)
                row={idfield:'12345','project_name':'100 Fixture St','suite':'Suite 1',**fields,
                    'phone':'2125550140','email':'help@example.invalid','description':'Call 2125550141'}
                r=record_for(s,row);result=dispatch_primary_row(s,r,row,binding=b)
                self.assertEqual(result.get('outcome'),'EXTRACTED')
                self.assertEqual([v['role'] for v in result['primaryExtraction']['subjects']],roles)
                self.assertEqual(result['primaryExtraction']['contacts'],[])
                self.assertTrue(all(v['phone'] is None and v['email'] is None for v in result['primaryExtraction']['subjects']))

    def test_unknown_kind_and_missing_recipe_are_explicitly_not_configured(self):
        for config in ({},{'primaryContactRecipe':{'kind':'FUTURE_FEED'}}):
            s,r,row,b=inputs();s['configuration']=config
            result=dispatch_primary_row(s,r,row,binding=b)
            self.assertEqual(result.get('outcome'),'NOT_CONFIGURED')
            self.assertNotIn('primaryExtraction',result)
            self.assertFalse(result['needsExternalLookup'])

    def test_cross_source_key_id_version_and_wrong_id_field_cannot_bind_a_primary(self):
        cases=[('source','key','wrong-source'),('source','id',True),('source','version',0),
            ('record','sourceId',8),('record','sourceKey','wrong-source'),('record','sourceVersion',4),
            ('record','id',True),('record','recordId','99999'),('binding','applicationRecordId','99999')]
        for target,key,value in cases:
            with self.subTest(target=target,key=key):
                s,r,row,b=inputs();{'source':s,'record':r,'binding':b}[target][key]=value
                with self.assertRaises(ValueError):dispatch_primary_row(s,r,row,binding=b)
        s,r,row,b=inputs();s['configuration']['primaryContactRecipe']['idField']='other_full_name'
        with self.assertRaisesRegex(ValueError,'PRIMARY_ROW_ID_FIELD_MISMATCH'):dispatch_primary_row(s,r,row,binding=b)

    def test_supplied_row_must_equal_exact_index_inside_real_hashed_json(self):
        for patch in ({'rowIndex':1},{'rowIndex':True},{'rawHash':'sha256:'+'0'*64}):
            s,r,row,b=inputs();r.update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):dispatch_primary_row(s,r,row,binding=b)
        s,r,row,b=inputs();row['owner_full_name']='Spoofed Fixture'
        with self.assertRaisesRegex(ValueError,'PRIMARY_ROW_CAPTURE_MISMATCH'):dispatch_primary_row(s,r,row,binding=b)

    def test_address_and_unit_must_match_explicit_recipe_fields_not_description_text(self):
        for patch in ({'address':'101 Fixture St'},{'unit':'Suite 2'},{'unit':'Suite 10'}):
            s,r,row,b=inputs();b.update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):dispatch_primary_row(s,r,row,binding=b)
        s,r,row,b=inputs();s['configuration']['primaryContactRecipe']['addressFields']=['description']
        with self.assertRaises(ValueError):dispatch_primary_row(s,r,row,binding=b)

    def test_recipe_without_unit_mapping_cannot_confirm_a_unit_binding(self):
        s,r,row,b=inputs();del s['configuration']['primaryContactRecipe']['unitField']
        with self.assertRaisesRegex(ValueError,'PRIMARY_ROW_UNIT_BINDING_REQUIRED'):dispatch_primary_row(s,r,row,binding=b)

    def test_source_permission_or_lifecycle_blocks_extraction_without_zero_contact_claim(self):
        for patch in ({'permission':'NOT_ALLOWED'},{'permission':'REVIEW_REQUIRED'},{'status':'PAUSED'}):
            s,r,row,b=inputs();s.update(patch)
            result=dispatch_primary_row(s,r,row,binding=b)
            self.assertEqual(result.get('outcome'),'NOT_ALLOWED');self.assertNotIn('primaryExtraction',result)
            self.assertEqual(result['missingFields'],[]);self.assertFalse(result['needsExternalLookup'])

    def test_only_feed_review_and_all_actual_surfaces_complete_can_enable_missing_field_work(self):
        s,r,row,b=inputs();b['surfaces']={'DETAIL':'READ','CONTACTS':'READ','ATTACHMENTS':'NO_VISIBLE_LINKS'}
        result=dispatch_primary_row(s,r,row,binding=b)
        self.assertFalse(result['needsExternalLookup']);self.assertEqual(result['missingFields'],[])
        s['configuration']['primaryContactRecipe']['feedFieldsReviewed']=True
        result=dispatch_primary_row(s,r,row,binding=b)
        self.assertEqual(result['missingFields'],['phone','email']);self.assertTrue(result['needsExternalLookup'])
        self.assertEqual(result['primaryExtraction'].get('missingFields'),['phone','email'])
        self.assertTrue(result['primaryExtraction'].get('needsExternalLookup'))
        self.assertFalse(result['aiFallbackAllowed']);self.assertEqual(result['pendingSurfaces'],[])
        for surface in b['surfaces']:
            for status in ('NOT_RUN','UNAVAILABLE','NOT_ALLOWED'):
                with self.subTest(surface=surface,status=status):
                    patched=deepcopy(b);patched['surfaces'][surface]=status
                    result=dispatch_primary_row(s,r,row,binding=patched)
                    self.assertFalse(result['needsExternalLookup']);self.assertEqual(result['missingFields'],[])
                    self.assertEqual(result['pendingSurfaces'],[surface])

    def test_invalid_time_body_status_or_endpoint_provenance_is_not_accepted(self):
        for patch in ({'observedAt':'2026-12-08T08:00:00'},{'status':403},
                {'url':'https://attacker.invalid/rows.json'},{'body':b'not json'}):
            s,r,row,b=inputs();r.update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):dispatch_primary_row(s,r,row,binding=b)
