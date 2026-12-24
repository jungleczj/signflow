"""Contract tests use synthetic source metadata, never contact values or people."""
import copy
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest

from dynamic_source_registry import (
    canonical_url, plan_discoveries, render_sql, select_region_sources,
    snapshot_export_sql, write_private,
)


class DynamicRegistryContract(unittest.TestCase):
    def snapshot(self):
        return {
            'regions': [
                {'id': 1, 'key': 'US', 'parentId': None},
                {'id': 2, 'key': 'US:TN', 'parentId': 1},
                {'id': 3, 'key': 'US:TN:CITY:NASHVILLE', 'parentId': 2},
                {'id': 4, 'key': 'US:TX', 'parentId': 1},
            ],
            'sources': [{
                'id': 10, 'key': 'contact:merchant-website', 'version': 1,
                'kind': 'CONTACT', 'channelKey': 'merchant-website',
                'platform': 'MERCHANT_WEBSITE', 'name': 'Merchant website',
                'url': 'https://schema.org/Organization',
                'accessMethod': 'PUBLIC_RESEARCH_CATALOG',
                'publicationStage': 'IDENTITY_OR_CONTACT',
                'status': 'DISCOVERED', 'permission': 'REVIEW_REQUIRED',
                'permissionUrl': None, 'sampleReadable': False,
                'verification': 'UNVERIFIED', 'configuration': {},
            }],
            'routes': [],
            'leads': [{'id': 20, 'regionId': 3}],
            'records': [{
                'id': 30, 'sourceId': 10,
                'url': 'https://example.test/directory/discovery',
                'recordId': 'discovery-1', 'rawHash': 'sha256:' + 'a' * 64,
                'observedAt': '2026-12-06T00:00:00+00:00',
                'permission': 'PUBLIC_READ', 'permissionUrl': 'https://example.test/terms',
            }],
            'winnerReceipts': [], 'searches': [],
        }

    def discovery(self, **changes):
        result = {
            'entryUrl': 'https://new-channel.test/lookup',
            'channelKey': 'new-business-register', 'sourceKind': 'IDENTITY',
            'providerPlatform': 'NEW_UNKNOWN_PLATFORM',
            'regionKey': 'US:TN:CITY:NASHVILLE', 'leadId': 20,
            'parentSourceKey': 'contact:merchant-website',
            'scope': 'REGION_CHANNEL', 'discoveredBy': 'SAVED_SOURCE',
            'discoveryRecordId': 30, 'rawHash': 'sha256:' + 'a' * 64,
            'accessMethod': 'PUBLIC_HTTP_READ',
        }
        result.update(changes)
        return result

    def plan(self, snapshot=None, discoveries=None):
        return plan_discoveries(snapshot or self.snapshot(), discoveries or [self.discovery()],
                                actor='system:task150', idempotency_key='task150:registry:1')

    def qualified(self):
        db = self.snapshot()
        db['sources'].append({**db['sources'][0], 'id': 11, 'key': 'contact:sampled-directory',
                              'platform': 'NEW_UNKNOWN_PLATFORM', 'channelKey': 'new-business-register',
                              'url': 'https://new-channel.test/lookup',
                              'status': 'VERIFIED', 'permission': 'PUBLIC_READ',
                              'permissionUrl': 'https://new-channel.test/terms',
                              'sampleReadable': True, 'verification': 'SAMPLE_READ'})
        db['records'].append({**db['records'][0], 'id': 31, 'sourceId': 11,
                              'url': 'https://new-channel.test/listing/fixture',
                              'permissionUrl': 'https://new-channel.test/terms'})
        db['winnerReceipts'] = [{'candidateId': 40, 'leadId': 20, 'recordIds': [31, 32],
                                 'ruleVersion': 'contact-multisource-v2'}]
        db['contactEvidence'] = [{'candidateId': 40, 'recordId': 31, 'claimType': 'CONTACT_VALUE'}]
        return db

    def test_unknown_platform_is_registered_without_editing_channel_array(self):
        plan = self.plan()
        self.assertEqual(len(plan['sources']), 1)
        source = plan['sources'][0]
        self.assertEqual(source['platform'], 'NEW_UNKNOWN_PLATFORM')
        self.assertEqual(source['status'], 'DISCOVERED')
        self.assertEqual(source['permission'], 'REVIEW_REQUIRED')
        self.assertEqual(source['configuration']['dynamicRegistry']['discoveries'][0]['leadId'], 20)
        self.assertEqual(plan['routes'][0]['regionKey'], 'US:TN:CITY:NASHVILLE')

    def test_duplicate_url_and_publisher_coalesce_and_keep_provenance(self):
        events = [self.discovery(entryUrl='https://new-channel.test/lookup/?utm_source=search#result'),
                  self.discovery(entryUrl='https://new-channel.test/lookup'),
                  self.discovery(entryUrl='https://mirror.test/lookup',
                                 originalPublisherUrl='https://new-channel.test/')]
        plan = self.plan(discoveries=events)
        self.assertEqual(len(plan['sources']), 1)
        cfg = plan['sources'][0]['configuration']['dynamicRegistry']
        self.assertEqual(cfg['independenceGroup'], 'publisher:new-channel.test')
        self.assertEqual(len(cfg['entryUrls']), 2)

    def test_ai_score_and_verification_flags_cannot_certify_contact(self):
        event = self.discovery(discoveredBy='AI_SEARCH', status='ACTIVE', verification='VERIFIED',
                               permission='PUBLIC_READ', score=100, winner=True, sampleReadable=True)
        source = self.plan(discoveries=[event])['sources'][0]
        self.assertEqual((source['status'], source['permission']), ('DISCOVERED', 'REVIEW_REQUIRED'))

    def test_catalog_readability_without_contact_winner_is_only_discovered(self):
        db = self.qualified()
        db['winnerReceipts'] = []
        source = self.plan(db, [self.discovery(sampleRecordId=31)])['sources'][0]
        self.assertEqual(source['status'], 'DISCOVERED')
        self.assertFalse(source['configuration']['dynamicRegistry']['contactQualified'])

    def test_winner_role_or_store_evidence_does_not_verify_contact_channel(self):
        db = self.qualified()
        db['contactEvidence'][0]['claimType'] = 'STORE_MATCH'
        source = self.plan(db, [self.discovery(sampleRecordId=31)])['sources'][0]
        self.assertEqual(source['status'], 'DISCOVERED')

    def test_qualified_sample_and_db_winner_create_new_verified_version(self):
        source = self.plan(self.qualified(), [self.discovery(sampleRecordId=31)])['sources'][0]
        self.assertEqual(source['key'], 'contact:sampled-directory')
        self.assertEqual(source['version'], 2)
        self.assertEqual((source['status'], source['permission']), ('VERIFIED', 'PUBLIC_READ'))
        self.assertFalse(source['earlyLeadReady'])
        self.assertEqual(source['configuration']['dynamicRegistry']['winnerCandidateIds'], [40])

    def test_robots_denial_pauses_even_a_qualified_source(self):
        db = self.qualified()
        db['records'].append({**db['records'][0], 'id': 33,
                              'url': 'https://new-channel.test/robots.txt'})
        event = self.discovery(sampleRecordId=31, accessCheck={
            'type': 'ROBOTS', 'allowed': False, 'evidenceRecordId': 33,
            'rawHash': 'sha256:' + 'a' * 64,
        })
        source = self.plan(db, [event])['sources'][0]
        self.assertEqual((source['status'], source['permission']), ('PAUSED', 'NOT_ALLOWED'))
        self.assertFalse(source['configuration']['dynamicRegistry']['contactQualified'])

    def test_captcha_word_or_ai_denial_is_not_an_explicit_robots_observation(self):
        event = self.discovery(accessDenied=True, captcha=True,
                               accessCheck={'type': 'HTML_TOKEN', 'allowed': False})
        self.assertEqual(self.plan(discoveries=[event])['sources'][0]['status'], 'DISCOVERED')

    def test_archived_http_denials_pause_without_claiming_robots_prohibition(self):
        for status in (401, 403, 429):
            with self.subTest(status=status):
                db = self.qualified()
                db['records'].append({**db['records'][0], 'id': 33,
                                      'url': 'https://new-channel.test/lookup',
                                      'httpStatus': status})
                event = self.discovery(sampleRecordId=31, accessCheck={
                    'type': 'HTTP_STATUS', 'httpStatus': status,
                    'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
                })
                source = self.plan(db, [event])['sources'][0]
                self.assertEqual((source['status'], source['permission']),
                                 ('PAUSED', 'REVIEW_REQUIRED'))
                self.assertFalse(source['sampleReadable'])
                self.assertFalse(source['configuration']['dynamicRegistry']['contactQualified'])
                denial = source['configuration']['dynamicRegistry']['restriction']
                self.assertEqual((denial['kind'], denial['httpStatus']), ('HTTP_ACCESS_DENIED', status))

    def test_http_denial_requires_archived_exact_status_url_hash_and_utc(self):
        invalid = [
            ('missing', None), ('unknown_format', {}), ('different_status', {'httpStatus': 200}),
            ('wrong_url', {'httpStatus': 403, 'url': 'https://new-channel.test/private'}),
            ('wrong_origin', {'httpStatus': 403, 'url': 'https://other.test/lookup'}),
            ('wrong_hash', {'httpStatus': 403, 'rawHash': 'sha256:' + 'b' * 64}),
            ('non_utc', {'httpStatus': 403, 'observedAt': '2026-12-06T08:00:00+08:00'}),
        ]
        for label, change in invalid:
            with self.subTest(case=label):
                db = self.snapshot()
                if change is not None:
                    db['records'].append({**db['records'][0], 'id': 33,
                                          'url': 'https://new-channel.test/lookup', **change})
                event = self.discovery(accessCheck={
                    'type': 'HTTP_STATUS', 'httpStatus': 403,
                    'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
                })
                with self.assertRaises(ValueError):
                    self.plan(db, [event])

    def test_http_denial_does_not_relax_an_existing_not_allowed_source(self):
        db = self.qualified()
        db['sources'][-1].update(status='PAUSED', permission='NOT_ALLOWED')
        db['records'].append({**db['records'][0], 'id': 33,
                              'url': 'https://new-channel.test/lookup', 'httpStatus': 403})
        event = self.discovery(accessCheck={
            'type': 'HTTP_STATUS', 'httpStatus': 403,
            'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
        })
        self.assertEqual(self.plan(db, [event])['sources'][0]['permission'], 'NOT_ALLOWED')

    def test_http_pause_replay_preserves_review_required_permission(self):
        db = self.snapshot()
        db['records'].append({**db['records'][0], 'id': 33,
                              'url': 'https://new-channel.test/lookup', 'httpStatus': 403})
        event = self.discovery(accessCheck={
            'type': 'HTTP_STATUS', 'httpStatus': 403,
            'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
        })
        saved = self.plan(db, [event])['sources'][0]
        saved['id'] = 11
        db['sources'].append(saved)
        repeated = self.plan(db, [event])['sources'][0]
        self.assertEqual((repeated['version'], repeated['status'], repeated['permission']),
                         (1, 'PAUSED', 'REVIEW_REQUIRED'))

    def test_http_denial_rejects_missing_hash_or_unsupported_status(self):
        for status, digest in [(200, 'sha256:' + 'a' * 64), (500, 'sha256:' + 'a' * 64),
                               (True, 'sha256:' + 'a' * 64), (403, None)]:
            with self.subTest(status=status, missing_hash=digest is None):
                db = self.snapshot()
                db['records'].append({**db['records'][0], 'id': 33,
                                      'url': 'https://new-channel.test/lookup', 'httpStatus': 403})
                event = self.discovery(accessCheck={
                    'type': 'HTTP_STATUS', 'httpStatus': status,
                    'evidenceRecordId': 33, 'rawHash': digest,
                })
                with self.assertRaises(ValueError):
                    self.plan(db, [event])

    def test_new_robots_denial_overrides_a_prior_temporary_http_pause(self):
        db = self.snapshot()
        db['records'].append({**db['records'][0], 'id': 33,
                              'url': 'https://new-channel.test/lookup', 'httpStatus': 403})
        first_event = self.discovery(accessCheck={
            'type': 'HTTP_STATUS', 'httpStatus': 403,
            'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
        })
        saved = self.plan(db, [first_event])['sources'][0]
        saved['id'] = 11
        db['sources'].append(saved)
        db['records'].append({**db['records'][0], 'id': 34,
                              'url': 'https://new-channel.test/robots.txt'})
        event = self.discovery(accessCheck={
            'type': 'ROBOTS', 'allowed': False,
            'evidenceRecordId': 34, 'rawHash': 'sha256:' + 'a' * 64,
        })
        source = self.plan(db, [event])['sources'][0]
        self.assertEqual(source['permission'], 'NOT_ALLOWED')
        self.assertEqual(source['configuration']['dynamicRegistry']['restriction']['kind'], 'ROBOTS_DENIED')

    def test_http_denial_sql_rechecks_original_response_proof(self):
        db = self.snapshot()
        db['records'].append({**db['records'][0], 'id': 33,
                              'url': 'https://new-channel.test/lookup', 'httpStatus': 403})
        event = self.discovery(accessCheck={
            'type': 'HTTP_STATUS', 'httpStatus': 403,
            'evidenceRecordId': 33, 'rawHash': 'sha256:' + 'a' * 64,
        })
        sql = render_sql(self.plan(db, [event]))
        for proof in ["raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1'",
                      "raw_payload->'httpStatus'='403'::jsonb",
                      "source_url='https://new-channel.test/lookup'",
                      "observed_at='2026-12-06T00:00:00+00:00'::timestamptz",
                      'REGISTRY_HTTP_ACCESS_PROOF_CHANGED']:
            self.assertIn(proof, sql)
        self.assertNotRegex(sql.lower(), r'\b(update|delete|truncate|drop|alter)\s')

    def test_snapshot_http_status_is_an_explicit_format_whitelist(self):
        query = snapshot_export_sql()
        self.assertIn("'httpStatus',case when", query)
        self.assertIn("r.raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1'", query)
        self.assertIn("jsonb_typeof(r.raw_payload->'httpStatus')='number'", query)
        self.assertNotIn("'raw_payload',", query)
        self.assertNotIn("'body',", query)

    def test_single_merchant_social_page_remains_evidence_under_parent(self):
        event = self.discovery(scope='MERCHANT_EVIDENCE', channelKey='social-profile',
                               entryUrl='https://new-social.test/fixture-business')
        plan = self.plan(discoveries=[event])
        self.assertEqual(plan['sources'][0]['key'], 'contact:merchant-website')
        self.assertEqual(plan['sources'][0]['url'], 'https://schema.org/Organization')
        self.assertEqual(plan['sources'][0]['version'], 2)
        self.assertEqual(len(plan['sources']), 1)

    def test_merchant_profile_retains_original_business_independence_group(self):
        db = self.snapshot()
        db['sources'].append({**db['sources'][0], 'id': 11, 'key': 'contact:fixture-official',
                              'url': 'https://fixture-business.test/'})
        event = self.discovery(scope='MERCHANT_EVIDENCE', channelKey='social-profile',
                               entryUrl='https://new-social.test/fixture-business',
                               originalPublisherSourceKey='contact:fixture-official')
        cfg = self.plan(db, [event])['sources'][0]['configuration']['dynamicRegistry']
        self.assertEqual(cfg['discoveries'][0]['independenceGroup'], 'publisher:fixture-business.test')
        self.assertEqual(cfg['discoveries'][0]['originalPublisherSourceKey'], 'contact:fixture-official')

    def test_region_channel_output_does_not_offer_another_citys_merchant_profile(self):
        db = self.qualified()
        db['sources'][-1]['configuration'] = {'dynamicRegistry': {
            'contactQualified': True, 'entryUrls': ['https://new-social.test/nashville'],
            'discoveries': [{'entryUrl': 'https://new-social.test/nashville',
                             'regionKey': 'US:TN:CITY:NASHVILLE', 'scope': 'MERCHANT_EVIDENCE'}]}}
        db['routes'] = [{'sourceId': 11, 'regionId': 1, 'purpose': 'CONTACT', 'priority': 30,
                         'coverageScope': 'US channel only; merchant evidence remains region scoped'}]
        result = select_region_sources(db, 'US:TX')
        self.assertEqual(result[0]['configuration']['dynamicRegistry']['entryUrls'], [])

    def test_unknown_region_or_cross_region_lead_cannot_add_route(self):
        for event in [self.discovery(regionKey='US:ZZ'), self.discovery(regionKey='US:TX')]:
            with self.subTest(region=event['regionKey']):
                with self.assertRaisesRegex(ValueError, 'REGION|LEAD'):
                    self.plan(discoveries=[event])

    def test_missing_raw_provenance_and_mismatched_hash_fail_closed(self):
        for event in [self.discovery(discoveryRecordId=999), self.discovery(rawHash='sha256:' + 'b' * 64)]:
            with self.assertRaisesRegex(ValueError, 'RECORD|HASH'):
                self.plan(discoveries=[event])

    def test_url_canonicalization_preserves_functional_query_and_rejects_secrets(self):
        self.assertEqual(canonical_url('https://NEW.test/a/?b=2&a=1&utm_source=s#part'),
                         'https://new.test/a?a=1&b=2')
        for url in ['http://new.test/', 'https://user:pass@new.test/', 'https://127.0.0.1/',
                    'https://new.test/?token=secret', 'https://new.test/?email=fixture@example.test']:
            with self.subTest(url=url):
                with self.assertRaises(ValueError): canonical_url(url)

    def test_sql_is_insert_only_scoped_idempotent_and_rechecks_real_winner(self):
        plan = self.plan(self.qualified(), [self.discovery(sampleRecordId=31)])
        sql = render_sql(plan)
        for token in ['REGISTRY_SNAPSHOT_STALE', 'registrationKey', 'on conflict',
                      'private.discovery_contact_evidence', 'identity_channels >= 2',
                      'contact_channels >= 2', 'count(*) = 1', 'raw_hash', 'pg_advisory_xact_lock']:
            self.assertIn(token, sql)
        self.assertNotRegex(sql.lower(), r'\b(update|delete|truncate|drop|alter)\s')
        self.assertEqual(sql, render_sql(copy.deepcopy(plan)))
        self.assertIn('\nend;\n$registry_', sql)

    def test_external_registry_guard_never_scores_originals_or_promotes_runner_up(self):
        sql = render_sql(self.plan(self.qualified(), [self.discovery(sampleRecordId=31)]))
        scoped = sql.split('with scoped as (', 1)[1].split('), evidence as (', 1)[0]
        self.assertIn("c.verification_method = 'EXTERNAL_MULTISOURCE'", scoped)
        # A suppressed winner must block the channel, not remove a tied
        # candidate or make the next lower external score eligible.
        before, after = sql.split('from winners w', 1)
        self.assertNotIn('suppression_status', before)
        self.assertIn("w.suppression_status = 'CLEAR'", after)

    def test_new_version_preserves_prior_discovery_provenance_and_replay_is_stable(self):
        db = self.snapshot()
        first = self.plan(db)
        saved = copy.deepcopy(first['sources'][0])
        saved['id'] = 11
        db['sources'].append(saved)
        second = self.plan(db)
        self.assertEqual(second['sources'][0]['version'], saved['version'])
        self.assertEqual(second['sources'][0]['configuration'], saved['configuration'])
        event = self.discovery(entryUrl='https://new-channel.test/other-lookup')
        third = plan_discoveries(db, [event], actor='system:task150', idempotency_key='task150:registry:2')
        cfg = third['sources'][0]['configuration']['dynamicRegistry']
        self.assertEqual(len(cfg['entryUrls']), 2)
        self.assertEqual(len(cfg['discoveries']), 2)

    def test_truncated_snapshot_does_not_plan_partial_directory(self):
        db = self.snapshot()
        db['truncated'] = True
        with self.assertRaisesRegex(ValueError, 'TRUNCATED'):
            self.plan(db)

    def test_region_reads_latest_version_and_never_revives_paused_source(self):
        db = self.qualified()
        cfg = {'dynamicRegistry': {'contactQualified': True}}
        db['sources'][-1]['configuration'] = cfg
        db['routes'] = [{'sourceId': 11, 'regionId': 3, 'purpose': 'CONTACT', 'priority': 30,
                         'coverageScope': 'Nashville only'}]
        self.assertEqual(len(select_region_sources(db, 'US:TN:CITY:NASHVILLE')), 1)
        self.assertEqual(select_region_sources(db, 'US:TX'), [])
        db['sources'].append({**db['sources'][-1], 'id': 12, 'version': 2,
                              'status': 'PAUSED', 'permission': 'NOT_ALLOWED'})
        self.assertEqual(select_region_sources(db, 'US:TN:CITY:NASHVILLE'), [])

    def test_export_sql_omits_contact_values_and_raw_payload(self):
        query = snapshot_export_sql()
        self.assertNotIn("'raw_payload',", query)
        self.assertNotIn("'body',", query)
        self.assertNotIn('contact_value', query)
        self.assertNotIn('display_name', query)
        self.assertIn('private.discovery_source_catalog', query)
        self.assertIn('private.discovery_contact_evidence', query)

    def test_export_searches_preserve_exact_evidence_record_binding(self):
        query = snapshot_export_sql()
        self.assertIn("'evidenceRecordId',q.evidence_record_id", query)

    def test_cli_emits_private_sql_from_saved_files_without_network(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            write_private(directory / 'registry.json', json.dumps(self.snapshot()))
            write_private(directory / 'discoveries.json', json.dumps([self.discovery()]))
            command = [sys.executable, str(Path(__file__).with_name('register-discovered-sources.py')),
                       '--registry', str(directory / 'registry.json'),
                       '--discoveries', str(directory / 'discoveries.json'),
                       '--actor', 'system:task150', '--idempotency-key', 'task150:registry:1',
                       '--output-sql', str(directory / 'registration.sql')]
            result = subprocess.run(command, capture_output=True, text=True, check=False)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(stat.S_IMODE((directory / 'registration.sql').stat().st_mode), 0o600)
            self.assertIn('"sourceVersions": 1', result.stdout)
            self.assertNotIn('new-channel.test', result.stdout)


if __name__ == '__main__':
    unittest.main()
