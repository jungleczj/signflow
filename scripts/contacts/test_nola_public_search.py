"""Synthetic form state and contact values; no real portal tokens or PII."""
import unittest
from hashlib import sha256

try:
    import nola_public_search as connector
    read_nola_permits, extract_nola_detail = connector.read_nola_permits, connector.extract_nola_detail
    document_script_url = getattr(connector, 'document_script_url', None)
    published_document_urls = getattr(connector, 'published_document_urls', None)
except ModuleNotFoundError as error:
    if error.name != 'nola_public_search':
        raise
    read_nola_permits = extract_nola_detail = document_script_url = published_document_urls = None

ORIGIN = 'https://onestopapp.nola.gov'
TARGET = {'recordId': '12345', 'permitNumber': '26-99999-RNVN', 'address': '100 Fictional St SUITE 2', 'unit': None}
HOME = b'''<form method="post" action="./"><input type="hidden" name="__VIEWSTATE" value="SYNTHETIC_OPAQUE_STATE"><input name="ctl00$tbSearch"><a href="javascript:__doPostBack('ctl00$btnSearch','')">Search</a></form>'''
RESULT = b'''<div class="card os-list-card permit"><h5>100 Fictional St SUITE 2</h5><a href="Redirect.aspx?module=permits&amp;ItemID=12345&amp;view=true">View</a></div>'''
DETAIL = b'''<h4>SYNREF</h4><h4>100 Fictional St SUITE 2</h4><section><h5>Description</h5><p>Interior renovation for new restaurant.</p></section><section><h5>Contacts</h5><table><tr><th>Contact Type</th><th>Name</th><th>Phone</th><th>Email</th></tr><tr><td>General Contractor</td><td>Fixture Builder</td><td>212-555-0140</td><td>builder@example.invalid</td></tr></table></section><footer><p>City support 212-555-0149</p><a href="mailto:city@example.invalid">City support</a></footer>'''


def response(url, body=b'', status=200, location=None):
    return {'url': url, 'status': status, 'body': body, 'observedAt': '2026-12-10T09:00:00Z',
            'headers': {'Location': location} if location else {}}


def pages(detail=DETAIL):
    return [response(ORIGIN+'/robots.txt', b'Not found', 404), response(ORIGIN+'/', HOME),
            response(ORIGIN+'/', b'Redirect', 302, '/Search.aspx'), response(ORIGIN+'/Search.aspx', RESULT),
            response(ORIGIN+'/Redirect.aspx?module=permits&ItemID=12345&view=true', b'Redirect', 302, '/PrmtView.aspx?ref=SYNREF'),
            response(ORIGIN+'/PrmtView.aspx?ref=SYNREF', detail)]


