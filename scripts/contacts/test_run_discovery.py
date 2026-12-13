from datetime import date
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import unittest
import json
from urllib.parse import urlsplit
from test_source_dispatch import registry
from fixed_source_scan import ScanError
from run_discovery import run_registry


class DiscoveryRunContract(unittest.TestCase):
    def offline_run(self, recipe_patch, pages, *, through=date(2026, 11, 30)):
        """Replace external HTTP/DNS only; exercise real transport and scanner."""
        data = registry(); data['sources'][0]['configuration']['scanRecipe'].update(recipe_patch)
        calls = []
        def open_response(opener, request, timeout):
            calls.append(request.full_url)
            if urlsplit(request.full_url).path == '/robots.txt':
                body = b'User-agent: *\nAllow: /\n'
            else:
                body = json.dumps(pages.pop(0)).encode()
            result = BytesIO(body); result.status = 200
            return result
        with TemporaryDirectory() as directory, \
             patch('run_discovery.urllib.request.OpenerDirector.open', new=open_response), \
             patch('run_discovery.socket.getaddrinfo', return_value=[(2, 1, 6, '', ('8.8.8.8', 443))]), \
             patch('run_discovery.time.sleep'):
            result = run_registry(data, raw_directory=Path(directory), since=date(2026, 11, 24), through=through, mode='REVIEW')
        return result, calls

    def test_saved_daily_limits_complete_every_day_beyond_the_legacy_five_pages(self):
        result, calls = self.offline_run({'dateSliceDays': 1, 'maxPages': 60, 'requestLimit': 64}, [[] for _ in range(6)])
        row = result['reads'][0]
        self.assertEqual(row['outcome'], 'COMPLETE')
        self.assertTrue(row['allPagesComplete'])
        self.assertEqual(row['requests'], 7)
        self.assertEqual(len(calls), 7)

    def test_saved_request_ceiling_returns_partial_without_requesting_the_next_day(self):
        result, calls = self.offline_run({'dateSliceDays': 1, 'maxPages': 60, 'requestLimit': 4}, [[] for _ in range(6)])
        row = result['reads'][0]
        self.assertEqual(row['outcome'], 'PARTIAL_BUDGET')
        self.assertFalse(row['allPagesComplete'])
        self.assertEqual(row['requests'], 4)
        self.assertEqual(len(calls), 4)
        self.assertFalse(result['allReadyReadsComplete'])
        self.assertEqual(result['checkpointsAdvanced'], 0)

    def test_saved_page_ceiling_is_not_reset_for_the_next_day(self):
        result, calls = self.offline_run({'dateSliceDays': 1, 'maxPages': 2, 'requestLimit': 64}, [[] for _ in range(6)])
        self.assertEqual(result['reads'][0]['outcome'], 'PARTIAL_BUDGET')
        self.assertEqual(len(calls), 3)

    def test_date_corrected_duplicate_stops_runtime_without_publishing_counts_or_advancing_checkpoint(self):
        pages = [[{'record_id': '1', 'applied': '2026-11-24T00:00:00.000'}],
                 [{'record_id': '1', 'applied': '2026-11-25T00:00:00.000'}], [], [], [], []]
        result, calls = self.offline_run({'dateSliceDays': 1, 'maxPages': 6, 'requestLimit': 8}, pages)
        row = result['reads'][0]
        self.assertEqual(row['outcome'], 'STOPPED')
        self.assertEqual(row['reason'], 'SOURCE_DUPLICATE_RECORD_ID')
        self.assertNotIn('recordCount', row)
        self.assertNotIn('candidateCount', row)
        self.assertEqual(len(calls), 3)
        self.assertFalse(result['allReadyReadsComplete'])
        self.assertEqual(result['checkpointsAdvanced'], 0)

    def test_missing_limits_keep_the_original_five_page_budget(self):
        pages = [[{'record_id': str(day*100+row), 'applied': '2026-11-24T00:00:00.000'} for row in range(100)] for day in range(1, 6)]
        result, calls = self.offline_run({}, pages)
        self.assertEqual(result['reads'][0]['outcome'], 'PARTIAL_BUDGET')
        self.assertEqual(result['reads'][0]['recordCount'], 500)
        self.assertEqual(len(calls), 6)

    def test_invalid_saved_budgets_stop_before_robots_or_any_source_request(self):
        for key, values in [('maxPages', (0, 61, True, '60')), ('requestLimit', (0, 1, 65, True, '64'))]:
            for value in values:
                with self.subTest(key=key, value=value):
                    result, calls = self.offline_run({key: value}, [])
                    self.assertEqual(result['reads'][0]['outcome'], 'STOPPED')
                    self.assertEqual(result['reads'][0]['reason'], 'SCAN_RUNTIME_BUDGET_INVALID')
                    self.assertEqual(calls, [])

    def test_unconfigured_regions_do_not_call_transport_or_report_zero_results(self):
        with TemporaryDirectory() as directory,patch('run_discovery.PublicReadTransport') as transport:
            result=run_registry(registry(),raw_directory=Path(directory),since=date(2026,11,8),through=date(2026,12,8))
            transport.assert_not_called();self.assertEqual(result['reads'],[]);self.assertFalse(result['allRegionsRunnable']);self.assertEqual(result['checkpointsAdvanced'],0)

    def test_transport_denial_is_explicit_and_never_reports_success_or_zero_opportunities(self):
        with TemporaryDirectory() as directory,patch('run_discovery.PublicReadTransport') as transport:
            transport.return_value.prepare.side_effect=ScanError('ROBOTS_UNAVAILABLE');transport.return_value.requests=1
            result=run_registry(registry(),raw_directory=Path(directory),since=date(2026,11,8),through=date(2026,12,8),mode='REVIEW')
            row=result['reads'][0];self.assertEqual(row['outcome'],'STOPPED');self.assertEqual(row['reason'],'ROBOTS_UNAVAILABLE');self.assertNotIn('recordCount',row);self.assertFalse(result['allReadyReadsComplete'])

    def test_same_origin_does_not_retry_another_source_after_robots_failure(self):
        data=registry();second={**data['sources'][0],'id':8,'key':'fixture-second'}
        data['sources'].append(second);data['routes'].append({'regionId':3,'sourceId':8,'purpose':'DISCOVER'})
        data['fieldMappings'] += [{**row,'sourceId':8} for row in data['fieldMappings'][:]]
        with TemporaryDirectory() as directory,patch('run_discovery.PublicReadTransport') as transport:
            transport.return_value.prepare.side_effect=ScanError('ROBOTS_UNAVAILABLE');transport.return_value.requests=1
            result=run_registry(data,raw_directory=Path(directory),since=date(2026,11,8),through=date(2026,12,8),mode='REVIEW')
            self.assertEqual(transport.call_count,1);self.assertEqual(result['reads'][1]['reason'],'ORIGIN_PRIOR_DENIAL_OR_ROBOTS_FAILURE')


