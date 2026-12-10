"""Shared repeatable collection contract, synthetic government records only."""
from copy import deepcopy
from datetime import date
import json
import unittest
from urllib.parse import parse_qs, urlsplit
from fixed_source_scan import scan_source, registered_source, ScanError


def source(platform='SOCRATA'):
    return {'key': 'fixture-government', 'version': 2, 'status': 'VERIFIED',
            'permission': 'PUBLIC_READ', 'endpoint': 'https://data.example.gov/resource/abcd-efgh.json' if platform == 'SOCRATA' else 'https://maps.example.gov/FeatureServer/0/query',
            'configuration': {'scanRecipe': {'version': 1, 'platform': platform,
                'stream': 'APPLICATIONS', 'idField': 'record_id', 'dateField': 'applied',
                'dateMode': 'NOMINAL_ISO' if platform == 'SOCRATA' else 'UTC_EPOCH_MS',
                'idMode': 'TEXT' if platform == 'SOCRATA' else 'INTEGER',
                'select': ['record_id', 'applied', 'scope'], 'baseWhere': "class = 'Commercial'"}}}


def record(number, platform='SOCRATA'):
    return {'record_id': str(number) if platform == 'SOCRATA' else number,
            'applied': '2026-11-24T00:00:00.000' if platform == 'SOCRATA' else 1795478400000,
            'scope': 'Synthetic storefront fitout'}


def response(rows, platform='SOCRATA', **patch):
    body = rows if platform == 'SOCRATA' else {'features': [{'attributes': x} for x in rows], **patch}
    return {'status': 200, 'body': json.dumps(body).encode(), 'observedAt': '2026-12-07T06:00:00Z'}


