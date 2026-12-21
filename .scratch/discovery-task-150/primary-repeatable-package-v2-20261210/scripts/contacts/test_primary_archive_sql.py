"""Synthetic contracts for the reviewed primary archive SQL boundary; no IO."""
import base64
import copy
from hashlib import sha256
import unittest

from primary_archive_sql import render_primary_archive_sql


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


class PrimaryArchiveSQLTest(unittest.TestCase):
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
