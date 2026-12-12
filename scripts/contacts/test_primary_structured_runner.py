"""Synthetic NYC original JSON runner contracts; no network or personal data."""
from copy import deepcopy
from hashlib import sha256
import json
from unittest import TestCase
from urllib.parse import parse_qs, urlsplit

from primary_archive_sql import NYC_ENDPOINT, NYC_POLICY, NYC_RECIPE
from primary_source_rows import NYC, CHICAGO
from primary_structured_runner import primary_row_request, run_primary_rows


def source():
    return {'id':345,'key':NYC,'version':4,'status':'VERIFIED','permission':'PUBLIC_READ',
            'permissionUrl':NYC_POLICY,'endpoint':NYC_ENDPOINT,
            'configuration':{'primaryContactRecipe':deepcopy(NYC_RECIPE)}}


def binding():
    value={'leadId':39,'leadKey':'FIXTURE:LEAD:39','regionKey':'US:NY:CITY:NEW_YORK_CITY',
           'sourceId':345,'sourceVersion':4,'parentRecord':{'id':140,'recordId':'F01400000-I1'},
           'renovationRecordId':140,'recordNeedle':'F01400000-I1','addressNeedle':'100 Fictional St',
           'unitNeedle':None,'actorKey':'system:fixture-structured-runner'}
    value['url']=primary_row_request(source(),value)
    return value


ROW={'job_filing_number':'F01400000-I1','house_no':'100','street_name':'Fictional St',
     'applicant_first_name':'Fixture','applicant_last_name':'Architect','applicant_professional_title':'RA',
     'owner_s_business_name':'Fixture Property LLC'}


def response(rows=None,**patch):
    return {'status':200,'body':json.dumps([ROW] if rows is None else rows,sort_keys=True).encode(),
            'contentType':'application/json; charset=UTF-8','observedAt':'2026-12-11T08:00:00Z',**patch}


class IO:
    def __init__(self,value=None):self.value=response() if value is None else value;self.calls=[];self.captures=[]
    def transport(self,url,**limits):
        self.calls.append((url,limits))
        if isinstance(self.value,Exception):raise self.value
        return {**self.value,'url':self.value.get('url',url)}
    def capture(self,envelope):
        self.captures.append(deepcopy(envelope))
        return {'captureCommitted':True,'rawHash':envelope['rawHash'],
                'rawFile':envelope['rawHash'][7:]+'.response','metadataFile':'capture-1.json'}
    def run(self,**kwargs):
        return run_primary_rows(source(),binding(),transport=self.transport,capture=self.capture,**kwargs)


