from datetime import date
import unittest
try:
    from accela_public_fields import inspect_search, search_contract
except ImportError:
    def inspect_search(*args, **kwargs):return {'status':'UNIMPLEMENTED'}
    def search_contract(*args, **kwargs):raise ValueError('UNIMPLEMENTED')

PAGE='https://aca.example.gov/OMAHA/Cap/CapHome.aspx?module=Permits&TabName=Permits'
HTML='''<html><body><a href="../Login.aspx">Login</a>
<form id="aspnetForm" method="post" action="./CapHome.aspx?module=Permits&amp;TabName=Permits">
<input type="hidden" name="__VIEWSTATE" value="SYNTHETIC_OPAQUE_STATE">
<input type="hidden" name="ACA_CS_FIELD" value="SYNTHETIC_NONCE">
<select name="ctl00$PlaceHolderMain$ddlSearchType"><option value="0">General Search</option></select>
<label for="types">Permit Type:</label><select id="types" name="ctl00$PlaceHolderMain$generalSearchForm$ddlGSPermitType">
<option value="">--Select--</option><option value="Permits/BUILDING/COMMERCIAL/REMODEL EXISTING SPACE">Remodel of Existing Spaces</option></select>
<label for="start">Start Date:</label><input id="start" name="ctl00$PlaceHolderMain$generalSearchForm$txtGSStartDate" type="text">
<label for="end">End Date:</label><input id="end" name="ctl00$PlaceHolderMain$generalSearchForm$txtGSEndDate" type="text">
<a title="Search" href='javascript:WebForm_DoPostBackWithOptions(new WebForm_PostBackOptions("ctl00$PlaceHolderMain$btnNewSearch", "", true, "", "", false, true))'>Search</a>
</form><script>var captchaLibraryUnused='captcha';</script></body></html>'''

class AccelaPublicFieldsTests(unittest.TestCase):
    def test_generic_login_and_script_captcha_token_do_not_prove_a_gate(self):
        p=inspect_search(HTML,page_url=PAGE)
        self.assertEqual(p['status'],'PUBLIC_SEARCH_FORM_OBSERVED')
        self.assertEqual(p['method'],'POST');self.assertFalse(p['challengeObserved'])

    def test_real_visible_challenge_stops_form_contract(self):
        p=inspect_search(HTML.replace('<body>','<body><div class="g-recaptcha">Verify you are human</div>'),page_url=PAGE)
        self.assertEqual(p['status'],'CHALLENGE_OBSERVED')
        with self.assertRaisesRegex(ValueError,'PUBLIC_SEARCH_REQUIRED'):
            search_contract(p,type_label='Remodel of Existing Spaces',since=date(2026,11,11),through=date(2026,12,11))

    def test_explicit_login_required_is_not_a_public_search(self):
        p=inspect_search(HTML.replace('<body>','<body>Please log in to continue.'),page_url=PAGE)
        self.assertEqual(p['status'],'LOGIN_REQUIRED')

    def test_hidden_state_names_are_retained_without_values(self):
        p=inspect_search(HTML,page_url=PAGE)
        self.assertIn('__VIEWSTATE',p['opaqueStateFields'])
        self.assertNotIn('SYNTHETIC_OPAQUE_STATE',str(p));self.assertNotIn('SYNTHETIC_NONCE',str(p))

    def test_only_observed_commercial_type_and_postback_are_in_contract(self):
        p=inspect_search(HTML,page_url=PAGE)
        c=search_contract(p,type_label='Remodel of Existing Spaces',since=date(2026,11,11),through=date(2026,12,11))
        self.assertEqual(c['method'],'POST');self.assertFalse(c['executed'])
        self.assertEqual(c['fields']['__EVENTTARGET'],'ctl00$PlaceHolderMain$btnNewSearch')
        self.assertEqual(c['fields']['ctl00$PlaceHolderMain$generalSearchForm$ddlGSPermitType'],'Permits/BUILDING/COMMERCIAL/REMODEL EXISTING SPACE')
        self.assertEqual(c['fields']['ctl00$PlaceHolderMain$generalSearchForm$txtGSEndDate'],'12/10/2026')
        self.assertEqual(c['dateSemantics'],'SEARCH_DATE_LABEL_ONLY_APPLICATION_DATE_UNCONFIRMED')

    def test_unobserved_type_and_cross_origin_form_action_are_rejected(self):
        p=inspect_search(HTML,page_url=PAGE)
        with self.assertRaisesRegex(ValueError,'TYPE_LABEL_NOT_OBSERVED'):
            search_contract(p,type_label='Invented type',since=date(2026,11,11),through=date(2026,12,11))
        bad=inspect_search(HTML.replace('action="./CapHome.aspx?module=Permits&amp;TabName=Permits"','action="https://evil.example.net/submit"'),page_url=PAGE)
        self.assertEqual(bad['status'],'FORM_ORIGIN_MISMATCH')

    def test_hidden_challenge_widget_is_not_reported_as_visible_captcha(self):
        p=inspect_search(HTML.replace('<body>','<body><div style="display:none"><div class="g-recaptcha">Unused</div></div>'),page_url=PAGE)
        self.assertFalse(p['challengeObserved'])

    def test_observed_navigation_page_url_is_discovered_without_guessing_api(self):
        welcome="<script>var x=[['URL','/OMAHA/Cap/CapHome.aspx?module=Permits&TabName=Permits']];</script><a>Search Applications</a>"
        p=inspect_search(welcome,page_url='https://aca.example.gov/OMAHA/Welcome.aspx')
        self.assertIn(PAGE,p['observedSearchUrls'])
        self.assertEqual(p['status'],'PUBLIC_LINK_ONLY')

if __name__=='__main__':unittest.main()