class StandardLibraryStartupTest(unittest.TestCase):
    def test_discovery_cli_starts_without_undeclared_site_packages(self):
        import subprocess
        import sys
        result = subprocess.run([sys.executable, '-S', str(Path(__file__).with_name('run_discovery.py')), '--help'],
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('--registry', result.stdout)



class PolicyReadContract(unittest.TestCase):
    def test_html_negotiation_keeps_public_origin_robots_and_stop_rules(self):
        from run_discovery import PublicReadTransport
        from urllib.robotparser import RobotFileParser
        seen=[]
        def response(_opener,request,timeout):
            seen.append((request.full_url,request.get_header('Accept'),request.get_header('User-agent')))
            raw=BytesIO(b'<html>Public policy</html>');raw.status=200
            return raw
        with TemporaryDirectory() as folder,patch('run_discovery.urllib.request.OpenerDirector.open',new=response), \
              patch('run_discovery.socket.getaddrinfo',return_value=[(2,1,6,'',('8.8.8.8',443))]), \
              patch('run_discovery.time.sleep'):
            t=PublicReadTransport(Path(folder)/'capture')
            t.origin=urlsplit('https://data.fixture.gov/')
            t.robots=RobotFileParser()
            t.robots.parse(['User-agent: *','Allow: /'])
            self.assertEqual(t.read_html('https://data.fixture.gov/policy')['status'],200)
            self.assertEqual(seen[0][1],'text/html')
            self.assertEqual(seen[0][2],'SignFlow-public-source-review/1.0')
            with self.assertRaisesRegex(ScanError,'SOURCE_ORIGIN_CHANGED'):
                t.read_html('https://other.gov/policy')
            t.stopped=True
            with self.assertRaisesRegex(ScanError,'SOURCE_REQUEST_BUDGET_OR_DENIAL'):
                t.read_html('https://data.fixture.gov/policy')
            t.stopped=False
            t.robots=RobotFileParser()
            t.robots.parse(['User-agent: *','Disallow: /'])
            with self.assertRaisesRegex(ScanError,'ROBOTS_DISALLOWED'):
                t.read_html('https://data.fixture.gov/policy')
            self.assertEqual(len(seen),1)

if __name__=='__main__':unittest.main()
