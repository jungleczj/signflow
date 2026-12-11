"""Synthetic public Range responses; no real URLs, tokens or contacts."""
import re
import unittest
from hashlib import sha256

try:
    from public_document_fetch import fetch_public_document
except ModuleNotFoundError as error:
    if error.name != 'public_document_fetch':
        raise
    fetch_public_document = None

URL = 'https://documents.example.gov/GetDocument.aspx?DocID=SYNTHETIC'
PDF = b'%PDF-1.7\nfixture\n%%EOF\n'


class PublicDocumentFetchTest(unittest.TestCase):
    def run_fetch(self, mutation=None, **kwargs):
        self.assertIsNotNone(fetch_public_document, 'validated Range downloader is missing')
        calls, captures = [], []
        def transport(url, **options):
            calls.append({'url': url, **options})
            if url.endswith('/robots.txt'):
                result = {'url': url, 'status': 404, 'body': b'', 'headers': {}, 'bodyComplete': True}
            else:
                start, end = map(int, re.fullmatch(r'bytes=([0-9]+)-([0-9]+)', options['headers']['Range']).groups())
                end = min(end, len(PDF)-1)
                result = {'url': url, 'status': 206, 'body': PDF[start:end+1], 'bodyComplete': True,
                          'headers': {'Content-Range': f'bytes {start}-{end}/{len(PDF)}',
                                      'ETag': '"synthetic-version-1"', 'Last-Modified': 'Thu, 10 Dec 2026 00:00:00 GMT'}}
            result['observedAt'] = '2026-12-11T00:00:00Z'
            return mutation(result, calls) if mutation else result
        def capture(item):
            captures.append(item)
            return {'captureCommitted': True, 'inputBodyHash': 'sha256:'+sha256(item['body']).hexdigest()}
        result = fetch_public_document(URL, transport=transport, capture=capture,
                                       resolve=lambda _: ['93.184.216.34'], probe_bytes=8, chunk_bytes=8, **kwargs)
        return result, calls, captures

    def test_ordered_complete_ranges_preserve_bytes_hashes_and_stable_version(self):
        result, calls, captures = self.run_fetch(expected_prefix=PDF[:4])
        self.assertEqual(result['outcome'], 'COMPLETE')
        self.assertEqual(result['documentBody'], PDF)
        self.assertEqual(result['documentHash'], 'sha256:'+sha256(PDF).hexdigest())
        self.assertTrue(result['rawProofReady'])
        self.assertEqual(result['prefixComparison'], 'MATCHED_UNTRUSTED_PREFIX_NOT_USED_AS_CACHE')
        self.assertEqual([c['headers'].get('Range') for c in calls[1:]], ['bytes=0-7', 'bytes=8-15', 'bytes=16-22'])
        self.assertEqual(calls[2]['headers']['If-Range'], '"synthetic-version-1"')
        self.assertTrue(all(c['verify_tls'] is True and c['follow_redirects'] is False for c in calls))
        self.assertEqual(len(result['chunks']), 3)
        self.assertTrue(all(c['responseBodyHash'] == 'sha256:'+sha256(c['body']).hexdigest() for c in captures))

    def test_ignored_range_200_stops_once_without_whole_document_proof(self):
        def mutate(r, calls):
            if len(calls) == 2:
                r.update(status=200, body=PDF[:9], bodyComplete=False)
            return r
        result, calls, _ = self.run_fetch(mutate)
        self.assertEqual(result['reason'], 'RANGE_UNSUPPORTED_HTTP_200')
        self.assertEqual(len(calls), 2)
        self.assertFalse(result['rawProofReady'])
        self.assertNotIn('documentHash', result)

    def test_content_range_start_end_total_and_body_length_are_exact(self):
        for header in ('bytes 1-8/22', 'bytes 0-6/22', 'bytes 0-7/7', 'bytes */22', None):
            def mutate(r, calls):
                if len(calls) == 2:
                    r['headers']['Content-Range'] = header
                return r
            with self.subTest(header=header):
                result, calls, _ = self.run_fetch(mutate)
                self.assertEqual(result['outcome'], 'STOPPED')
                self.assertFalse(result['rawProofReady'])
                self.assertEqual(len(calls), 2)
        result, _, _ = self.run_fetch(lambda r,c: {**r, 'body': r['body'][:-1]} if len(c)==2 else r)
        self.assertEqual(result['reason'], 'RANGE_BODY_LENGTH_MISMATCH')

    def test_etag_or_lastmodified_changes_fail_before_assembly(self):
        for field, value in (('ETag', '"synthetic-version-2"'), ('Last-Modified', 'Fri, 11 Dec 2026 00:00:00 GMT')):
            def mutate(r, calls):
                if len(calls) == 3:
                    r['headers'][field] = value
                return r
            with self.subTest(field=field):
                result, calls, _ = self.run_fetch(mutate)
                self.assertEqual(result['reason'], 'RANGE_VERSION_CHANGED')
                self.assertEqual(len(calls), 3)
                self.assertFalse(result['rawProofReady'])

    def test_incomplete_read_preserves_true_status_and_partial_hash_only(self):
        def mutate(r, calls):
            if len(calls) == 2:
                r.update(body=PDF[:3], bodyComplete=False, errorType='IncompleteRead')
            return r
        result, calls, captures = self.run_fetch(mutate)
        self.assertEqual(result['reason'], 'PARTIAL_RESPONSE_IncompleteRead')
        self.assertEqual(captures[-1]['status'], 206)
        self.assertIsNone(captures[-1]['responseBodyHash'])
        self.assertEqual(captures[-1]['partialBodyHash'], 'sha256:'+sha256(PDF[:3]).hexdigest())
        self.assertEqual(len(calls), 2)
        self.assertNotIn('documentHash', result)

    def test_permission_denial_and_redirect_stop_without_retry(self):
        for status in (401,403,429,302):
            with self.subTest(status=status):
                result, calls, _ = self.run_fetch(lambda r,c: {**r,'status':status} if len(c)==2 else r)
                self.assertEqual(result['outcome'], 'STOPPED')
                self.assertEqual(len(calls), 2)
                self.assertFalse(result['rawProofReady'])

    def test_robots_disallow_prevents_any_range(self):
        result,calls,_ = self.run_fetch(lambda r,c: {**r,'status':200,'body':b'User-agent: *\nDisallow: /\n'} if len(c)==1 else r)
        self.assertEqual(result['reason'],'ROBOTS_DISALLOWED')
        self.assertEqual(len(calls),1)

    def test_request_and_total_byte_budgets_keep_partial_without_proof(self):
        result,calls,_ = self.run_fetch(max_requests=2)
        self.assertEqual(result['reason'],'REQUEST_BUDGET')
        self.assertEqual(len(calls),2)
        self.assertFalse(result['rawProofReady'])
        result,calls,_ = self.run_fetch(max_total_bytes=16)
        self.assertEqual(result['reason'],'DOCUMENT_EXCEEDS_BYTE_BUDGET')
        self.assertEqual(len(calls),2)

    def test_byte_budget_does_not_count_validated_ranges_twice(self):
        result,_,_=self.run_fetch(max_total_bytes=23)
        self.assertEqual(result['outcome'],'COMPLETE')
        self.assertEqual(result['receivedBytes'],23)

    def test_deadline_stops_before_the_next_request(self):
        ticks=iter([0,0,0,0,0,91,91])
        result,calls,_=self.run_fetch(monotonic=lambda:next(ticks))
        self.assertEqual(result['reason'],'DEADLINE_EXCEEDED')
        self.assertEqual(len(calls),2)
        self.assertFalse(result['rawProofReady'])

    def test_response_after_deadline_and_changed_total_stop_without_proof(self):
        clock=[0]
        def late(r,calls):
            if len(calls)==4:
                clock[0]=91
            return r
        result,calls,_=self.run_fetch(late,monotonic=lambda:clock[0])
        self.assertEqual(result['reason'],'DEADLINE_EXCEEDED')
        self.assertEqual(len(calls),4)
        def total_changed(r,calls):
            if len(calls)==3:
                r['headers']['Content-Range']='bytes 8-15/24'
            return r
        result,_,_=self.run_fetch(total_changed)
        self.assertEqual(result['reason'],'RANGE_SCOPE_MISMATCH')
        self.assertFalse(result['rawProofReady'])

    def test_private_dns_or_changed_response_url_never_furnishes_proof(self):
        calls=[]
        self.assertIsNotNone(fetch_public_document)
        result=fetch_public_document(URL,transport=lambda *a,**k:calls.append(a),capture=lambda _:None,
                                     resolve=lambda _:['127.0.0.1'])
        self.assertEqual(result['reason'],'PUBLIC_DNS_REQUIRED')
        self.assertEqual(calls,[])
        result,_,_=self.run_fetch(lambda r,c:{**r,'url':'https://other.example.gov/'}if len(c)==2 else r)
        self.assertEqual(result['reason'],'RESPONSE_URL_CHANGED')

    def test_prefix_disagreement_and_missing_version_never_upgrade_old_cache(self):
        result,_,_=self.run_fetch(expected_prefix=b'WRONG')
        self.assertEqual(result['reason'],'UNTRUSTED_PREFIX_MISMATCH')
        def mutate(r,c):
            if len(c)>1:
                r['headers'].pop('ETag',None);r['headers'].pop('Last-Modified',None)
            return r
        result,_,_=self.run_fetch(mutate)
        self.assertEqual(result['outcome'],'COMPLETE')
        self.assertFalse(result['rawProofReady'])
        self.assertEqual(result['validatorState'],'UNAVAILABLE')


if __name__=='__main__':
    unittest.main()
