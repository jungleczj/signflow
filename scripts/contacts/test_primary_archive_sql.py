"""Synthetic contracts for the reviewed primary archive SQL boundary; no IO."""
import base64
import copy
from hashlib import sha256
import json
import re
import unittest

from primary_archive_sql import render_primary_archive_sql
from primary_source_rows import NYC, CHICAGO, parse_source_row


def manifest():
    def record(kind, key, url, body):
        return {'kind': kind, 'recordId': key, 'url': url, 'httpStatus': 200,
                'observedAt': '2026-12-09T08:00:00Z', 'rawHash': 'sha256:' + sha256(body).hexdigest(),
                'bodyBase64': base64.b64encode(body).decode()}
    original = record('ORIGINAL', 'TABS2026999999',
                      'https://www.tdlr.texas.gov/TABS/Projects/TABS2026999999', b'original fixture')
    original.update(parentRecordId=30, subjects=[{
        'role': 'TENANT', 'name': 'Fixture Tenant', 'phone': '2125550140', 'email': None,
        'fieldSelectors': {'name': 'tenant/name', 'phone': 'tenant/phone'}},
        {'role': 'APPLICANT', 'name': 'Fixture Applicant', 'phone': None, 'email': None,
         'fieldSelectors': {'name': 'applicant/name'}}])
    return {'projectRef': 'cqgahycxekkmjgowwldo', 'organization': 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
            'actorKey': 'system:task150:fixture', 'intentKey': 'task150:fixture:primary:1',
            'lead': {'id': 20, 'key': 'FIXTURE:LEAD', 'parentRecordId': 30,
                     'parentRecordHash': 'sha256:' + 'a' * 64, 'parentSourceRecordId': 'FIXTURE:PERMIT',
                     'address': '100 Fictional St', 'unit': None},
            'source': {'id': 10, 'key': 'contact:tdlr-tenant', 'version': 2,
                       'configurationHash': 'sha256:' + 'b' * 64, 'status': 'VERIFIED',
                       'permissionStatus': 'REVIEW_REQUIRED', 'permissionUrl': None},
            'permission': {'url': 'https://www.tdlr.texas.gov/terms', 'basis': 'Reviewed official policy and robots',
                           'robotsRecordId': 'FIXTURE:ROBOTS', 'policyRecordId': 'FIXTURE:POLICY'},
            'recipe': {'kind': 'TDLR_TABS', 'ruleVersion': 'primary-application-fields-v1',
                       'noConfidenceCalculation': True},
            'records': [original,
                        record('ROBOTS', 'FIXTURE:ROBOTS', 'https://www.tdlr.texas.gov/robots.txt', b'User-agent: *\nDisallow:\n'),
                        record('POLICY', 'FIXTURE:POLICY', 'https://www.tdlr.texas.gov/terms', b'Public policy fixture')],
            'tuples': [{'mode': 'INSERT', 'candidateKey': 'FIXTURE:TENANT:PHONE', 'kind': 'PERSON',
                        'subjectIndex': 0, 'name': 'Fixture Tenant', 'businessName': None, 'role': 'TENANT',
                        'channel': 'PHONE', 'value': '2125550140', 'fieldSelector': 'tenant/phone'}]}


