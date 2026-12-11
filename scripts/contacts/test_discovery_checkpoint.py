"""Pure checkpoint rendering; synthetic public-source captures, no DB calls."""
from copy import deepcopy
from datetime import datetime,timezone
from hashlib import sha256
import json
import unittest
from unittest.mock import patch

import test_discovery_archive_packet as fixture
from incremental_search import Scope,plan_incremental_read

try:
    from discovery_checkpoint import build_checkpoint_plan,render_checkpoint_sql,checkpoint_for_planner
except ImportError:
    build_checkpoint_plan=render_checkpoint_sql=checkpoint_for_planner=None


def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()
def digest(raw):return 'sha256:'+sha256(raw).hexdigest()


class DiscoveryCheckpointTest(unittest.TestCase):
    def setUp(self):
        self.assertTrue(callable(build_checkpoint_plan),'checkpoint feature must exist')
        self.helper=fixture.ArchivePacketTest();self.helper.setUp();self.addCleanup(self.helper.doCleanups)
        self.helper.capture();self.packet=self.helper.build()
        self.current_scope()

    def current_scope(self):
        s=self.packet['source'];r=self.packet['region']
        self.preflight={'projectRef':'cqgahycxekkmjgowwldo',
            'source':{'id':s['id'],'key':s['key'],'version':s['version'],'status':s['status'],
                      'permission':s['permission'],'permissionUrl':'https://data.example.gov/policy',
                      'configurationHash':'sha256:'+'0'*64,'latest':True},
            'region':{'id':r['id'],'key':r['key']},'previousCheckpoint':None,
            'candidateBindings':[{'applicationRecordId':x['recordId'],'leadId':101+i,'parentRecordId':201+i}
                                 for i,x in enumerate(self.packet['candidates'])]}

    def args(self):
        raw=encoded(self.packet)
        return dict(packet_bytes=raw,expected_packet_hash=digest(raw),preflight=self.preflight,
                    actor_key='system:checkpoint-fixture',idempotency_key='task150:checkpoint:fixture:v1',mode='BASELINE')

    def plan(self,**changes):return build_checkpoint_plan(**{**self.args(),**changes})
    def sql(self,**changes):return render_checkpoint_sql(**{**self.args(),**changes})

    def previous(self):
        return {'scope_key':self.packet['scan']['scopeKey'],'source_id':7,'region_id':3,'stream':'APPLICATIONS',
                'revision':2,'completed_through':'2026-12-09T01:01:00+00:00',
                'last_full_scan':'2026-12-08T01:01:00+00:00','window_from':'2026-11-09',
                'window_through':'2026-12-09','page_record_ids':[91],'candidate_lead_ids':[101],
                'source_configuration_hash':'sha256:'+'0'*64,'actor_key':'system:checkpoint-fixture',
                'idempotency_key':'task150:checkpoint:previous','command_hash':'sha256:'+'1'*64,
                'organization_scope':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
                'updated_at':'2026-12-09T01:01:00+00:00',
                'page_context':[{'recordId':91,'pageIndex':1,'windowFrom':'2026-11-09','windowThrough':'2026-12-09',
                                 'sliceSince':None,'sliceThrough':None,'observedAt':'2026-12-09T01:01:00+00:00'}]}

    def test_baseline_point_uses_actual_data_observation_not_future_date_bound(self):
        p=self.plan()
        expected=Scope('fixture-source',2,fixture.REGION,'APPLICATIONS').key()
        self.assertEqual(p['scopeKey'],expected)
        self.assertEqual(p['completedThrough'],'2026-12-10T01:01:00+00:00')
        self.assertEqual(p['lastFullScan'],p['completedThrough'])
        self.assertEqual(p['windowFrom'],'2026-11-10')
        self.assertEqual(p['windowThrough'],'2026-12-10')
        self.assertEqual(p['expectedRevision'],1)
        self.assertEqual(len(p['pages']),1)
        self.assertEqual(len(p['candidates']),1)
        self.assertEqual(p['candidates'][0]['row'],fixture.row())
        self.assertEqual(p['candidates'][0]['leadId'],101)
        self.assertEqual(p,self.plan())

    def test_stable_page_has_canonical_body_and_no_intent_observation_or_packet_fields(self):
        first=self.plan();page=first['pages'][0]
        self.assertEqual(page['payload']['format'],'HTTP_RESPONSE_BODY_BASE64_V1')
        self.assertEqual(page['payload']['body'],self.packet['responses'][1]['bodyBase64'])
        self.assertEqual(page['payload']['kind'],'DISCOVERY_APPLICATION_PAGE_V1')
        self.assertEqual(page['payload']['queryHash'],digest(page['url'].encode()))
        self.assertTrue(page['recordId'].startswith('DISCOVERY_PAGE:'+first['scopeKey']+':'))
        for key in ('observedAt','idempotencyKey','packetHash','actorKey','commandHash'):
            self.assertNotIn(key,page['payload'])
        self.packet['responses'][1]['observedAt']='2026-12-10T03:01:00Z'
        for r in self.packet['records']+self.packet['candidates']:r['provenance']['observedAt']='2026-12-10T03:01:00Z'
        later=self.plan(idempotency_key='task150:checkpoint:next')
        self.assertEqual(later['pages'][0]['payload'],page['payload'])
        self.assertEqual(later['pages'][0]['recordId'],page['recordId'])
        self.assertNotEqual(later['completedThrough'],first['completedThrough'])

    def test_sql_only_appends_data_pages_and_updates_checkpoint_after_all_candidate_proofs(self):
        sql=self.sql()
        self.assertIn('begin isolation level serializable;',sql)
        self.assertIn('pg_advisory_xact_lock',sql)
        self.assertIn('private.discovery_scan_checkpoints',sql)
        self.assertIn('s.configuration::text',sql)
        self.assertIn("s.configuration is distinct from j#>'{source,configuration}'",sql)
        self.assertIn('parent_source.source_key',sql)
        self.assertIn("parent_body->'features'",sql)
        self.assertIn("parent_row is distinct from x->'row'",sql)
        self.assertIn("parent.raw_payload->>'body'",sql)
        self.assertIn('CHECKPOINT_PARENT_ROW_MISMATCH',sql)
        self.assertIn('CHECKPOINT_PREVIOUS_CAS',sql)
        self.assertIn('on conflict(source_id,source_record_id,raw_hash) do nothing',sql)
        self.assertLess(sql.index('CHECKPOINT_PARENT_ROW_MISMATCH'),sql.index('insert into private.discovery_records'))
        self.assertIn('page.observed_at>',sql)
        self.assertIn("'rawDelta'",sql);self.assertIn("'checkpointDelta'",sql)
        for forbidden in ('insert into private.discovery_leads','update private.discovery_leads',
                          'insert into private.discovery_contact','update private.discovery_source',
                          'delete from','truncate ','alter table','insert into auth.','insert into app.'):
            self.assertNotIn(forbidden,sql.lower())

    def test_missing_duplicate_extra_or_deferred_candidate_bindings_fail_closed(self):
        original=deepcopy(self.preflight['candidateBindings'])
        for values in ([],original+original,[{**original[0],'applicationRecordId':'999'}],
                       [{**original[0],'leadId':True}], [{**original[0],'parentRecordId':0}],
                       [{**original[0],'outcome':'DEFERRED'}]):
            with self.subTest(values=values):
                self.preflight['candidateBindings']=values
                with self.assertRaises(ValueError):self.plan()

    def test_complete_empty_scan_archives_real_empty_page_and_advances_without_candidates(self):
        self.helper.capture(pages=[[]]);self.packet=self.helper.build();self.current_scope()
        p=self.plan()
        self.assertEqual(p['candidates'],[])
        self.assertEqual(len(p['pages']),1)
        self.assertEqual(p['pages'][0]['payload']['body'],'W10=')
        self.assertEqual(p['candidateLeadIds'],[])
        self.assertIn('insert into private.discovery_records',self.sql())

    def test_thirty_complete_daily_pages_are_accepted_beyond_legacy_ten_page_limit(self):
        original=fixture.registry
        def daily(platform='SOCRATA'):
            value=original(platform)
            value['sources'][0]['configuration']['scanRecipe'].update(dateSliceDays=1,maxPages=60,requestLimit=64)
            return value
        with patch.object(fixture,'registry',daily):self.helper.capture(pages=[[] for _ in range(30)],max_pages=60)
        self.packet=self.helper.build();self.current_scope()
        p=self.plan()
        self.assertEqual(len(p['pages']),30)
        self.assertEqual(len({x['recordId'] for x in p['pages']}),30)
        self.assertEqual(p['candidates'],[])

    def test_watermark_uses_the_latest_actual_data_response(self):
        rows=[{**fixture.row(n),'prmtid':f'{n:03d}','descr':'Routine existing shop maintenance.'} for n in range(1,101)]
        self.helper.capture(pages=[rows,[]]);self.packet=self.helper.build();self.current_scope()
        self.packet['responses'][2]['observedAt']='2026-12-10T02:01:00Z'
        p=self.plan()
        self.assertEqual(len(p['pages']),2)
        self.assertEqual(p['completedThrough'],'2026-12-10T02:01:00+00:00')
        self.assertEqual(p['lastFullScan'],p['completedThrough'])

    def receipt(self,plan):
        return {'idempotency_key':plan['idempotencyKey'],'scope_key':plan['scopeKey'],'revision':1,
                'command_hash':plan['commandHash'],'actor_key':plan['actorKey'],
                'organization_scope':plan['organizationScope'],
                'receipt':{'scopeKey':plan['scopeKey'],'revision':1,'rawDelta':1,'checkpointDelta':1,
                           'completedThrough':plan['completedThrough'],'rawIds':[91],
                           'leadIds':plan['candidateLeadIds'],
                           'pageContexts':[{**x['context'],'recordId':91+i} for i,x in enumerate(plan['pages'])]},
                'created_at':plan['completedThrough']}

    def test_immutable_receipt_replays_history_before_current_checkpoint_cas(self):
        original=self.plan();prior=self.previous()
        prior.update(revision=5,completed_through='2026-12-10T05:01:00+00:00',
                     last_full_scan='2026-12-10T05:01:00+00:00')
        self.preflight.update(previousCheckpoint=prior,existingReceipt=self.receipt(original))
        replay=self.plan()
        self.assertTrue(replay['replayExpected'])
        self.assertEqual(replay['expectedRevision'],1)
        self.assertEqual(replay['commandHash'],original['commandHash'])
        sql=self.sql()
        self.assertIn('private.discovery_scan_receipts',sql)
        self.assertLess(sql.index('from private.discovery_scan_receipts'),sql.index('select * into strict s'))
        self.assertIn("saved.receipt||jsonb_build_object('rawDelta',0,'checkpointDelta',0)",sql)
        self.assertIn('insert into private.discovery_scan_receipts',sql)
        self.assertNotIn('update private.discovery_scan_receipts',sql.lower())

    def test_historical_key_reuse_with_changed_body_is_rejected_with_latest_preflight(self):
        original=self.plan();prior=self.previous()
        prior.update(revision=5,completed_through='2026-12-10T05:01:00+00:00')
        self.preflight.update(previousCheckpoint=prior,existingReceipt=self.receipt(original))
        self.helper.capture(pages=[[{**fixture.row(),'descr':'Renovation of existing building into coffee shop. Minor carpentry.'}]])
        self.packet=self.helper.build()
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_IDEMPOTENCY_DRIFT'):self.plan()

    def test_page_occurrence_metadata_matches_actual_manifest_sequence_and_slices(self):
        p=self.plan();page=p['pages'][0];payload=page['payload'];context=page['context']
        self.assertEqual(context['pageIndex'],1)
        self.assertEqual(payload['pageSize'],100)
        self.assertIsNone(context['sliceSince']);self.assertIsNone(context['sliceThrough'])
        self.assertNotIn('pageIndex',payload);self.assertNotIn('windowFrom',payload)
        self.assertEqual(payload['requestWindowFrom'],p['windowFrom'])
        self.assertEqual(payload['requestWindowThrough'],p['windowThrough'])

    def test_daily_overlap_reuses_identical_raw_page_and_keeps_occurrence_in_checkpoint_context(self):
        from datetime import date
        original=fixture.registry
        def daily(platform='SOCRATA'):
            value=original(platform)
            value['sources'][0]['configuration']['scanRecipe'].update(dateSliceDays=1,maxPages=60,requestLimit=64)
            return value
        with patch.object(fixture,'registry',daily):
            self.helper.capture(pages=[[] for _ in range(30)],max_pages=60)
            self.packet=self.helper.build();self.current_scope();first=self.plan()
        with patch.object(fixture,'registry',daily),patch.object(fixture,'SINCE',date(2026,11,11)),patch.object(fixture,'THROUGH',date(2026,12,11)):
            self.helper.capture(pages=[[] for _ in range(30)],max_pages=60)
            self.packet=self.helper.build();self.current_scope();next_window=self.plan()
        a,b=first['pages'][1],next_window['pages'][0]
        self.assertEqual(a['recordId'],b['recordId'])
        self.assertEqual(a['payload'],b['payload'])
        self.assertEqual(a['context']['pageIndex'],2)
        self.assertEqual(b['context']['pageIndex'],1)
        self.assertNotEqual(a['context']['windowFrom'],b['context']['windowFrom'])
        self.assertIn('page_context=contexts',self.sql())
        self.assertIn("'pageContexts',cp.page_context",self.sql())

    def test_immutable_source_and_raw_tables_are_not_locked_with_update_privilege(self):
        sql=self.sql()
        for line in sql.splitlines():
            if 'from private.discovery_source_catalog' in line or 'from private.discovery_records' in line:
                self.assertNotIn('for share',line.lower())
                self.assertNotIn('for update',line.lower())
        self.assertIn('from private.discovery_leads where',sql)

    def test_partial_scan_or_tampered_packet_never_advances(self):
        for field in ('partial','body','row','facts','page_summary'):
            original=deepcopy(self.packet)
            if field=='partial':self.packet['status']='PENDING_INCOMPLETE_SCAN'
            if field=='body':self.packet['responses'][1]['bodyBase64']='W10='
            if field=='row':self.packet['records'][0]['rawPayload']['address']='bad'
            if field=='facts':self.packet['candidates'][0]['facts']['plannedUse']='arbitrary'
            if field=='page_summary':self.packet['scan']['capturedPages']=2
            with self.subTest(field=field),self.assertRaises(ValueError):self.plan()
            self.packet=original

    def test_packet_hash_source_permission_latest_and_region_are_pinned(self):
        for field in ('hash','source','version','permission','status','latest','url','config','region','actor','idem'):
            previous=deepcopy(self.preflight);kwargs={}
            if field=='hash':kwargs['expected_packet_hash']='sha256:'+'f'*64
            if field=='source':self.preflight['source']['id']=8
            if field=='version':self.preflight['source']['version']=1
            if field=='permission':self.preflight['source']['permission']='NOT_ALLOWED'
            if field=='status':self.preflight['source']['status']='PAUSED'
            if field=='latest':self.preflight['source']['latest']=False
            if field=='url':self.preflight['source']['permissionUrl']=None
            if field=='config':self.preflight['source']['configurationHash']='wrong'
            if field=='region':self.preflight['region']['id']=9
            if field=='actor':kwargs['actor_key']='not-system'
            if field=='idem':kwargs['idempotency_key']=''
            with self.subTest(field=field),self.assertRaises(ValueError):self.plan(**kwargs)
            self.preflight=previous

    def test_previous_cas_and_delta_preserve_last_full_scan(self):
        self.preflight['previousCheckpoint']=self.previous()
        p=self.plan(mode='DELTA')
        self.assertEqual(p['expectedRevision'],3)
        self.assertEqual(p['lastFullScan'],'2026-12-08T01:01:00+00:00')
        self.assertEqual(p['previous']['revision'],2)
        self.assertEqual(p['previous']['command_hash'],'sha256:'+'1'*64)
        q=self.plan(mode='RECONCILE')
        self.assertEqual(q['lastFullScan'],q['completedThrough'])

    def test_regression_wrong_scope_and_delta_without_previous_are_rejected(self):
        with self.assertRaises(ValueError):self.plan(mode='DELTA')
        for change in ('time','scope','revision','hash'):
            previous=self.previous()
            if change=='time':previous['completed_through']='2026-12-11T01:01:00+00:00'
            if change=='scope':previous['scope_key']='0'*64
            if change=='revision':previous['revision']=True
            if change=='hash':previous['command_hash']='wrong'
            self.preflight['previousCheckpoint']=previous
            with self.subTest(change=change),self.assertRaises(ValueError):self.plan()

    def test_same_idempotency_has_stable_command_when_preflight_is_refreshed(self):
        original=self.plan()
        previous=self.previous();previous.update(revision=1,completed_through=original['completedThrough'],
            last_full_scan=original['lastFullScan'],command_hash=original['commandHash'],
            idempotency_key=original['idempotencyKey'])
        self.preflight['previousCheckpoint']=previous
        replay=self.plan()
        self.assertEqual(replay['commandHash'],original['commandHash'])
        self.assertTrue(replay['replayExpected'])
        self.assertEqual(replay['expectedRevision'],1)
        self.assertIn('CHECKPOINT_IDEMPOTENCY_DRIFT',self.sql())
        self.assertIn("saved.receipt||jsonb_build_object('rawDelta',0,'checkpointDelta',0)",self.sql())

    def test_delta_hash_ignores_equivalent_timestamp_format_and_unrelated_preflight_metadata(self):
        self.preflight['previousCheckpoint']=self.previous()
        a=self.plan(mode='DELTA')['commandHash']
        self.preflight['previousCheckpoint']['last_full_scan']='2026-12-08T01:01:00Z'
        self.preflight['source']['checkedAt']='2026-12-10T01:30:00Z'
        self.preflight['region']['checkedAt']='2026-12-10T01:30:00Z'
        self.assertEqual(self.plan(mode='DELTA')['commandHash'],a)

    def test_same_idempotency_different_command_fails_before_rendering(self):
        previous=self.previous();previous['idempotency_key']=self.args()['idempotency_key']
        self.preflight['previousCheckpoint']=previous
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_IDEMPOTENCY_DRIFT'):self.plan()

    def test_arcgis_candidate_carries_exact_attributes_for_database_equivalence(self):
        self.helper.capture(platform='ARCGIS');self.packet=self.helper.build();self.current_scope()
        p=self.plan()
        self.assertEqual(p['platform'],'ARCGIS')
        self.assertEqual(p['idField'],'objectid')
        self.assertEqual(p['candidates'][0]['row'],fixture.row(platform='ARCGIS'))

    def test_candidate_binding_order_is_canonical_and_no_duplicate_lead_can_claim_two_records(self):
        self.helper.capture(pages=[[fixture.row(1),fixture.row(2)]]);self.packet=self.helper.build();self.current_scope()
        a=self.plan();self.preflight['candidateBindings'].reverse()
        self.assertEqual(a['commandHash'],self.plan()['commandHash'])
        self.preflight['candidateBindings'][1]['leadId']=self.preflight['candidateBindings'][0]['leadId']
        with self.assertRaises(ValueError):self.plan()

    def test_stable_scope_changes_on_source_version_and_packet_ceiling_is_eight_megabytes(self):
        self.assertNotEqual(Scope('fixture-source',2,fixture.REGION,'APPLICATIONS').key(),
                            Scope('fixture-source',3,fixture.REGION,'APPLICATIONS').key())
        raw=b' '*(8_000_000+1)
        with self.assertRaises(ValueError):self.plan(packet_bytes=raw,expected_packet_hash=digest(raw))

    def test_db_row_maps_to_existing_planner_without_side_effects(self):
        row=self.previous();before=deepcopy(row)
        mapped=checkpoint_for_planner(row)
        self.assertEqual(mapped['scope_key'],row['scope_key'])
        self.assertEqual(mapped['completed_through'],row['completed_through'])
        self.assertEqual(mapped['last_full_scan'],row['last_full_scan'])
        plan=plan_incremental_read(Scope('fixture-source',2,fixture.REGION,'APPLICATIONS'),mapped,
            '2026-12-10T12:00:00Z',application_field='application_submitted')
        self.assertEqual(plan['mode'],'DELTA')
        self.assertEqual(row,before)
        self.assertIsNone(checkpoint_for_planner(None))


if __name__=='__main__':unittest.main()
