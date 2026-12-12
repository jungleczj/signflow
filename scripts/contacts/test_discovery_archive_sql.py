"""Bounded insert-only discovery SQL; synthetic records, no database calls."""
from copy import deepcopy
from hashlib import sha256
import json
import unittest

import test_discovery_archive_packet as packet_fixture

try:
    from discovery_archive_sql import build_archive_plan, render_discovery_archive_sql
except ImportError:
    build_archive_plan = render_discovery_archive_sql = None

PROJECT_REF = 'cqgahycxekkmjgowwldo'


def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()


def digest(value):
    return 'sha256:' + sha256(value).hexdigest()


class DiscoveryArchiveSqlTest(unittest.TestCase):
    def test_immutable_catalog_and_records_do_not_require_update_privileges_for_read_locks(self):
        sql=self.sql()
        self.assertNotRegex(sql,r'from private\.discovery_source_catalog[^;]*for share')
        self.assertNotRegex(sql,r'from private\.discovery_records[^;]*for share')
        self.assertNotIn('for share of old,parent',sql)
        self.assertIn('for share of old;',sql)
        self.assertIn('pg_advisory_xact_lock',sql)
        self.assertIn('DISCOVERY_ARCHIVE_SOURCE_DRIFT',sql)
        self.assertIn('DISCOVERY_ARCHIVE_RAW_DRIFT',sql)

    def test_checkpoint_validator_can_review_a_complete_empty_page_without_allowing_empty_archive(self):
        from discovery_archive_sql import _validate_packet
        helper=packet_fixture.ArchivePacketTest();helper.setUp();self.addCleanup(helper.doCleanups)
        helper.capture(pages=[[]]);packet=helper.build()
        with self.assertRaises(ValueError):_validate_packet(packet)
        self.assertEqual(_validate_packet(packet,allow_empty_candidates=True,max_pages=60),{})

    def setUp(self):
        self.assertTrue(callable(render_discovery_archive_sql), 'archive renderer must exist')
        self.helper = packet_fixture.ArchivePacketTest()
        self.helper.setUp(); self.addCleanup(self.helper.doCleanups)
        self.helper.capture()
        self.helper.data['regions'][0].update(name='Fixture City', stateCode='XX')
        self.packet = self.helper.build()
        s=self.packet['source']; r=self.packet['region']
        self.scope={'projectRef':PROJECT_REF, 'source':{'id':s['id'],'key':s['key'],'version':s['version'],
                     'status':s['status'],'permission':s['permission'],'permissionUrl':'https://data.example.gov/policy',
                     'configurationHash':'sha256:'+'0'*64,'latest':True},
                    'region':{k:r[k] for k in ('id','key','name','stateCode')},'existingLeads':[]}

    def args(self):
        raw=encoded(self.packet)
        return dict(packet_bytes=raw,expected_packet_hash=digest(raw),preflight=self.scope,
                    actor_key='system:task150-fixture',idempotency_key='task150:fixture-archive-v1')

    def plan(self):
        return build_archive_plan(**self.args())

    def sql(self):
        return render_discovery_archive_sql(**self.args())

    def test_safe_plan_contains_only_selected_raw_record_and_minimal_pending_candidate(self):
        plan=self.plan()
        self.assertEqual(plan['source']['id'],7)
        self.assertEqual(plan['source']['permissionUrl'],'https://data.example.gov/policy')
        self.assertEqual(len(plan['items']),1)
        item=plan['items'][0]
        self.assertEqual(item['appliedOn'],'2026-12-02')
        self.assertEqual(item['address'],'100 Fictional St SUITE 2')
        self.assertIsNone(item['businessName'])
        self.assertIsNone(item['postalCode'])
        self.assertEqual(item['identityStatus'],'UNKNOWN')
        self.assertEqual(item['signCheckStatus'],'NOT_CHECKED')
        self.assertEqual(item['contactSearchStatus'],'NOT_RUN')
        self.assertEqual(item['supplierSelection'],'UNKNOWN')
        self.assertEqual(item['scopeDescription'],self.packet['candidates'][0]['facts']['publicScope'])
        self.assertEqual(item['rawPayload']['format'],'HTTP_RESPONSE_BODY_BASE64_V1')
        self.assertEqual(item['rawPayload']['rowSelector'],'$[0]')
        self.assertEqual(item['rawPayload']['archiveReview']['packetHash'],self.args()['expected_packet_hash'])

    def test_transaction_is_insert_only_and_rechecks_source_route_configuration_and_existing_rows(self):
        sql=self.sql()
        self.assertTrue(sql.startswith('begin isolation level serializable;'))
        self.assertTrue(sql.endswith('commit;\n'))
        self.assertIn('pg_advisory_xact_lock',sql)
        self.assertIn('s.configuration::text',sql)
        self.assertIn("s.configuration is distinct from j#>'{source,configuration}'",sql)
        self.assertIn('private.discovery_region_source_routes',sql)
        self.assertIn("purpose='DISCOVER'",sql)
        self.assertIn('source_version>s.source_version',sql)
        self.assertIn('on conflict(source_id,source_record_id,raw_hash) do nothing',sql)
        self.assertIn('on conflict(lead_key) do nothing',sql)
        self.assertIn('DISCOVERY_ARCHIVE_EXISTING_LEAD_REVIEW_REQUIRED',sql)
        self.assertIn('DISCOVERY_ARCHIVE_RAW_DRIFT',sql)
        self.assertIn('DISCOVERY_ARCHIVE_LEAD_DRIFT',sql)
        self.assertIn('raw_payload is distinct from',sql)
        self.assertIn("'recordDelta'",sql)
        self.assertIn("'leadDelta'",sql)
        for forbidden in ('do update','delete from','truncate ','alter table','insert into auth.',
                          'insert into app.','insert into private.discovery_contact',
                          'insert into private.discovery_source','update private.'):
            self.assertNotIn(forbidden,sql.lower())
        self.assertEqual(sql,self.sql())

    def test_raw_payload_uses_deployed_body_key(self):
        payload=self.plan()['items'][0]['rawPayload']
        self.assertIn('body',payload)
        self.assertNotIn('bodyBase64',payload)
        self.assertIn("rawPayload,body}",self.sql())

    def upgraded_packet(self):
        from incremental_search import Scope
        source=self.packet['source']; source.update(id=8,version=3)
        for mapping in self.packet['fieldMappings']: mapping['sourceId']=8
        key=Scope(source['key'],3,self.packet['region']['key'],'APPLICATIONS').key()
        self.packet['scan']['scopeKey']=key
        for response in self.packet['responses'][1:]: response.update(sourceVersion=3,scopeKey=key)
        for item in self.packet['records']+self.packet['candidates']:
            item['provenance'].update(sourceId=8,sourceVersion=3)
        self.scope['source'].update(id=8,version=3)

    def test_source_version_upgrade_keeps_the_same_logical_lead_key(self):
        old=self.plan()['items'][0]['leadKey']
        self.upgraded_packet()
        self.assertEqual(self.plan()['items'][0]['leadKey'],old)

    def test_existing_record_on_older_source_version_is_deferred_by_source_key(self):
        self.upgraded_packet()
        self.scope['existingLeads']=[{'id':30,'parentRecordId':116,'sourceRecordId':'1',
                                     'sourceKey':'fixture-source','sourceId':7,'sourceVersion':2}]
        plan=self.plan()
        self.assertEqual(plan['items'],[])
        self.assertEqual(plan['deferred'][0]['status'],'PENDING_EXISTING_LEAD_REVIEW')
        self.scope['existingLeads']=[]
        self.assertIn('parent_source.source_key=s.source_key',self.sql())

    def test_idempotency_is_bound_to_packet_actor_and_selected_record_set(self):
        item=self.plan()['items'][0]
        review=item['rawPayload']['archiveReview']
        self.assertIn('commandHash',review)
        self.assertIn('candidateFactsOrigin',review)
        self.assertIn('manifestHash',review)
        self.assertIn('DISCOVERY_ARCHIVE_IDEMPOTENCY_DRIFT',self.sql())

    def test_packet_hash_scope_source_permission_latest_and_actor_are_required(self):
        for field in ('hash','project','id','version','status','permission','permission_url','latest','actor'):
            with self.subTest(field=field):
                args=self.args(); scope=deepcopy(self.scope); args['preflight']=scope
                if field=='hash':args['expected_packet_hash']='sha256:'+'f'*64
                if field=='project':scope['projectRef']='wrong'
                if field=='id':scope['source']['id']=8
                if field=='version':scope['source']['version']=1
                if field=='status':scope['source']['status']='PAUSED'
                if field=='permission':scope['source']['permission']='NOT_ALLOWED'
                if field=='permission_url':scope['source']['permissionUrl']=None
                if field=='latest':scope['source']['latest']=False
                if field=='actor':args['actor_key']='user:unknown'
                with self.assertRaises(ValueError):build_archive_plan(**args)

    def test_manipulated_row_projection_and_reviewed_facts_are_rejected_even_with_new_packet_hash(self):
        for field in ('row','row_hash','facts','planned_use','address','scope','mapped','observed','record_id','response'):
            with self.subTest(field=field):
                original=deepcopy(self.packet)
                if field=='row':self.packet['records'][0]['rawPayload']['address']='wrong'
                if field=='row_hash':self.packet['records'][0]['rowCanonicalHash']='sha256:'+'0'*64
                if field=='facts':self.packet['candidates'][0]['facts']['plannedUse']='Arbitrary promotion'
                if field=='planned_use':self.packet['candidates'][0]['plannedUse']='Arbitrary promotion'
                if field=='address':self.packet['candidates'][0]['address']='wrong'
                if field=='scope':self.packet['responses'][1]['regionKey']='US:YY'
                if field=='mapped':self.packet['records'][0]['mappedFields']['address']='wrong'
                if field=='observed':self.packet['records'][0]['provenance']['observedAt']='2020-01-01T00:00:00Z'
                if field=='record_id':self.packet['candidates'][0]['recordId']='999'
                if field=='response':self.packet['responses'][1]['bodyBase64']='W10='
                with self.assertRaises(ValueError):self.plan()
                self.packet=original

    def test_partial_public_or_side_effect_packet_cannot_render(self):
        for field,value in [('status','PENDING_INCOMPLETE_SCAN'),('publishable',True),
                             ('visibility','PUBLIC'),('archiveCommitted',True),('cloudWrites',1),
                             ('contactsExtracted',1)]:
            with self.subTest(field=field):
                before=deepcopy(self.packet);self.packet[field]=value
                with self.assertRaises(ValueError):self.plan()
                self.packet=before

    def test_selected_ids_bound_output_and_duplicate_or_unknown_selection_is_rejected(self):
        args=self.args(); args['selected_record_ids']=['1']
        self.assertEqual(len(build_archive_plan(**args)['items']),1)
        for selected in ([],['1','1'],['999'],[True]):
            args['selected_record_ids']=selected
            with self.assertRaises(ValueError):build_archive_plan(**args)

    def test_existing_source_record_is_deferred_without_overwriting_or_new_raw(self):
        self.scope['existingLeads']=[{'id':30,'parentRecordId':116,'sourceRecordId':'1','sourceKey':'fixture-source'}]
        plan=self.plan()
        self.assertEqual(plan['items'],[])
        self.assertEqual(plan['deferred'][0]['status'],'PENDING_EXISTING_LEAD_REVIEW')
        self.assertEqual(plan['deferred'][0]['existingLeadId'],30)
        with self.assertRaisesRegex(ValueError,'DISCOVERY_ARCHIVE_NO_NEW_CANDIDATES'):self.sql()

    def test_existing_scope_requires_logical_source_key_and_new_capture_is_deferred(self):
        original={'id':30,'parentRecordId':116,'sourceRecordId':'1','sourceKey':'fixture-source'}
        for bad in ({k:v for k,v in original.items() if k!='sourceKey'},
                    {**original,'sourceKey':'another-source'}):
            self.scope['existingLeads']=[bad]
            with self.assertRaisesRegex(ValueError,'DISCOVERY_ARCHIVE_EXISTING_SCOPE'):self.plan()
        self.scope['existingLeads']=[original]
        self.packet['responses'][1]['observedAt']='2026-12-10T02:01:00Z'
        for record in self.packet['records']+self.packet['candidates']:
            record['provenance']['observedAt']='2026-12-10T02:01:00Z'
        self.assertEqual(self.plan()['items'],[])
        self.assertEqual(self.plan()['deferred'][0]['status'],'PENDING_EXISTING_LEAD_REVIEW')

    def test_limits_reject_oversize_packet_too_many_candidates_and_pages(self):
        args=self.args();args['packet_bytes']=b' '*(8_000_000+1);args['expected_packet_hash']=digest(args['packet_bytes'])
        with self.assertRaises(ValueError):build_archive_plan(**args)
        for field in ('candidates','responses'):
            original=deepcopy(self.packet)
            self.packet[field]=self.packet[field]*51
            with self.assertRaises(ValueError):self.plan()
            self.packet=original

    def test_safe_template_never_projects_business_label_or_private_description_as_public_scope(self):
        # A description can contain a source party/number; raw remains private.
        self.helper.capture(pages=[[{**packet_fixture.row(),'descr':
            'Renovation of existing building into coffee shop. Contact Fixture 555-0100.'}]])
        self.helper.data['regions'][0].update(name='Fixture City',stateCode='XX')
        self.packet=self.helper.build();item=self.plan()['items'][0]
        self.assertNotIn('555-0100',item['scopeDescription'])
        self.assertNotIn('555-0100',item['plannedUse'])
        self.assertIsNone(item['businessName'])
        self.assertIn('555-0100',json.dumps(item['rawPayload']))

    def test_fixed_reviewer_industry_is_inserted_compared_and_returned(self):
        self.assertEqual(self.plan()['items'][0]['industryLabel'],'Coffee shop')
        sql=self.sql()
        self.assertIn('latitude,longitude,industry_label,field_record_id',sql)
        self.assertIn("x->>'industryLabel'",sql)
        self.assertIn('l.latitude,l.longitude,l.industry_label',sql)
        self.assertIn("'industryLabel',l.industry_label",sql)

    def test_missing_industry_stays_null_and_never_comes_from_business_name_or_description(self):
        self.helper.capture(platform='ARCGIS')
        self.helper.data['regions'][0].update(name='Fixture City',stateCode='XX')
        self.packet=self.helper.build()
        self.assertEqual(self.packet['candidates'][0]['facts']['sourcedBusinessName'],'Fixture Cafe')
        self.assertNotIn('industryLabel',self.packet['candidates'][0]['facts'])
        self.assertIsNone(self.plan()['items'][0]['industryLabel'])

    def test_reviewed_industry_allowlist_rejects_free_text_projection(self):
        from unittest.mock import patch
        from run_discovery import REVIEWERS
        original=REVIEWERS['nola-submitted-storefront-v1']
        def unclassified(row,since,through):
            facts=original(row,since,through)
            return {**facts,'industryLabel':'Fixture free text 555-0100'} if facts else None
        with patch.dict(REVIEWERS,{'nola-submitted-storefront-v1':unclassified}):
            self.helper.capture()
            self.helper.data['regions'][0].update(name='Fixture City',stateCode='XX')
            self.packet=self.helper.build()
            self.assertIsNone(self.plan()['items'][0]['industryLabel'])

    def test_coordinates_are_only_finite_mapped_actual_pairs_and_postal_stays_unknown(self):
        self.helper.capture(pages=[[{**packet_fixture.row(),'latitude':'29.9511','longitude':'-90.0715'}]])
        self.helper.data['regions'][0].update(name='Fixture City',stateCode='XX')
        for field in ('latitude','longitude'):
            self.helper.data['fieldMappings'].append({'sourceId':7,'sourceField':field,'canonicalField':field})
        self.packet=self.helper.build();item=self.plan()['items'][0]
        self.assertEqual(item['latitude'],29.9511);self.assertEqual(item['longitude'],-90.0715)
        self.assertIsNone(item['postalCode'])
        self.assertEqual(item['postalStatus'],'UNKNOWN')


if __name__=='__main__':unittest.main()