def nyc_manifest():
    data=manifest();host='https://data.cityofnewyork.us'
    row={'job_filing_number':'F01400000-I1','house_no':'100','street_name':'Fictional St',
         'applicant_first_name':'Fixture','applicant_last_name':'Architect',
         'applicant_professional_title':'RA','owner_s_business_name':'Fixture Property LLC'}
    data['lead']['parentSourceRecordId']=row['job_filing_number']
    data['lead']['regionId']=65
    data['discoveryCopy']={'regionId':65,'routes':[{'regionId':65,'purpose':'DISCOVER','priority':10,
        'coverageScope':'Fixture NYC discovery scope'}], 'fieldMappings':[{'sourceField':'job_filing_number',
        'canonicalField':'permit_number','dataType':'text','semantics':'Fixture original permit identifier'}]}
    data['source'].update(key=NYC,permissionStatus='PUBLIC_READ',permissionUrl=host+'/stories/s/Terms-of-Use/k9k7-3cje',
                          endpoint=host+'/resource/w9ak-ipjd.json')
    data['permission']['url']=data['source']['permissionUrl']
    data['recipe']={'kind':'NYC_DOB_NOW','ruleVersion':'primary-application-fields-v1','noConfidenceCalculation':True,
                    'idField':'job_filing_number','addressFields':['house_no','street_name'],
                    'unitField':'apt_condo_no_s','feedFieldsReviewed':True}
    body=json.dumps([row],sort_keys=True).encode();original=data['records'][0]
    original.update(recordId=row['job_filing_number'],url=data['source']['endpoint']+'?$limit=1',rowIndex=0,
                    bodyBase64=base64.b64encode(body).decode(),rawHash='sha256:'+sha256(body).hexdigest(),
                    subjects=parse_source_row(NYC,row)['subjects'],capturedSource={'id':9,'version':1},
                    surfaces={s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')})
    data['records'][1]['url']=host+'/robots.txt'
    data['records'][2]['url']=data['permission']['url']
    data['tuples']=[]
    return data


def chicago_manifest():
    data=nyc_manifest();endpoint='https://data.cityofchicago.org/resource/ydr8-5enu.json'
    policy='https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html'
    row={'permit_':'100000001','street_number':'100','street_direction':'S','street_name':'FICTIONAL ST',
         'contact_1_type':'OWNER','contact_1_name':'Fixture Owner',
         'contact_2_type':'GENERAL CONTRACTOR','contact_2_name':'Fixture Builder'}
    data['source'].update(key=CHICAGO,endpoint=endpoint,permissionUrl=policy)
    data['permission']['url']=policy
    data['lead'].update(address='100 S FICTIONAL ST',parentSourceRecordId=row['permit_'],regionId=27)
    data['recipe']={'kind':'CHICAGO_PERMIT','ruleVersion':'primary-application-fields-v1',
        'noConfidenceCalculation':True,'idField':'permit_',
        'addressFields':['street_number','street_direction','street_name'],'unitField':None,'feedFieldsReviewed':True}
    data['discoveryCopy']['regionId']=27
    data['discoveryCopy']['routes']=[{'regionId':27,'purpose':purpose,'priority':10,
        'coverageScope':'Fixture Chicago captured scope'} for purpose in ('DISCOVER','SIGN_EXCLUSION')]
    data['discoveryCopy']['fieldMappings'][0]['sourceField']='permit_'
    body=json.dumps([row],sort_keys=True).encode()
    data['records'][0].update(recordId=row['permit_'],url=endpoint+'?$limit=2',bodyBase64=base64.b64encode(body).decode(),
        rawHash='sha256:'+sha256(body).hexdigest(),subjects=parse_source_row(CHICAGO,row)['subjects'])
    data['records'][1]['url']='https://data.cityofchicago.org/robots.txt'
    data['records'][2]['url']=policy
    return data


class PrimaryArchiveSQLTest(unittest.TestCase):
    def test_legacy_nonempty_original_payload_is_not_changed_by_empty_field_support(self):
        sql=render_primary_archive_sql(nyc_manifest())
        self.assertNotIn('"mappedFieldsOutcome"',sql)

    def test_empty_bound_structured_fields_archive_evidence_with_limited_zero_receipt(self):
        data=nyc_manifest();row={'job_filing_number':'F01400000-I1','house_no':'100','street_name':'Fictional St'}
        body=json.dumps([row],sort_keys=True).encode()
        data['records'][0].update(bodyBase64=base64.b64encode(body).decode(),
            rawHash='sha256:'+sha256(body).hexdigest(),subjects=[])
        sql=render_primary_archive_sql(data)
        self.assertIn("receipt_outcome:=case when receipt_count=0 then 'NOT_FOUND' else 'FOUND' end",sql)
        self.assertIn('ns.id,receipt_outcome,statement_timestamp()',sql)
        self.assertIn('"EMPTY_MAPPED_FIELDS"',sql)
        invalid=manifest();invalid['records'][0]['subjects']=[];invalid['tuples']=[]
        with self.assertRaises(ValueError):render_primary_archive_sql(invalid)

    def test_seattle_original_company_is_contractor_not_a_named_buyer(self):
        from primary_source_rows import SEATTLE
        data=nyc_manifest();host='https://data.seattle.gov'
        row={'permitnum':'7000000-CN','originaladdress1':'100 Fictional St',
             'contractorcompanyname':'Fixture Construction LLC'}
        data['source'].update(key=SEATTLE,endpoint=host+'/resource/76t5-zqzr.json',permissionUrl=host+'/d/76t5-zqzr')
        data['permission']['url']=data['source']['permissionUrl']
        data['recipe']={'kind':'SEATTLE_BUILDING','ruleVersion':'primary-application-fields-v1',
            'noConfidenceCalculation':True,'idField':'permitnum','addressFields':['originaladdress1'],
            'unitField':None,'feedFieldsReviewed':True}
        data['lead'].update(parentSourceRecordId=row['permitnum'],regionId=95)
        data['discoveryCopy']['regionId']=95
        data['discoveryCopy']['routes'][0]['regionId']=95
        data['discoveryCopy']['fieldMappings'][0]['sourceField']='permitnum'
        body=json.dumps([row],sort_keys=True).encode()
        data['records'][0].update(recordId=row['permitnum'],url=data['source']['endpoint']+'?$limit=2',
            bodyBase64=base64.b64encode(body).decode(),rawHash='sha256:'+sha256(body).hexdigest(),
            subjects=parse_source_row(SEATTLE,row)['subjects'])
        data['records'][1]['url']=host+'/robots.txt';data['records'][2]['url']=data['permission']['url']
        sql=render_primary_archive_sql(data)
        self.assertIn('"SEATTLE_BUILDING"',sql);self.assertIn('"CONTRACTOR"',sql)
        self.assertIn('PRIMARY_DISCOVERY_COPY_DRIFT',sql)
        self.assertIn("in ('NYC_DOB_NOW','CHICAGO_PERMIT','SEATTLE_BUILDING') then",sql)
        self.assertIn("in ('CHICAGO_PERMIT','SEATTLE_BUILDING') and purpose='SIGN_EXCLUSION'",sql)
        self.assertEqual(data['tuples'],[])
        bad=copy.deepcopy(data);bad['records'][0]['subjects'][0]['role']='TENANT'
        with self.assertRaises(ValueError):render_primary_archive_sql(bad)

    def test_chicago_original_preserves_issued_scope_roles_and_both_existing_routes(self):
        data=chicago_manifest();sql=render_primary_archive_sql(data)
        self.assertIn('"CHICAGO_PERMIT"',sql)
        self.assertIn('"PROPERTY_OWNER"',sql);self.assertIn('"CONTRACTOR"',sql)
        self.assertIn('"SIGN_EXCLUSION"',sql)
        self.assertIn('PRIMARY_CAPTURE_SOURCE_DRIFT',sql)
        self.assertIn('PRIMARY_DISCOVERY_COPY_DRIFT',sql)
        for mutate in (lambda d:d['source'].update(permissionUrl='https://other.invalid/terms'),
                       lambda d:d['records'][2].update(url='https://data.cityofchicago.org/terms'),
                       lambda d:d['records'][0]['subjects'][0].update(name='Other Fixture'),
                       lambda d:d['discoveryCopy']['routes'][1].update(purpose='OTHER')):
            invalid=copy.deepcopy(data);mutate(invalid)
            with self.subTest(mutation=mutate),self.assertRaises(ValueError):render_primary_archive_sql(invalid)
    def test_nyc_new_version_preserves_pinned_discovery_route_and_field_mappings(self):
        sql=render_primary_archive_sql(nyc_manifest())
        for fact in ('PRIMARY_DISCOVERY_COPY_DRIFT','insert into private.discovery_field_mappings',
                     'insert into private.discovery_region_source_routes',"purpose='DISCOVER'"):
            self.assertTrue(fact in sql,fact+' must preserve current NYC scanner readiness')
        for patch in ({'routes':[]},{'regionId':66},{'fieldMappings':[]},
                      {'routes':[{'regionId':65,'purpose':'CONTACT','priority':10,'coverageScope':'Wrong route'}]}):
            data=nyc_manifest();data['discoveryCopy'].update(patch)
            with self.subTest(patch=patch),self.assertRaisesRegex(ValueError,'NYC_DISCOVERY_COPY'):
                render_primary_archive_sql(data)

    def test_service_role_never_row_locks_immutable_source_record_or_receipt_tables(self):
        for data in (manifest(),nyc_manifest()):
            sql=render_primary_archive_sql(data)
            for table in ('source_catalog','records','contact_searches'):
                locked=re.search(r'from private\.discovery_'+table+r'\b[^;]*\bfor\s+(share|update)\b',sql,re.I)
                self.assertFalse(bool(locked),table+' is immutable; use advisory lock and CAS')
            self.assertIn('perform pg_advisory_xact_lock',sql)
            self.assertIn('perform 1 from private.discovery_leads',sql)

    def test_nyc_original_json_roles_are_byte_bound_archival_subjects_with_preserved_capture_version(self):
        data=nyc_manifest();before=copy.deepcopy(data);sql=render_primary_archive_sql(data)
        self.assertEqual(data,before);self.assertEqual(sql,render_primary_archive_sql(before))
        for fact in ('Fixture Architect','Fixture Property LLC','"rowSelector":"$[0]"',
                     '"capturedSource":{"id":9,"version":1}', 'PRIMARY_CAPTURE_SOURCE_DRIFT',
                     '"detailsStatus":"NOT_RUN"','"contactsStatus":"NOT_RUN"',
                     '"attachmentsStatus":"NOT_RUN"','"confidenceCalculated":false'):
            self.assertIn(fact,sql)
        self.assertIn('insert into private.discovery_source_catalog',sql)
        self.assertNotIn('"channel":"PHONE"',sql);self.assertNotIn('"channel":"EMAIL"',sql)

    def test_nyc_refuses_changed_literal_roles_names_selectors_or_invented_contact(self):
        for patch in ({'name':'Other Fixture'},{'role':'TENANT'},{'phone':'2125550140'},
                      {'fieldSelectors':{'name':'$.description'}},{'confidence':100}):
            data=nyc_manifest();data['records'][0]['subjects'][0].update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):render_primary_archive_sql(data)

    def test_nyc_requires_exact_row_identifier_site_unit_and_unread_surface_proof(self):
        for target,patch in (('lead',{'parentSourceRecordId':'OTHER-I1'}),('lead',{'address':'101 Fictional St'}),
                             ('lead',{'unit':'Suite 2'}),('original',{'rowIndex':True}),
                             ('original',{'rowIndex':1}),('original',{'capturedSource':{'id':0,'version':1}}),
                             ('original',{'surfaces':{'DETAIL':'READ','CONTACTS':'READ','ATTACHMENTS':'READ'}})):
            data=nyc_manifest();(data['lead'] if target=='lead' else data['records'][0]).update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):render_primary_archive_sql(data)

    def test_nyc_refuses_other_datasets_non_public_source_and_unreviewed_recipe_mapping(self):
        for target,patch in (('original',{'url':'https://data.cityofnewyork.us/resource/other.json'}),
                             ('source',{'permissionStatus':'REVIEW_REQUIRED'}),
                             ('recipe',{'idField':'other_id'}),('recipe',{'addressFields':['job_description']}),
                             ('recipe',{'unitField':'work_on_floor'}),('recipe',{'feedFieldsReviewed':False})):
            data=nyc_manifest();(data['records'][0] if target=='original' else data[target]).update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):render_primary_archive_sql(data)

    def test_nyc_rejects_ambiguous_duplicate_ids_invalid_envelope_and_unread_original(self):
        for payload in ({'error':'unavailable'},[],[None],
                        [dict(job_filing_number='F01400000-I1',house_no='100',street_name='Fictional St')]*2):
            data=nyc_manifest();body=json.dumps(payload).encode();data['records'][0].update(
                bodyBase64=base64.b64encode(body).decode(),rawHash='sha256:'+sha256(body).hexdigest())
            with self.subTest(payload=payload),self.assertRaises(ValueError):render_primary_archive_sql(data)
        data=nyc_manifest();data['records'][0]['httpStatus']=503
        with self.assertRaises(ValueError):render_primary_archive_sql(data)

    def test_nyc_exact_unit_binding_and_reviewed_version_reuse_do_not_rewrite_source(self):
        data=nyc_manifest();original=data['records'][0]
        rows=json.loads(base64.b64decode(original['bodyBase64']));rows[0]['apt_condo_no_s']='Suite 4'
        body=json.dumps(rows).encode();original.update(bodyBase64=base64.b64encode(body).decode(),
            rawHash='sha256:'+sha256(body).hexdigest())
        data['lead']['unit']='Suite 4';data['sourceMode']='REUSE_CURRENT_VERSION'
        sql=render_primary_archive_sql(data)
        self.assertNotIn('insert into private.discovery_source_catalog',sql)
        self.assertIn('PRIMARY_REUSE_RECIPE_DRIFT',sql)
        self.assertIn('PRIMARY_CAPTURE_SOURCE_DRIFT',sql)
        data['records']=[data['records'][1],data['records'][2],original]
        self.assertIn('PRIMARY_CAPTURE_SOURCE_DRIFT',render_primary_archive_sql(data))
        data['lead']['unit']='Suite 5'
        with self.assertRaisesRegex(ValueError,'UNIT_BINDING'):render_primary_archive_sql(data)

    def test_renders_deterministically_without_mutating_reviewed_input(self):
        data = manifest(); before = copy.deepcopy(data)
        sql = render_primary_archive_sql(data)
        self.assertEqual(sql, render_primary_archive_sql(before))
        self.assertEqual(data, before)
        self.assertTrue(sql.startswith('begin isolation level serializable;'))
        self.assertTrue(sql.endswith('commit;\n'))
        self.assertIn('Fixture Applicant', sql)

    def test_rejects_wrong_scope_project_actor_or_unbounded_commands(self):
        for patch in ({'projectRef': 'other'}, {'organization': 'tenant:7'}, {'actorKey': 'user:1'},
                      {'intentKey': ''}, {'records': []}, {'tuples': []},
                      {'records': manifest()['records'] * 2}, {'tuples': manifest()['tuples'] * 5}):
            with self.subTest(keys=list(patch)), self.assertRaises(ValueError):
                render_primary_archive_sql({**manifest(), **patch})

    def test_refuses_unread_malformed_future_or_non_utc_response(self):
        for patch in ({'httpStatus': 302}, {'httpStatus': None}, {'bodyBase64': 'bad!'},
                      {'rawHash': 'sha256:' + '0' * 64}, {'observedAt': '2999-01-01T00:00:00Z'},
                      {'observedAt': '2026-12-09T08:00:00'}, {'url': 'https://merchant.example/original'},
                      {'parentRecordId': 999}):
            with self.subTest(keys=list(patch)), self.assertRaises(ValueError):
                data=manifest(); data['records'][0].update(patch); render_primary_archive_sql(data)

    def test_name_only_original_subjects_are_archived_without_inventing_channel_candidates(self):
        data=manifest(); data['tuples']=[]
        data['records'][0]['subjects'][0]['phone']=None
        data['records'][0]['subjects'][0]['fieldSelectors'].pop('phone')
        sql=render_primary_archive_sql(data)
        self.assertIn('Fixture Tenant',sql);self.assertIn('Fixture Applicant',sql)
        self.assertIn('PRIMARY_RECEIPT_DRIFT',sql)
        self.assertIn('jsonb_array_length(value->\'subjects\')',sql)

    def test_original_contact_fields_cannot_be_silently_dropped_from_archive_commands(self):
        data=manifest();data['records'][0]['subjects'][1].update(
            email='applicant@example.invalid',fieldSelectors={'name':'applicant/name','email':'applicant/email'})
        with self.assertRaisesRegex(ValueError,'CONTACT_TUPLES_MISSING'):
            render_primary_archive_sql(data)

    def test_real_missing_robots_file_is_preserved_as_404_and_does_not_become_a_fake_200(self):
        data=manifest();r=data['records'][1];body=b''
        r.update(httpStatus=404,bodyBase64=base64.b64encode(body).decode(),rawHash='sha256:'+sha256(body).hexdigest())
        sql=render_primary_archive_sql(data)
        self.assertIn('"httpStatus":404',sql)
        for status in (401,403,429,500):
            broken=copy.deepcopy(data);broken['records'][1]['httpStatus']=status
            with self.subTest(status=status),self.assertRaises(ValueError):render_primary_archive_sql(broken)

    def test_refuses_cross_subject_role_value_or_selector_and_fake_scores(self):
        for patch in ({'subjectIndex': 1}, {'role': 'PROPERTY_OWNER'}, {'name': 'Other Fixture'},
                      {'value': '2125550199'}, {'fieldSelector': 'applicant/phone'},
                      {'score': 100}, {'confidence': 1}, {'channel': 'WHATSAPP'}):
            with self.subTest(keys=list(patch)), self.assertRaises(ValueError):
                data=manifest(); data['tuples'][0].update(patch); render_primary_archive_sql(data)

    def test_requires_exact_permission_records_and_current_source_fingerprint(self):
        for mutate in (lambda d: d['permission'].update(robotsRecordId='MISSING'),
                       lambda d: d['permission'].update(url='https://merchant.example/policy'),
                       lambda d: d['source'].update(configurationHash='unknown'),
                       lambda d: d['source'].update(version=True),
                       lambda d: d['recipe'].update(kind='FARGO_PERMIT')):
            data=manifest(); mutate(data)
            with self.assertRaises(ValueError): render_primary_archive_sql(data)

    def test_upgrade_requires_exact_old_tuple_suppression_and_confidence(self):
        data=manifest(); item=data['tuples'][0]; item['mode']='UPGRADE'
        with self.assertRaises(ValueError): render_primary_archive_sql(data)
        item['expected']={'candidateId': 40, 'role': item['role'], 'identityRecordId': 50,
                          'verificationMethod': 'EXTERNAL_MULTISOURCE', 'name': item['name'],
                          'value': item['value'], 'suppressionStatus': 'SUPPRESSED', 'confidenceLevel': 'CORROBORATED'}
        sql=render_primary_archive_sql(data)
        self.assertIn('SUPPRESSED', sql)
        for key in ('candidateId', 'role', 'identityRecordId', 'verificationMethod', 'name', 'value',
                    'suppressionStatus', 'confidenceLevel'):
            invalid=copy.deepcopy(data); del invalid['tuples'][0]['expected'][key]
            with self.subTest(key=key), self.assertRaises(ValueError): render_primary_archive_sql(invalid)

    def test_generated_sql_guards_drift_cas_receipt_and_postconditions(self):
        sql=render_primary_archive_sql(manifest())
        for guard in ('PRIMARY_SOURCE_DRIFT', 'PRIMARY_LEAD_DRIFT', 'PRIMARY_RECORD_DRIFT',
                      'PRIMARY_CANDIDATE_CAS', 'PRIMARY_RECEIPT_DRIFT', 'PRIMARY_PROOF_MISMATCH',
                      'PRIMARY_EVIDENCE_MISMATCH', 'PRIMARY_CANDIDATE_POSTCONDITION'):
            self.assertIn(guard, sql)
        self.assertNotIn('delete from', sql.lower())
        self.assertNotIn('create table', sql.lower())
        self.assertNotIn('update private.discovery_source_catalog', sql.lower())
        self.assertNotIn('update private.discovery_records', sql.lower())
        self.assertNotIn('set suppression_status', sql.lower())

    def test_sql_literal_cannot_close_the_dollar_block(self):
        data=manifest(); data['permission']['basis']="public '$primary$; select 'x' --"
        sql=render_primary_archive_sql(data)
        self.assertIn("public ''$primary$; select ''x'' --", sql)
        delimiters=[part for part in sql.split() if part.startswith('$primary_')]
        self.assertEqual(len(delimiters), 2)

    def test_reuses_a_reviewed_source_without_rendering_source_insert(self):
        data=manifest(); data['sourceMode']='REUSE_CURRENT_VERSION'
        data['source'].update(permissionStatus='PUBLIC_READ', permissionUrl=data['permission']['url'])
        sql=render_primary_archive_sql(data)
        self.assertNotIn('insert into private.discovery_source_catalog', sql)
        self.assertIn('PRIMARY_REUSE_RECIPE_DRIFT', sql)
        data['source']['permissionStatus']='REVIEW_REQUIRED'
        with self.assertRaises(ValueError): render_primary_archive_sql(data)

    def test_supports_only_an_exact_explicit_original_role_mapping(self):
        data=manifest(); item=data['tuples'][0]; item['mode']='UPGRADE'
        item['expected']={'candidateId':40, 'role':'TENANT; authority unknown', 'identityRecordId':50,
                          'verificationMethod':'EXTERNAL_MULTISOURCE', 'name':item['name'], 'value':item['value'],
                          'suppressionStatus':'CLEAR', 'confidenceLevel':'VERIFIED_IDENTITY_CHANNEL'}
        with self.assertRaises(ValueError): render_primary_archive_sql(data)
        item['originalRoleMapping']={'from':item['expected']['role'], 'to':item['role'],
                                     'basis':'Exact original section and unchanged name/channel; no buyer upgrade'}
        self.assertIn('TENANT; authority unknown', render_primary_archive_sql(data))
        item['originalRoleMapping']['from']='TENANT'
        with self.assertRaises(ValueError): render_primary_archive_sql(data)

    def test_rejects_duplicate_subject_channels_and_denied_original_robots(self):
        data=manifest(); data['tuples'].append({**data['tuples'][0], 'candidateKey':'OTHER:KEY'})
        with self.assertRaises(ValueError): render_primary_archive_sql(data)
        data=manifest(); record=data['records'][1]; body=b'User-agent: *\nDisallow: /TABS/\n'
        record.update(bodyBase64=base64.b64encode(body).decode(), rawHash='sha256:'+sha256(body).hexdigest())
        with self.assertRaisesRegex(ValueError, 'ROBOTS_DENIED'): render_primary_archive_sql(data)

    def test_exact_contact_route_is_bounded_and_previous_upgrade_facts_are_archived(self):
        data=manifest(); data['lead']['regionId']=87
        data['route']={'purpose':'CONTACT', 'priority':10, 'coverageScope':'Exact TABS parent/site binding'}
        data['tuples'][0].update(mode='UPGRADE', expected={'candidateId':40, 'role':'TENANT',
            'identityRecordId':50, 'verificationMethod':'EXTERNAL_MULTISOURCE', 'name':'Fixture Tenant',
            'value':'2125550140', 'suppressionStatus':'CLEAR', 'confidenceLevel':'VERIFIED_IDENTITY_CHANNEL'})
        sql=render_primary_archive_sql(data)
        self.assertIn('previousCandidates', sql)
        self.assertIn('PRIMARY_ROUTE_DRIFT', sql)
        self.assertIn('insert into private.discovery_region_source_routes', sql)
        for patch in ({'purpose':'DISCOVER'}, {'priority':-1}, {'priority':True}, {'coverageScope':''}):
            broken=copy.deepcopy(data); broken['route'].update(patch)
            with self.subTest(patch=patch), self.assertRaises(ValueError): render_primary_archive_sql(broken)


if __name__ == '__main__': unittest.main()
