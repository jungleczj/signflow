import unittest
from hashlib import sha256
from incremental_search import Scope,plan_incremental_read,commit_checkpoint,contact_research_action

class IncrementalDiscoveryContract(unittest.TestCase):
    def test_scope_utf8_encoding_matches_postgres_json_string_encoding(self):
        scope=Scope('official-caf\u00e9',1,'US:XX:CITY:FIXTURE','APPLICATIONS')
        canonical='{"region_key":"US:XX:CITY:FIXTURE","source_key":"official-caf\u00e9","source_version":1,"stream":"APPLICATIONS"}'
        self.assertEqual(scope.key(),sha256(canonical.encode('utf-8')).hexdigest())

    def setUp(self):
        self.scope=Scope('official-fixture',1,'US:TX:CITY:AUSTIN','APPLICATIONS')
        self.previous={'scope_key':self.scope.key(),'completed_through':'2026-12-06T08:00:00Z','last_full_scan':'2026-12-05T08:00:00Z'}
    def test_actual_overlap_example_and_independent_streams(self):
        plan=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z','updated_at','applied_on')
        self.assertEqual(plan['updated_since'],'2026-12-03T08:00:00+00:00')
        self.assertEqual(plan['nominal_date_from'],'2026-11-07')
        with self.assertRaisesRegex(ValueError,'SCOPE_MISMATCH'):
            plan_incremental_read(Scope('official-fixture',1,'US:TN','APPLICATIONS'),self.previous,'2026-12-06T09:00:00Z')
    def test_sign_history_is_not_truncated_to_30_days(self):
        plan=plan_incremental_read(Scope('official-signs',1,'US:TX','SIGNS'),None,'2026-12-06T09:00:00Z')
        self.assertTrue(plan['include_all_pending']);self.assertEqual(plan['initial_history_scope'],'ALL_PUBLISHED_HISTORY')
        self.assertNotIn('nominal_date_from',plan)
    def test_failed_truncated_or_not_durable_does_not_advance(self):
        plan=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z','updated_at','applied_on')
        receipt={'scope_key':self.scope.key(),'archive_committed':True,'raw_response_record_ids':[10],'idempotency_key':'fixture-batch','all_pages_complete':True,'scan_through':plan['through']}
        for change in [{'failed':True},{'truncated':True},{'all_pages_complete':False},{'archive_committed':False},{'raw_response_record_ids':[]}]:
            with self.subTest(change=change),self.assertRaises(ValueError):commit_checkpoint(self.scope,self.previous,plan,{**receipt,**change})
        self.assertEqual(commit_checkpoint(self.scope,self.previous,plan,receipt)['completed_through'],'2026-12-06T09:00:00+00:00')
    def test_old_batch_receipt_cannot_advance_a_newer_scan(self):
        plan=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z','updated_at','applied_on')
        receipt={'scope_key':self.scope.key(),'archive_committed':True,'raw_response_record_ids':[10],'idempotency_key':'old-fixture-batch','all_pages_complete':True,'scan_through':'2026-12-06T08:00:00Z'}
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_RECEIPT_SCAN_MISMATCH'):
            commit_checkpoint(self.scope,self.previous,plan,receipt)
    def test_receipt_without_frozen_scan_boundary_is_not_accepted(self):
        plan=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z','updated_at','applied_on')
        receipt={'scope_key':self.scope.key(),'archive_committed':True,'raw_response_record_ids':[10],'idempotency_key':'fixture-batch','all_pages_complete':True}
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_RECEIPT_SCAN_MISMATCH'):
            commit_checkpoint(self.scope,self.previous,plan,receipt)
    def test_mistyped_success_flags_or_record_ids_do_not_advance(self):
        plan=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z','updated_at','applied_on')
        receipt={'scope_key':self.scope.key(),'archive_committed':True,'raw_response_record_ids':[10],'idempotency_key':'fixture-batch','all_pages_complete':True,'scan_through':plan['through']}
        for change in [{'archive_committed':'false'},{'archive_committed':1},{'all_pages_complete':'false'},{'all_pages_complete':1},{'raw_response_record_ids':'10'},{'raw_response_record_ids':[True]},{'raw_response_record_ids':[0]},{'raw_response_record_ids':['not-an-archived-id']},{'idempotency_key':'   '}]:
            with self.subTest(change=change),self.assertRaises(ValueError):
                commit_checkpoint(self.scope,self.previous,plan,{**receipt,**change})
    def test_resume_cannot_claim_a_scan_boundary_in_the_future(self):
        checkpoint={**self.previous,'resume_cursor':'opaque-fixture-page-2','scan_through':'2026-12-07T09:00:00Z'}
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_IN_FUTURE'):
            plan_incremental_read(self.scope,checkpoint,'2026-12-06T09:00:00Z','updated_at','applied_on')
    def test_future_full_reconciliation_timestamp_does_not_suppress_reconciliation(self):
        checkpoint={**self.previous,'last_full_scan':'2027-01-01T09:00:00Z'}
        with self.assertRaisesRegex(ValueError,'CHECKPOINT_IN_FUTURE'):
            plan_incremental_read(self.scope,checkpoint,'2026-12-06T09:00:00Z','updated_at','applied_on')
    def test_without_updated_field_weekly_full_scan_and_no_complete_change_claim(self):
        delta=plan_incremental_read(self.scope,self.previous,'2026-12-06T09:00:00Z',application_field='entered_on')
        self.assertEqual(delta['nominal_date_from'],'2026-11-30');self.assertIn('limitation',delta)
        full=plan_incremental_read(self.scope,self.previous,'2026-12-13T09:00:00Z',application_field='entered_on')
        self.assertEqual(full['mode'],'RECONCILE');self.assertEqual(full['nominal_date_from'],'2026-11-14')
    def test_ai_only_for_uncached_exhausted_applicable_channels(self):
        base={'applicable_outcomes':['NOT_FOUND'],'has_qualified_contact':False,'input_changed':False,'cache_checked_at':None,'now':'2026-12-06T09:00:00Z','ai_configured':True}
        self.assertEqual(contact_research_action(**base),'AI_SEARCH_FALLBACK')
        self.assertEqual(contact_research_action(**{**base,'applicable_outcomes':['NOT_RUN']}),'RUN_FIXED_SOURCES')
        self.assertEqual(contact_research_action(**{**base,'cache_checked_at':'2026-12-05T09:00:00Z'}),'REUSE_CACHED_RESEARCH')
        self.assertEqual(contact_research_action(**{**base,'suppressed':True}),'SUPPRESSED')
        self.assertEqual(contact_research_action(**{**base,'ai_configured':False}),'NEEDS_RESEARCH_CONFIGURATION')
    def test_changed_inputs_and_stale_verified_contact_return_to_fixed_sources(self):
        base={'applicable_outcomes':['NOT_FOUND'],'has_qualified_contact':True,'input_changed':False,'cache_checked_at':'2026-11-01T09:00:00Z','now':'2026-12-06T09:00:00Z','ai_configured':True}
        self.assertEqual(contact_research_action(**base),'RUN_FIXED_SOURCES')
        self.assertEqual(contact_research_action(**{**base,'has_qualified_contact':False,'input_changed':True}),'RUN_FIXED_SOURCES')

class FixedSourceExhaustionTest(unittest.TestCase):
    def test_restricted_or_unavailable_sources_do_not_authorize_ai_search(self):
        base={'has_qualified_contact':False,'input_changed':False,'cache_checked_at':None,
              'now':'2026-12-06T09:00:00Z','ai_configured':True}
        for outcomes,action in [(['NOT_ALLOWED'],'NEEDS_ACCESS_REVIEW'),
                                (['NOT_FOUND','NOT_ALLOWED'],'NEEDS_ACCESS_REVIEW'),
                                (['UNAVAILABLE'],'WAIT_SOURCE_RECOVERY'),
                                ([], 'NEEDS_RESEARCH_CONFIGURATION')]:
            with self.subTest(outcomes=outcomes):
                self.assertEqual(contact_research_action(applicable_outcomes=outcomes,**base),action)

    def test_unrecognized_status_is_not_mistaken_for_exhausted_research(self):
        with self.assertRaisesRegex(ValueError,'RESEARCH_OUTCOME_INVALID'):
            contact_research_action(applicable_outcomes=['HTTP_200'],has_qualified_contact=False,
                input_changed=False,cache_checked_at=None,now='2026-12-06T09:00:00Z',ai_configured=True)


if __name__=='__main__':unittest.main()