class PrimaryStructuredRunnerTest(TestCase):
    def test_seattle_exact_original_contractor_field_keeps_role_and_unread_surfaces(self):
        from primary_source_rows import SEATTLE
        s=source();s.update(key=SEATTLE,endpoint='https://data.seattle.gov/resource/76t5-zqzr.json',
            permissionUrl='https://data.seattle.gov/d/76t5-zqzr')
        s['configuration']['primaryContactRecipe']={'kind':'SEATTLE_BUILDING',
            'ruleVersion':'primary-application-fields-v1','noConfidenceCalculation':True,
            'idField':'permitnum','addressFields':['originaladdress1'],'unitField':None,'feedFieldsReviewed':True}
        b=binding();b['parentRecord']['recordId']='7000000-CN'
        b.update(recordNeedle='7000000-CN',addressNeedle='100 Fictional St');b.pop('url')
        b['url']=primary_row_request(s,b)
        query=parse_qs(urlsplit(b['url']).query)
        self.assertEqual(query['$select'],['permitnum,originaladdress1,contractorcompanyname'])
        self.assertEqual(query['$where'],["permitnum = '7000000-CN'"])
        row={'permitnum':'7000000-CN','originaladdress1':'100 Fictional St',
             'contractorcompanyname':'Fixture Construction LLC'}
        io=IO(response([row]));result=run_primary_rows(s,b,transport=io.transport,capture=io.capture)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(result['originalSubjectCount'],1);self.assertEqual(result['originalContactCount'],0)
        subject=result['archiveCommands'][0]['primaryExtraction']['subjects'][0]
        self.assertEqual(subject['role'],'CONTRACTOR');self.assertIsNone(subject['name'])
        self.assertEqual(subject['businessName'],'Fixture Construction LLC')
        self.assertFalse(result['needsExternalLookup']);self.assertEqual(result['surfaces'],{s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')})
        b['unitNeedle']='2';b['url']=primary_row_request(s,b)
        rejected=run_primary_rows(s,b,transport=io.transport,capture=io.capture)
        self.assertEqual(rejected['reason'],'PRIMARY_ROW_UNIT_BINDING_REQUIRED')
        self.assertEqual(rejected['archiveCommands'],[])

    def test_bound_empty_original_fields_prove_read_separately_from_record_not_returned(self):
        io=IO(response([{'job_filing_number':ROW['job_filing_number'],'house_no':'100','street_name':'Fictional St'}]))
        result=io.run()
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(result['originalFieldsState'],'EMPTY_MAPPED_FIELDS')
        proof=result['attempts'][0]['boundRowRead']
        self.assertEqual(proof,{'leadId':39,'parentRecordId':140,'applicationRecordId':'F01400000-I1',
            'sourceId':345,'sourceVersion':4,'rowIndex':0,'captureCommitted':True})
        self.assertEqual(result['attempts'][0]['status'],200)
        self.assertEqual(len(result['archiveCommands']),1)
        self.assertEqual(result['archiveCommands'][0]['primaryExtraction']['subjects'],[])
        self.assertEqual(result['attempts'][0]['outcome'],'READ')
        absent=IO(response([])).run()
        self.assertNotIn('boundRowRead',absent['attempts'][0])

    def test_chicago_fixed_role_columns_and_issued_record_binding(self):
        s=source();s.update(key=CHICAGO,endpoint='https://data.cityofchicago.org/resource/ydr8-5enu.json',
            permissionUrl='https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html')
        s['configuration']['primaryContactRecipe']={'kind':'CHICAGO_PERMIT',
            'ruleVersion':'primary-application-fields-v1','noConfidenceCalculation':True,
            'idField':'permit_','addressFields':['street_number','street_direction','street_name'],
            'unitField':None,'feedFieldsReviewed':True}
        b=binding();b['parentRecord']['recordId']='100000001';b.update(recordNeedle='100000001',
            addressNeedle='100 S FICTIONAL ST');b.pop('url')
        b['url']=primary_row_request(s,b)
        q=parse_qs(urlsplit(b['url']).query)
        self.assertEqual(q['$where'],["permit_ = '100000001'"])
        self.assertEqual(len(q['$select'][0].split(',')),36)
        self.assertIn('contact_15_name',q['$select'][0]);self.assertNotIn('>=',q['$where'][0])
        row={'permit_':'100000001','street_number':'100','street_direction':'S','street_name':'FICTIONAL ST',
            'contact_1_type':'OWNER','contact_1_name':'Fixture Owner',
            'contact_2_type':'GENERAL CONTRACTOR','contact_2_name':'Fixture Builder'}
        io=IO(response([row]));result=run_primary_rows(s,b,transport=io.transport,capture=io.capture)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE');self.assertEqual(result['originalSubjectCount'],2)
        self.assertEqual([x['role'] for x in result['archiveCommands'][0]['primaryExtraction']['subjects']],
                         ['PROPERTY_OWNER','CONTRACTOR'])
        self.assertFalse(result['needsExternalLookup']);self.assertEqual(result['originalContactCount'],0)
    def test_exact_fixed_request_has_one_id_and_no_date_filter_or_unbounded_fields(self):
        query=parse_qs(urlsplit(binding()['url']).query)
        self.assertEqual(set(query),{'$select','$where','$order','$limit'})
        self.assertEqual(query['$where'],["job_filing_number = 'F01400000-I1'"])
        self.assertEqual(query['$limit'],['2'])
        selected=query['$select'][0].split(',')
        self.assertEqual(len(selected),23);self.assertEqual(selected[0],'job_filing_number')
        self.assertIn('apt_condo_no_s',selected);self.assertIn('owner_type',selected)
        self.assertNotIn('job_description',selected);self.assertNotIn('*',selected)

    def test_original_json_is_captured_and_name_only_command_keeps_literal_roles_and_unknowns(self):
        io=IO();result=io.run()
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE');self.assertFalse(result['archiveCommitted'])
        self.assertEqual(result['originalSubjectCount'],2);self.assertEqual(result['originalContactCount'],0)
        command=result['archiveCommands'][0];primary=command['primaryExtraction']
        self.assertEqual([s['role'] for s in primary['subjects']],['APPLICANT','PROPERTY_OWNER'])
        self.assertEqual(primary['subjects'][0]['name'],'Fixture Architect')
        self.assertEqual(primary['subjects'][0]['sourceRoleLabel'],'RA')
        self.assertEqual(primary['contacts'],[]);self.assertFalse(primary['confidenceCalculated'])
        self.assertEqual(command['parentRecordId'],140);self.assertEqual(command['record']['sourceId'],345)
        self.assertEqual(command['record']['rowIndex'],0)
        self.assertEqual(primary['applicationRecordId'],'F01400000-I1')
        self.assertIsNone(primary['provenance']['recordId'])
        self.assertEqual(primary['provenance']['parentRecordId'],140)
        self.assertEqual(io.captures[0]['body'],response()['body'])
        self.assertEqual(io.captures[0]['rawHash'],'sha256:'+sha256(response()['body']).hexdigest())
        self.assertEqual(len(io.calls),1);self.assertFalse(io.calls[0][1]['follow_redirects'])
        for s in primary['subjects']:
            self.assertIsNone(s['phone']);self.assertIsNone(s['email'])
            self.assertEqual(s['buyerAuthority'],'UNKNOWN');self.assertEqual(s['reachability'],'UNKNOWN')

    def test_api_field_read_never_claims_other_surfaces_complete_or_enables_fallback(self):
        result=IO().run()
        self.assertEqual(result['surfaces'],{s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')})
        self.assertEqual(result['surfaceStatus'],'INCOMPLETE');self.assertEqual(result['missingFields'],[])
        self.assertFalse(result['needsExternalLookup']);self.assertFalse(result['aiFallbackAllowed'])

    def test_contact_looking_unmapped_fields_never_create_a_channel(self):
        row={**ROW,'phone':'2125550140','email':'fixture@example.invalid','job_description':'Fixture contact details'}
        result=IO(response([row])).run()
        self.assertEqual(result['originalContactCount'],0)
        self.assertEqual(result['archiveCommands'][0]['primaryExtraction']['contacts'],[])

    def test_exact_committed_receipt_is_stable_when_only_observation_time_changes(self):
        first=IO().run();second=IO(response(observedAt='2026-12-11T08:01:00Z')).run(
            receipt={'archiveCommitted':True,'fingerprint':first['fingerprint']})
        self.assertEqual(second['fingerprint'],first['fingerprint'])
        self.assertEqual(second['outcome'],'UNCHANGED_ARCHIVED');self.assertTrue(second['archiveCommitted'])
        self.assertEqual(second['archiveCommands'],[])
        self.assertEqual(IO().run(receipt={'archiveCommitted':True,'fingerprint':'other'})['outcome'],'READY_TO_ARCHIVE')

    def test_changed_original_or_binding_cannot_reuse_a_committed_receipt(self):
        first=IO().run();changed={**ROW,'applicant_last_name':'Other Fixture'}
        result=IO(response([changed])).run(receipt={'archiveCommitted':True,'fingerprint':first['fingerprint']})
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE');self.assertFalse(result['archiveCommitted'])

    def test_parent_observation_metadata_does_not_change_batch_identity(self):
        b=binding();b['parentRecord']['observedAt']='2026-12-01T00:00:00Z';io=IO()
        first=run_primary_rows(source(),b,transport=io.transport,capture=io.capture)
        b['parentRecord']['observedAt']='2026-12-02T00:00:00Z';io=IO()
        second=run_primary_rows(source(),b,transport=io.transport,capture=io.capture,
            receipt={'archiveCommitted':True,'fingerprint':first['fingerprint']})
        self.assertEqual(second['outcome'],'UNCHANGED_ARCHIVED')

    def test_empty_original_result_is_truthful_and_does_not_exhaust_original_surfaces(self):
        result=IO(response([])).run()
        self.assertEqual(result['outcome'],'NOT_FOUND_ORIGINAL_FIELDS');self.assertEqual(result['archiveCommands'],[])
        self.assertFalse(result['archiveCommitted']);self.assertEqual(result['surfaces']['CONTACTS'],'NOT_RUN')

    def test_wrong_id_duplicate_rows_html_error_or_invalid_json_never_generate_commands(self):
        values=[response([{**ROW,'job_filing_number':'OTHER-I1'}]),response([ROW,ROW]),response({'error':'fixture'}),
                response(body=b'{malformed'),response(body=b'<html>fixture</html>',contentType='text/html'),response([None])]
        for value in values:
            with self.subTest(kind=value['contentType']):
                result=IO(value).run();self.assertEqual(result['archiveCommands'],[])
                self.assertEqual(result['outcome'],'PRIMARY_REVIEW_PENDING')

    def test_exact_site_and_unit_are_required_without_promoting_floor_to_unit(self):
        for row in ({**ROW,'house_no':'101'},{**ROW,'apt_condo_no_s':'Suite 2'}):
            b=binding();b['structuredAddress']='100 Fictional St';b['structuredUnit']='Suite 1'
            io=IO(response([row]));result=run_primary_rows(source(),b,transport=io.transport,capture=io.capture)
            self.assertEqual(result['archiveCommands'],[]);self.assertEqual(result['outcome'],'PRIMARY_REVIEW_PENDING')
        row={**ROW,'apt_condo_no_s':'Suite 1'};b=binding();b['structuredUnit']='Suite 1'
        io=IO(response([row]));result=run_primary_rows(source(),b,transport=io.transport,capture=io.capture)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE')

    def test_permission_status_and_transport_failures_stop_without_retry(self):
        for value,expected in (({'outcome':'NOT_ALLOWED'},'NOT_ALLOWED'),({'outcome':'UNAVAILABLE'},'UNAVAILABLE'),
                               (OSError('fixture'),'UNAVAILABLE'),(response(status=403),'NOT_ALLOWED'),
                               (response(status=503),'UNAVAILABLE')):
            io=IO(value);result=io.run();self.assertEqual(result['outcome'],expected)
            self.assertEqual(len(io.calls),1);self.assertEqual(result['archiveCommands'],[])
        for patch in ({'permission':'REVIEW_REQUIRED'},{'status':'PAUSED'}):
            s=source();s.update(patch);io=IO()
            result=run_primary_rows(s,binding(),transport=io.transport,capture=io.capture)
            self.assertEqual(result['outcome'],'NOT_ALLOWED');self.assertEqual(io.calls,[])

    def test_invalid_source_binding_or_query_is_rejected_before_transport(self):
        for target,patch in (('source',{'id':False}),('source',{'endpoint':'https://other.invalid/data'}),
                             ('source',{'key':'other'}),('binding',{'sourceId':2}),
                             ('binding',{'sourceVersion':3}),('binding',{'renovationRecordId':1}),
                             ('binding',{'recordNeedle':'OTHER-I1'}),('binding',{'url':NYC_ENDPOINT}),
                             ('binding',{'actorKey':'user:1'})):
            s,b=source(),binding();(s if target=='source' else b).update(patch);io=IO()
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                run_primary_rows(s,b,transport=io.transport,capture=io.capture)
            self.assertEqual(io.calls,[])

    def test_explicit_site_overrides_cannot_contradict_existing_binding_needles(self):
        for patch in ({'structuredAddress':'101 Fictional St'},
                      {'unitNeedle':'Suite 1','structuredUnit':'Suite 2'},
                      {'unitNeedle':'Suite 1','structuredUnit':None}):
            b=binding();b.update(patch);io=IO()
            with self.subTest(patch=patch),self.assertRaisesRegex(ValueError,'SITE_BINDING'):
                run_primary_rows(source(),b,transport=io.transport,capture=io.capture)
            self.assertEqual(io.calls,[])

    def test_exact_recipe_booleans_are_not_integer_flags_and_partial_bytes_are_not_an_empty_original(self):
        for key in ('feedFieldsReviewed','noConfidenceCalculation'):
            s=source();s['configuration']['primaryContactRecipe'][key]=1;io=IO()
            with self.subTest(key=key),self.assertRaisesRegex(ValueError,'SOURCE_RECIPE'):
                run_primary_rows(s,binding(),transport=io.transport,capture=io.capture)
            self.assertEqual(io.calls,[])
        result=IO(response(truncated=True)).run()
        self.assertEqual(result['outcome'],'PRIMARY_REVIEW_PENDING');self.assertEqual(result['archiveCommands'],[])

    def test_capture_must_confirm_actual_raw_hash_before_any_archive_command(self):
        for receipt in ({'captureCommitted':False},{'captureCommitted':True,'rawHash':'sha256:'+'0'*64}):
            io=IO()
            with self.subTest(receipt=receipt),self.assertRaisesRegex(ValueError,'CAPTURE_UNCONFIRMED'):
                run_primary_rows(source(),binding(),transport=io.transport,capture=lambda e:receipt)

    def test_non_utc_future_wrong_url_or_oversized_response_is_never_accepted(self):
        for patch in ({'observedAt':'2999-01-01T00:00:00Z'},{'observedAt':'2026-12-11T08:00:00'},
                      {'url':'https://other.invalid/data'},{'body':b'x'*1_000_001}):
            result=IO(response(**patch)).run()
            self.assertEqual(result['archiveCommands'],[]);self.assertEqual(result['outcome'],'PRIMARY_REVIEW_PENDING')