class FixedSourceScanContract(unittest.TestCase):
    def registry(self):
        current={**source(),'id':2,'kind':'APPLICATION'}
        return {'regions':[{'id':95,'key':'US:WA:CITY:SEATTLE'}],
                'sources':[{**current,'id':1,'version':1},current],
                'routes':[{'regionId':95,'sourceId':2,'purpose':'DISCOVER'}],
                'fieldMappings':[{'sourceId':2,'sourceField':field} for field in ['record_id','applied']]}

    def test_registry_selects_latest_explicit_region_route_without_changing_snapshot(self):
        registry=self.registry();before=deepcopy(registry)
        selected=registered_source(registry,region_key='US:WA:CITY:SEATTLE',source_key='fixture-government')
        self.assertEqual(selected['version'],2)
        selected['configuration']['scanRecipe']['idField']='changed'
        self.assertEqual(registry,before)

    def test_registry_does_not_guess_region_or_fall_back_from_a_new_unrouted_version(self):
        for patch in ['region','route','latest']:
            registry=self.registry()
            if patch=='region':registry['regions']=[]
            elif patch=='route':registry['routes']=[]
            else:registry['sources'].append({**source(),'id':3,'version':3,'kind':'APPLICATION'})
            with self.subTest(patch=patch),self.assertRaises(ScanError):
                registered_source(registry,region_key='US:WA:CITY:SEATTLE',source_key='fixture-government')

    def test_registry_requires_application_kind_and_source_mapped_cursor_fields(self):
        for patch in ['kind','mapping']:
            registry=self.registry()
            if patch=='kind':registry['sources'][-1]['kind']='ISSUED_PERMIT'
            else:registry['fieldMappings'].pop()
            with self.subTest(patch=patch),self.assertRaises(ScanError):
                registered_source(registry,region_key='US:WA:CITY:SEATTLE',source_key='fixture-government')

    def run_scan(self, s, pages, **options):
        calls, captures = [], []
        def read(url):
            calls.append(url)
            return pages.pop(0)
        result = scan_source(s, region_key='US:XX:CITY:FIXTURE', since=date(2026, 11, 8), through=date(2026, 12, 8),
                             read=read, capture=lambda item: captures.append(item), mode='REVIEW', page_size=2, **options)
        return result, calls, captures

    def test_two_full_pages_need_terminal_page_and_strict_keyset(self):
        result, calls, saved = self.run_scan(source(), [response([record(1), record(2)]), response([record(3), record(4)]), response([])])
        self.assertEqual(len(calls), 3)
        self.assertEqual(result['recordCount'], 4)
        self.assertTrue(result['allPagesComplete'])
        self.assertIn("record_id > '2'", parse_qs(urlsplit(calls[1]).query)['$where'][0])
        self.assertEqual(parse_qs(urlsplit(calls[0]).query)['$order'], ['applied asc,record_id asc'])
        self.assertEqual(len(saved), 3)
        self.assertFalse(result['archiveCommitted'])
        self.assertNotIn('checkpoint', result)

    def test_arcgis_uses_original_date_and_integer_id_without_offset(self):
        result, calls, _ = self.run_scan(source('ARCGIS'), [response([record(1, 'ARCGIS'), record(2, 'ARCGIS')], 'ARCGIS', exceededTransferLimit=True), response([record(3, 'ARCGIS')], 'ARCGIS')])
        params = parse_qs(urlsplit(calls[1]).query)
        self.assertIn('record_id > 2', params['where'][0])
        self.assertIn("TIMESTAMP '2026-11-24 00:00:00.000'", params['where'][0])
        self.assertNotIn('resultOffset', params)
        self.assertEqual(result['recordCount'], 3)

    def test_socrata_numeric_ids_are_json_decimal_strings_but_cursor_comparison_is_numeric(self):
        s=source();s['configuration']['scanRecipe']['idMode']='INTEGER'
        result,calls,_=self.run_scan(s,[response([record(9),record(10)]),response([])])
        self.assertEqual(result['recordIds'],['9','10'])
        self.assertIn('record_id > 10',parse_qs(urlsplit(calls[1]).query)['$where'][0])
        with self.assertRaisesRegex(ScanError,'SOURCE_SCHEMA_DRIFT'):
            self.run_scan(s,[response([{**record(1),'record_id':'1e5'}])])

    def test_repeated_page_or_backward_record_is_not_a_successful_empty_result(self):
        with self.assertRaisesRegex(ScanError, 'SOURCE_ORDER_DID_NOT_ADVANCE'):
            self.run_scan(source(), [response([record(1), record(2)]), response([record(1)])])

    def test_truncated_budget_is_explicit_and_cannot_advance_checkpoint(self):
        result, _, _ = self.run_scan(source(), [response([record(1), record(2)])], max_pages=1)
        self.assertFalse(result['allPagesComplete'])
        self.assertEqual(result['outcome'], 'PARTIAL_BUDGET')
        self.assertEqual(result['recordCount'], 2)
        self.assertFalse(result['archiveCommitted'])

    def test_bad_schema_http_and_out_of_window_rows_fail_closed(self):
        for page, message in [(response([{'record_id': 'x'}]), 'SOURCE_SCHEMA_DRIFT'),
                              ({'status': 429, 'body': b'limited', 'observedAt': '2026-12-07T06:00:00Z'}, 'SOURCE_HTTP_429'),
                              (response([{**record(1), 'applied': '2026-01-01T00:00:00.000'}]), 'SOURCE_WINDOW_MISMATCH')]:
            with self.subTest(message=message), self.assertRaisesRegex(ScanError, message):
                self.run_scan(source(), [page])

    def test_active_runtime_never_implicitly_enables_reviewed_or_unlicensed_source(self):
        kwargs = dict(region_key='US:XX', since=date(2026, 11, 8), through=date(2026, 12, 8), read=lambda _: self.fail('network must not run'), capture=lambda _: None)
        with self.assertRaisesRegex(ScanError, 'SOURCE_NOT_ACTIVE'):
            scan_source(source(), **kwargs)
        for patch in ({'permission': 'REVIEW_REQUIRED'}, {'status': 'PAUSED'}):
            s = {**source(), **patch}
            with self.subTest(patch=patch), self.assertRaises(ScanError):
                scan_source(s, mode='REVIEW', **kwargs)

    def test_missing_recipe_private_endpoint_and_sql_injection_are_rejected(self):
        variants = [{**source(), 'configuration': {}}, {**source(), 'endpoint': 'http://127.0.0.1/private'}]
        bad = deepcopy(source()); bad['configuration']['scanRecipe']['dateField'] = 'applied;drop'; variants.append(bad)
        for s in variants:
            with self.subTest(s=s), self.assertRaises(ScanError):
                self.run_scan(s, [])

    def test_signs_never_reuse_application_window(self):
        s = source(); s['configuration']['scanRecipe']['stream'] = 'SIGNS'
        with self.assertRaisesRegex(ScanError, 'SIGN_SCOPE_REQUIRES_SEPARATE_PLAN'):
            self.run_scan(s, [])

    def test_same_capture_replayed_twice_preserves_row_ids_and_raw_hashes(self):
        a, _, captures1 = self.run_scan(source(), [response([record(1)])])
        b, _, captures2 = self.run_scan(source(), [response([record(1)])])
        self.assertEqual(a['recordIds'], b['recordIds'])
        self.assertEqual(captures1[0]['rawHash'], captures2[0]['rawHash'])
        self.assertEqual(a['scopeKey'], b['scopeKey'])

    def sliced_scan(self, pages, *, max_pages=20):
        s = source(); s['configuration']['scanRecipe']['dateSliceDays'] = 1
        calls, saved = [], []
        def read(url):
            calls.append(url)
            self.assertLessEqual(len(calls), len(pages), 'reader skipped or retried a day')
            return pages[len(calls)-1]
        result = scan_source(s, region_key='US:XX:CITY:FIXTURE', since=date(2026, 11, 24), through=date(2026, 11, 27),
                             read=read, capture=saved.append, mode='REVIEW', page_size=2, max_pages=max_pages)
        return result, calls, saved

    def test_daily_scan_finishes_same_day_keyset_and_empty_day_before_next_day(self):
        last = {**record(0), 'applied': '2026-11-26T00:00:00.000'}
        result, calls, saved = self.sliced_scan([
            response([record(1), record(2)]), response([]), response([]), response([last])])
        self.assertEqual(result['recordIds'], ['1', '2', '0'])
        self.assertEqual(result['outcome'], 'COMPLETE')
        self.assertTrue(result['allPagesComplete'])
        where = [parse_qs(urlsplit(url).query)['$where'][0] for url in calls]
        self.assertIn("applied < '2026-11-25T00:00:00.000'", where[0])
        self.assertIn("record_id > '2'", where[1])
        self.assertIn("applied >= '2026-11-25T00:00:00.000'", where[2])
        self.assertIn("applied >= '2026-11-26T00:00:00.000'", where[3])
        self.assertNotIn('record_id >', where[3])
        self.assertEqual([page['page'] for page in saved], [1, 2, 3, 4])
        self.assertEqual([page['sliceSince'] for page in saved], ['2026-11-24', '2026-11-24', '2026-11-25', '2026-11-26'])
        self.assertEqual([page['sliceThrough'] for page in saved], ['2026-11-25', '2026-11-25', '2026-11-26', '2026-11-27'])
        for page in saved:
            self.assertEqual((page['sourceKey'], page['sourceVersion'], page['regionKey']),
                             ('fixture-government', 2, 'US:XX:CITY:FIXTURE'))
            self.assertEqual((page['since'], page['through']), ('2026-11-24', '2026-11-27'))
            self.assertEqual(page['scopeKey'], result['scopeKey'])

    def test_daily_page_budget_is_shared_across_days_even_when_a_day_is_empty(self):
        for pages, count in [([response([record(1)]), response([])], 1), ([response([])], 0)]:
            with self.subTest(count=count):
                result, calls, _ = self.sliced_scan(pages, max_pages=len(pages))
                self.assertEqual(result['outcome'], 'PARTIAL_BUDGET')
                self.assertFalse(result['allPagesComplete'])
                self.assertEqual(result['recordCount'], count)
                self.assertEqual(len(calls), len(pages))
                self.assertFalse(result['archiveCommitted'])
                self.assertNotIn('checkpoint', result)

    def test_failed_daily_page_is_captured_and_stops_before_later_day(self):
        for bad, message in [({'status': 500, 'body': b'error', 'observedAt': '2026-12-07T06:00:00Z'}, 'SOURCE_HTTP_500'),
                             ({'status': 503, 'body': b'unavailable', 'observedAt': '2026-12-07T06:00:00Z'}, 'SOURCE_HTTP_503'),
                             (response([{'record_id': 'x'}]), 'SOURCE_SCHEMA_DRIFT')]:
            s = source(); s['configuration']['scanRecipe']['dateSliceDays'] = 1
            pages = [response([record(1)]), bad]; calls, saved = [], []
            def read(url):
                calls.append(url)
                return pages[len(calls)-1]
            with self.subTest(message=message):
                with self.assertRaisesRegex(ScanError, message):
                    scan_source(s, region_key='US:XX', since=date(2026, 11, 24), through=date(2026, 11, 27),
                                read=read, capture=saved.append, mode='REVIEW', page_size=2)
                self.assertEqual(len(calls), 2)
                self.assertEqual(saved[-1]['body'], bad['body'])

    def test_daily_source_response_cannot_leak_another_day_inside_the_full_window(self):
        with self.assertRaisesRegex(ScanError, 'SOURCE_WINDOW_MISMATCH'):
            self.sliced_scan([response([{**record(1), 'applied': '2026-11-25T00:00:00.000'}])])

    def test_same_source_id_after_daily_date_correction_is_captured_then_rejected(self):
        s = source(); s['configuration']['scanRecipe']['dateSliceDays'] = 1
        pages = [response([record(1)]), response([{**record(1), 'applied': '2026-11-25T00:00:00.000'}])]
        calls, saved = [], []
        def read(url):
            calls.append(url)
            return pages[len(calls)-1] if len(calls) <= 2 else response([])
        with self.assertRaisesRegex(ScanError, 'SOURCE_DUPLICATE_RECORD_ID'):
            scan_source(s, region_key='US:XX', since=date(2026, 11, 24), through=date(2026, 11, 27),
                        read=read, capture=saved.append, mode='REVIEW', page_size=2)
        self.assertEqual(len(calls), 2)
        self.assertEqual([page['body'] for page in saved], [page['body'] for page in pages])

    def test_changed_date_does_not_allow_duplicate_ids_in_an_unsliced_window(self):
        for platform in ('SOCRATA', 'ARCGIS'):
            first = record(1, platform)
            second = {**first, 'applied': '2026-11-25T00:00:00.000' if platform == 'SOCRATA' else 1795564800000}
            with self.subTest(platform=platform), self.assertRaisesRegex(ScanError, 'SOURCE_DUPLICATE_RECORD_ID'):
                self.run_scan(source(platform), [response([first, second], platform), response([], platform)])

    def test_date_slicing_rejects_unsupported_platform_mode_and_non_integer_days(self):
        variants = []
        for value in (None, 0, 2, True, '1'):
            s = source(); s['configuration']['scanRecipe']['dateSliceDays'] = value; variants.append(s)
        for platform, date_mode in [('ARCGIS', 'UTC_EPOCH_MS'), ('SOCRATA', 'UTC_EPOCH_MS')]:
            s = source(platform); s['configuration']['scanRecipe'].update(dateSliceDays=1, dateMode=date_mode); variants.append(s)
        for s in variants:
            with self.subTest(recipe=s['configuration']['scanRecipe']), self.assertRaisesRegex(ScanError, 'SCAN_DATE_SLICE_INVALID'):
                scan_source(s, region_key='US:XX', since=date(2026, 11, 24), through=date(2026, 11, 27),
                            read=lambda _: self.fail('invalid slicing must reject before reading'), capture=lambda _: None, mode='REVIEW')


if __name__ == '__main__':
    unittest.main()