class NolaPublicSearchTest(unittest.TestCase):
    def run_read(self, answers=None, targets=None, **kwargs):
        self.assertIsNotNone(read_nola_permits, 'bound public permit search is missing')
        answers = pages() if answers is None else answers
        calls, captures = [], []
        def transport(method, url, **extra):
            calls.append({'method': method, 'url': url, **extra})
            answer = answers.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer
        def capture(item):
            captures.append(item)
            return {'captureCommitted': True, 'storedBodyHash': item['storedBodyHash']}
        result = read_nola_permits(targets or [TARGET], transport=transport, capture=capture,
                                   readonly_post_authorized=True, **kwargs)
        return result, calls, captures

    def test_actual_form_and_published_links_bind_the_same_record_and_address(self):
        result, calls, captures = self.run_read()
        self.assertEqual(len(calls), 6)
        post = calls[2]
        self.assertEqual(post['method'], 'POST')
        self.assertEqual(post['form']['__VIEWSTATE'], 'SYNTHETIC_OPAQUE_STATE')
        self.assertEqual(post['form']['ctl00$tbSearch'], '26-99999-RNVN')
        self.assertEqual(post['form']['__EVENTTARGET'], 'ctl00$btnSearch')
        bound = result['targets'][0]
        self.assertEqual(bound['outcome'], 'DETAIL_READ')
        self.assertTrue(bound['binding']['publishedItemIdExact'])
        self.assertTrue(bound['binding']['detailSiteExact'])
        self.assertEqual(bound['primaryExtraction']['subjects'][0]['role'], 'CONTRACTOR')
        self.assertEqual(bound['primaryExtraction']['subjects'][0]['sourceRoleLabel'], 'General Contractor')
        self.assertTrue(captures[-1]['rawProofReady'])

    def test_viewstate_is_in_memory_only_and_redacted_capture_is_not_original_proof(self):
        detail = DETAIL + b'<input type="hidden" name="__VIEWSTATE" value="SYNTHETIC_DETAIL_STATE">'
        result, _, captures = self.run_read(answers=pages(detail))
        for item in captures:
            self.assertNotIn(b'SYNTHETIC_OPAQUE_STATE', item['storedBody'])
            self.assertNotIn(b'SYNTHETIC_DETAIL_STATE', item['storedBody'])
            self.assertEqual(item['storedBodyHash'], 'sha256:'+sha256(item['storedBody']).hexdigest())
        self.assertFalse(captures[-1]['rawProofReady'])
        self.assertFalse(captures[-1]['originalBytesPersisted'])
        self.assertNotEqual(captures[-1]['originalResponseHash'], captures[-1]['storedBodyHash'])
        self.assertFalse(result['targets'][0]['primaryExtraction']['rawProofReady'])
        self.assertNotIn('SYNTHETIC_DETAIL_STATE', str(result))

    def test_structured_contacts_are_read_without_footer_mining_or_buyer_inference(self):
        self.assertIsNotNone(extract_nola_detail, 'structured contact extraction is missing')
        result = extract_nola_detail(DETAIL, page_url=ORIGIN+'/PrmtView.aspx?ref=SYNREF', target=TARGET)
        self.assertEqual(len(result['subjects']), 1)
        subject = result['subjects'][0]
        self.assertEqual(subject['name'], 'Fixture Builder')
        self.assertEqual(subject['phone'], '212-555-0140')
        self.assertEqual(subject['email'], 'builder@example.invalid')
        self.assertEqual(subject['buyerAuthority'], 'UNKNOWN')
        self.assertEqual(subject['reachability'], 'UNKNOWN')
        self.assertNotIn('confidence', subject)
        self.assertIn('/tr[1]/td[2]', subject['fieldSelectors']['phone'])
        self.assertEqual(result['contactsStatus'], 'READ')
        self.assertEqual(result['attachmentsStatus'], 'NO_VISIBLE_LINKS')

    def test_contractors_heading_preserves_original_company_role_without_channel_inference(self):
        body = b'<section><h5>Contractors</h5><table><tr><th>Name</th><th>License</th></tr><tr><td>Fixture Build LLC</td><td>SYN-LIC-1</td></tr></table></section>'
        parsed = extract_nola_detail(body, page_url=ORIGIN+'/PrmtView.aspx?ref=SYNREF', target=TARGET)
        self.assertEqual(len(parsed['subjects']), 1)
        contractor = parsed['subjects'][0]
        self.assertEqual(contractor['role'], 'CONTRACTOR')
        self.assertEqual(contractor['sourceRoleLabel'], 'Contractors')
        self.assertEqual(contractor['name'], 'Fixture Build LLC')
        self.assertIsNone(contractor['phone'])
        self.assertIsNone(contractor['email'])
        self.assertEqual(contractor['buyerAuthority'], 'UNKNOWN')

    def test_visible_document_javascript_control_remains_explicitly_not_run(self):
        body = b'<div><h5>Existing Documents:</h5><button data-target="#folder">Files</button><a href="#" onclick="downloadDoc(12345)"></a></div>'
        parsed = extract_nola_detail(body, page_url=ORIGIN+'/PrmtView.aspx?ref=SYNREF', target=TARGET)
        self.assertEqual(parsed['attachmentsStatus'], 'NOT_RUN_VISIBLE_CONTROL')
        self.assertEqual(parsed['surfaceActions'][0]['surface'], 'ATTACHMENTS')
        self.assertEqual(parsed['surfaceActions'][0]['outcome'], 'NOT_RUN')
        self.assertEqual(parsed['surfaceLinks'], [])

    def test_document_url_comes_only_from_visible_control_and_actual_published_script(self):
        self.assertIsNotNone(document_script_url, 'published document action parser is missing')
        body = b'<input type="hidden" id="vDir" value="/"><script src="/bundles/onestop?v=SYNTHETIC"></script><div><h5>Existing Documents:</h5><a href="#" onclick="DocRedirect(12345)"></a></div>'
        script = b'function DocRedirect(n){var t=document.getElementById("vDir").value;t==="/"?window.open(window.location.protocol+"//"+window.location.host+"/GetDocument.aspx?DocID="+n,"_blank"):window.open(window.location.protocol+"//"+window.location.host+t+"/GetDocument.aspx?DocID="+n,"_blank")}'
        self.assertEqual(document_script_url(body), ORIGIN+'/bundles/onestop?v=SYNTHETIC')
        self.assertEqual(published_document_urls(body, script_body=script), [ORIGIN+'/GetDocument.aspx?DocID=12345'])
        self.assertEqual(published_document_urls(body.replace(b'value="/"', b'value="REDACTED_FORM_STATE"'), script_body=script), [])
        self.assertEqual(published_document_urls(body, script_body=b'function DocRedirect(n){location="/InternalAPI"+n}'), [])

    def test_transport_failure_preserves_already_read_target_and_never_retries(self):
        result, calls, _ = self.run_read(answers=[*pages(), OSError('synthetic network failure')],
                                         targets=[TARGET, {**TARGET, 'recordId': '54321'}])
        self.assertEqual(result['outcome'], 'STOPPED')
        self.assertEqual(result['reason'], 'TRANSPORT_OSError')
        self.assertEqual(result['targets'][0]['outcome'], 'DETAIL_READ')
        self.assertEqual(result['targets'][1]['outcome'], 'NOT_RUN')
        self.assertEqual(len(calls), 7)

    def test_access_denial_stops_the_whole_batch_without_retry(self):
        answers = pages(); answers[3] = response(ORIGIN+'/Search.aspx', b'Forbidden', 403)
        result, calls, captures = self.run_read(answers=answers, targets=[TARGET, {**TARGET, 'recordId': '54321'}])
        self.assertEqual(result['outcome'], 'STOPPED')
        self.assertEqual(result['reason'], 'HTTP_403')
        self.assertEqual(len(calls), 4)
        self.assertEqual(captures[-1]['status'], 403)
        self.assertEqual(result['targets'][1]['outcome'], 'NOT_RUN')

    def test_captcha_or_login_form_stops_before_search_post(self):
        for body in (b'<div class="g-recaptcha">Verify human</div>', b'<form><input type="password"></form>'):
            with self.subTest(body=body):
                answers = pages(); answers[1] = response(ORIGIN+'/', body)
                result, calls, _ = self.run_read(answers=answers)
                self.assertEqual(result['outcome'], 'STOPPED')
                self.assertEqual(len(calls), 2)

    def test_mismatched_item_id_or_site_never_follows_a_detail(self):
        for altered in (RESULT.replace(b'ItemID=12345', b'ItemID=54321'),
                        RESULT.replace(b'100 Fictional', b'200 Fictional')):
            with self.subTest(altered=altered):
                answers = pages(); answers[3] = response(ORIGIN+'/Search.aspx', altered)
                result, calls, _ = self.run_read(answers=answers)
                self.assertEqual(result['targets'][0]['outcome'], 'RECORD_BINDING_NOT_PROVEN')
                self.assertEqual(result['outcome'], 'DETAIL_BATCH_INCOMPLETE')
                self.assertEqual(len(calls), 4)

    def test_saved_public_search_result_continues_without_repeating_search(self):
        saved = [{'recordId': TARGET['recordId'], 'body': RESULT,
                  'storedBodyHash': 'sha256:'+sha256(RESULT).hexdigest(),
                  'originalResponseHash': 'sha256:'+sha256(RESULT).hexdigest(),
                  'url': ORIGIN+'/Search.aspx', 'status': 200}]
        result, calls, _ = self.run_read(answers=[pages()[0], *pages()[4:]], published_results=saved)
        self.assertEqual(len(calls), 3)
        self.assertTrue(all(c['method'] == 'GET' for c in calls))
        self.assertEqual(result['targets'][0]['outcome'], 'DETAIL_READ')
        self.assertEqual(result['targets'][0]['binding']['searchResultStoredHash'], saved[0]['storedBodyHash'])

    def test_saved_search_capture_tampering_fails_before_any_network(self):
        saved = [{'recordId': TARGET['recordId'], 'body': RESULT,
                  'storedBodyHash': 'sha256:'+'0'*64, 'originalResponseHash': 'sha256:'+'1'*64,
                  'url': ORIGIN+'/Search.aspx', 'status': 200}]
        with self.assertRaisesRegex(ValueError, 'NOLA_SAVED_SEARCH_CAPTURE_INVALID'):
            self.run_read(answers=[], published_results=saved)

    def test_off_origin_login_redirect_is_not_followed(self):
        answers = pages(); answers[4] = response(answers[4]['url'], b'Redirect', 302, 'https://login.example.invalid/')
        result, calls, _ = self.run_read(answers=answers)
        self.assertEqual(result['outcome'], 'STOPPED')
        self.assertEqual(len(calls), 5)

    def test_budget_stops_before_the_next_target_and_preserves_not_run(self):
        result, calls, _ = self.run_read(targets=[TARGET, {**TARGET, 'recordId': '54321'}], request_limit=6)
        self.assertEqual(len(calls), 6)
        self.assertEqual(result['reason'], 'REQUEST_BUDGET')
        self.assertEqual(result['targets'][0]['outcome'], 'DETAIL_READ')
        self.assertEqual(result['targets'][1]['outcome'], 'NOT_RUN')

    def test_unobserved_form_action_or_missing_post_authorization_issues_no_post(self):
        answers = pages(); answers[1] = response(ORIGIN+'/', HOME.replace(b'action="./"', b'action="https://evil.invalid/"'))
        _, calls, _ = self.run_read(answers=answers)
        self.assertEqual(len(calls), 2)
        self.assertIsNotNone(read_nola_permits)
        calls = []
        result = read_nola_permits([TARGET], transport=lambda *a, **k: calls.append(a), capture=lambda _: None)
        self.assertEqual(result['outcome'], 'NOT_RUN')
        self.assertEqual(calls, [])


if __name__ == '__main__':
    unittest.main()
