"""Saved source fixtures are synthetic HTML and metadata, without contact PII."""
from hashlib import sha256
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import unittest

from saved_channel_discovery import discoveries_from_saved_pages


class SavedChannelDiscoveryContract(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.path = Path(self.directory.name) / 'page.html'

    def tearDown(self):
        self.directory.cleanup()

    def fixture(self, html):
        raw = html.encode()
        self.path.write_bytes(raw)
        return {
            'regions': [{'id': 1, 'key': 'US:TX:CITY:AUSTIN'},
                        {'id': 2, 'key': 'US:TN:CITY:NASHVILLE'}],
            'sources': [
                {'id': 1, 'key': 'contact:merchant-fixture', 'version': 1,
                 'url': 'https://merchant.example.com/', 'permission': 'PUBLIC_READ',
                 'kind': 'CONTACT', 'channelKey': 'merchant-website', 'platform': 'MERCHANT-WEBSITE',
                 'name': 'Synthetic source', 'status': 'VERIFIED', 'configuration': {},
                 'accessMethod': 'PUBLIC_HTTP', 'publicationStage': 'CONTACT', 'verification': 'SAMPLE_READ'},
                {'id': 2, 'key': 'contact:new-platform', 'version': 1,
                 'url': 'https://new-platform.example.org/', 'permission': 'REVIEW_REQUIRED',
                 'kind': 'CONTACT', 'channelKey': 'new-platform', 'platform': 'NEW-PLATFORM',
                 'name': 'Synthetic platform', 'status': 'DISCOVERED', 'configuration': {},
                 'accessMethod': 'PUBLIC_HTTP', 'publicationStage': 'CONTACT', 'verification': 'UNVERIFIED'}],
            'records': [{'id': 10, 'sourceId': 1, 'rawHash': 'sha256:' + sha256(raw).hexdigest(),
                         'url': 'https://merchant.example.com/', 'permission': 'PUBLIC_READ',
                         'observedAt': '2026-12-06T00:00:00+00:00',
                         'permissionUrl': 'https://merchant.example.com/terms'}],
            'leads': [{'id': 3, 'regionId': 1}], 'routes': [],
            'searches': [{'leadId': 3, 'sourceId': 1, 'evidenceRecordId': 10, 'outcome': 'AMBIGUOUS'}],
        }

    def page(self, **changes):
        return {'sourceKey': 'contact:merchant-fixture', 'sourceVersion': 1,
                'recordId': 10, 'rawPath': str(self.path), **changes}

    def test_runtime_catalog_platform_without_editing_array(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        results = discoveries_from_saved_pages(db, [self.page()])
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['channelKey'], 'new-platform')
        self.assertNotIn('sampleRecordId', results[0])
        self.assertNotIn('verified', results[0])

    def test_shared_website_multiple_leads_are_bound_to_exact_record(self):
        db = self.fixture('<a href="https://new-platform.example.org/first-shop">Profile</a>')
        db['leads'].append({'id': 4, 'regionId': 2})
        second = Path(self.directory.name) / 'second.html'
        second.write_text('<a href="https://new-platform.example.org/second-shop">Profile</a>')
        db['records'].append({**db['records'][0], 'id': 11,
                              'rawHash': 'sha256:' + sha256(second.read_bytes()).hexdigest(),
                              'url': 'https://merchant.example.com/second-location'})
        db['searches'].append({'leadId': 4, 'sourceId': 1, 'evidenceRecordId': 11, 'outcome': 'AMBIGUOUS'})
        results = discoveries_from_saved_pages(db, [self.page(), self.page(recordId=11, rawPath=str(second))])
        self.assertEqual([(row['leadId'], row['discoveryRecordId']) for row in results], [(3, 10), (4, 11)])
        self.assertEqual(results[1]['regionKey'], 'US:TN:CITY:NASHVILLE')

    def test_no_source_only_or_wrong_version_search_can_bind_record(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        db['searches'][0].pop('evidenceRecordId')
        self.assertEqual(discoveries_from_saved_pages(db, [self.page()]), [])
        db['searches'][0].update(evidenceRecordId=10, sourceId=2)
        self.assertEqual(discoveries_from_saved_pages(db, [self.page()]), [])

    def test_missing_lead_or_region_never_creates_context(self):
        for field in ('leads', 'regions'):
            db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
            db[field] = []
            with self.subTest(field=field):
                self.assertEqual(discoveries_from_saved_pages(db, [self.page()]), [])

    def test_wrong_record_source_or_version_is_rejected(self):
        for change in ({'sourceVersion': 2}, {'sourceKey': 'contact:new-platform'}, {'recordId': 11}):
            db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
            with self.subTest(change=change):
                with self.assertRaisesRegex(ValueError, 'SOURCE|RECORD|ARCHIVE'):
                    discoveries_from_saved_pages(db, [self.page(**change)])

    def test_page_manifest_requires_immutable_record_and_source_version(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        for field in ('recordId', 'sourceVersion'):
            page = self.page()
            page.pop(field)
            with self.subTest(field=field):
                with self.assertRaisesRegex(ValueError, 'MANIFEST'):
                    discoveries_from_saved_pages(db, [page])

    def test_hidden_script_template_and_malformed_closers_do_not_expose_links(self):
        html = '''<div hidden><span></bogus></span><a href="https://new-platform.example.org/hidden">x</a></div>
        <script>"<a href='https://new-platform.example.org/script'>x</a>"</script>
        <template></bogus><a href="https://new-platform.example.org/template">x</a></template>
        <div><template></div><a href="https://new-platform.example.org/broken-template">x</a></template></div>
        <div aria-hidden="TRUE"><a href="https://new-platform.example.org/aria">x</a></div>
        <div style="display: none"><a href="https://new-platform.example.org/style">x</a></div>
        <div inert><a href="https://new-platform.example.org/inert">x</a></div>
        <a href="https://new-platform.example.org/visible">Profile</a>'''
        db = self.fixture(html)
        results = discoveries_from_saved_pages(db, [self.page()])
        self.assertEqual([row['entryUrl'] for row in results], ['https://new-platform.example.org/visible'])

    def test_void_tags_do_not_hide_later_visible_anchor(self):
        db = self.fixture('<input hidden/><wbr><a href="https://new-platform.example.org/visible">x</a>')
        self.assertEqual(len(discoveries_from_saved_pages(db, [self.page()])), 1)

    def test_self_closing_nonvoid_tag_cannot_escape_hidden_html_container(self):
        db = self.fixture('''<template/><a href="https://new-platform.example.org/hidden">x</a></template>
        <div hidden/><a href="https://new-platform.example.org/hidden-too">x</a></div>
        <a href="https://new-platform.example.org/visible">x</a>''')
        results = discoveries_from_saved_pages(db, [self.page()])
        self.assertEqual([row['entryUrl'] for row in results], ['https://new-platform.example.org/visible'])

    def test_hidden_download_and_duplicate_links_are_filtered(self):
        db = self.fixture('''<a hidden href="https://new-platform.example.org/hidden">Hidden</a>
        <a download href="https://new-platform.example.org/file">File</a>
        <a href="https://new-platform.example.org/brand">Profile</a>
        <a href="https://new-platform.example.org/brand?utm_source=mail">Again</a>''')
        self.assertEqual(len(discoveries_from_saved_pages(db, [self.page()])), 1)

    def test_mutated_or_unpermitted_bytes_do_not_generate_source(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        self.path.write_text('changed')
        with self.assertRaisesRegex(ValueError, 'HASH|ARCHIVE'):
            discoveries_from_saved_pages(db, [self.page()])
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        db['records'][0]['permission'] = 'REVIEW_REQUIRED'
        with self.assertRaisesRegex(ValueError, 'PERMISSION|ARCHIVE'):
            discoveries_from_saved_pages(db, [self.page()])

    def test_newly_denied_source_rejects_old_permitted_page(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        db['sources'].append({**db['sources'][0], 'id': 4, 'version': 2, 'permission': 'NOT_ALLOWED', 'status': 'PAUSED'})
        with self.assertRaisesRegex(ValueError, 'PERMITTED|RESTRICTED'):
            discoveries_from_saved_pages(db, [self.page()])

    def test_cli_saved_pages_emits_private_candidate_sql_without_contact_logs(self):
        db = self.fixture('<a href="https://new-platform.example.org/brand">Profile</a>')
        base = Path(self.directory.name)
        (base / 'registry.json').write_text(json.dumps(db))
        (base / 'pages.json').write_text(json.dumps({'pages': [self.page()]}))
        command = [sys.executable, str(Path(__file__).with_name('register-discovered-sources.py')),
                   '--registry', str(base / 'registry.json'), '--saved-pages', str(base / 'pages.json'),
                   '--actor', 'system:task150', '--idempotency-key', 'task150:saved:1',
                   '--output-sql', str(base / 'result.sql'), '--output-plan', str(base / 'result.json')]
        result = subprocess.run(command, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(stat.S_IMODE((base / 'result.sql').stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE((base / 'result.json').stat().st_mode), 0o600)
        self.assertNotIn('example.org', result.stdout + result.stderr)
        plan = json.loads((base / 'result.json').read_text())
        self.assertEqual(plan['sources'][0]['status'], 'DISCOVERED')
        self.assertEqual(plan['sources'][0]['permission'], 'REVIEW_REQUIRED')

    def test_cli_input_modes_are_mutually_exclusive_without_logging_paths(self):
        command = [sys.executable, str(Path(__file__).with_name('register-discovered-sources.py')),
                   '--saved-pages', '/private/sensitive-fixture.json',
                   '--discoveries', '/private/sensitive-other.json']
        result = subprocess.run(command, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 2)
        self.assertNotIn('/private/', result.stdout + result.stderr)

    def test_cli_zero_discoveries_is_explicit_safe_noop(self):
        db = self.fixture('<a href="https://unknown.example.org/brand">Profile</a>')
        base = Path(self.directory.name)
        (base / 'registry.json').write_text(json.dumps(db))
        (base / 'pages.json').write_text(json.dumps([self.page()]))
        command = [sys.executable, str(Path(__file__).with_name('register-discovered-sources.py')),
                   '--registry', str(base / 'registry.json'), '--saved-pages', str(base / 'pages.json'),
                   '--actor', 'system:task150', '--idempotency-key', 'task150:saved:zero',
                   '--output-sql', str(base / 'result.sql')]
        result = subprocess.run(command, capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)['sourceVersions'], 0)
        self.assertIn('No saved published channel discoveries', (base / 'result.sql').read_text())


if __name__ == '__main__':
    unittest.main()
