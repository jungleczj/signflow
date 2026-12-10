from unittest import TestCase
from primary_application_fields import extract_application_fields, fargo_detail_link


class PrimaryFieldsTest(TestCase):
    def test_fargo_details_only_follow_exact_report_record_published_link(self):
        html=b'<table><tr><th>Project</th><th>Address</th></tr><tr><td><a href="/PrmtView.aspx?ref=ACTUAL">2612-9999-NEWC</a></td><td>100 Fictional St</td></tr><tr><td><a href="/PrmtView.aspx?ref=OTHER">2612-1111-NEWC</a></td></tr></table>'
        self.assertEqual(fargo_detail_link(html,'2612-9999-NEWC'),'https://permits.fargond.gov/PrmtView.aspx?ref=ACTUAL')
        with self.assertRaisesRegex(ValueError,'PRIMARY_PUBLISHED_LINK_NOT_UNIQUE'):
            fargo_detail_link(html,'2612-0000-NEWC')

    def test_tdlr_roles_fields_and_contact_without_confidence(self):
        html=b'''<div class="project-details-tenant"><dl><dt>Tenant Name:</dt><dd>Fixture Tenant</dd><dt>Tenant Phone:</dt><dd>+1 212 555 0140</dd></dl></div><div class="project-details-owner"><dl><dt>Owner Name:</dt><dd>Fixture Property LLC</dd><dt>Owner Phone:</dt><dd>+1 212 555 0141</dd></dl></div><footer>Support support@agency.example</footer>'''
        r=extract_application_fields(html,page_url='https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999',kind='TDLR_TABS')
        self.assertEqual([v['role'] for v in r['subjects']],['TENANT','PROPERTY_OWNER'])
        self.assertEqual(r['subjects'][0]['phone'],'+1 212 555 0140')
        self.assertEqual(r['subjects'][0]['fieldSelectors']['phone'],'div.project-details-tenant dt:Tenant Phone')
        self.assertEqual(r['contactState'],'FOUND')
        self.assertNotIn('confidence',str(r))

    def test_fargo_contact_type_gc_not_buyer(self):
        html=b'''<table><tr><th>Name</th><th>Value</th></tr><tr><td>Contact Name</td><td>Fixture GC</td></tr><tr><td>Contact Type</td><td>GC</td></tr><tr><td>Contact Phone Number</td><td>212-555-0142</td></tr><tr><td>Contact Email</td><td>gc@fixture.example</td></tr></table><footer>support@agency.example</footer>'''
        r=extract_application_fields(html,page_url='https://permits.fargond.gov/PrmtView.aspx?ref=fixture',kind='FARGO_PERMIT')
        self.assertEqual(r['subjects'][0]['role'],'CONTRACTOR')
        self.assertEqual(r['subjects'][0]['email'],'gc@fixture.example')
        self.assertEqual(r['subjects'][0]['buyerAuthority'],'UNKNOWN')

    def test_missing_and_government_footer_are_not_business_contacts(self):
        for html in (b'<table><tr><td>Contact Name</td><td>None</td></tr><tr><td>Contact Email</td><td>N/A</td></tr></table>',b'<main>No contact fields</main><footer>Call 212-555-0140 support@agency.example</footer>'):
            r=extract_application_fields(html,page_url='https://permits.fargond.gov/PrmtView.aspx?ref=fixture',kind='FARGO_PERMIT')
            self.assertEqual(r['subjects'],[])
            self.assertEqual(r['contactState'],'NO_CONTACT_FIELDS')

    def test_public_attachment_links_are_actual_visible_and_not_writes(self):
        html=b'''<main><a href="/Documents/fixture.pdf">Application attachment</a><a href="javascript:download('secret')">Attachment</a><a href="/Login?next=/Documents/private.pdf">Private attachment</a><a hidden href="/Documents/hidden.pdf">Hidden attachment</a><a href="https://attacker.example/f.pdf">Attachment</a></main>'''
        r=extract_application_fields(html,page_url='https://permits.fargond.gov/PrmtView.aspx?ref=fixture',kind='FARGO_PERMIT')
        self.assertEqual(r['attachments'],[{'url':'https://permits.fargond.gov/Documents/fixture.pdf','label':'Application attachment'}])
        self.assertEqual(r['attachmentState'],'LINKS_FOUND_NOT_READ')

    def test_duplicate_conflicting_fields_refuse_instead_of_taking_first(self):
        html=b'<div class="project-details-tenant"><dt>Tenant Phone:</dt><dd>2125550140</dd><dt>Tenant Phone:</dt><dd>2125550141</dd></div>'
        with self.assertRaisesRegex(ValueError,'PRIMARY_FIELD_CONFLICT'):
            extract_application_fields(html,page_url='https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999',kind='TDLR_TABS')

    def test_source_origin_and_invalid_html_guard(self):
        for url,kind in [('https://evil.example/','TDLR_TABS'),('https://www.tdlr.texas.gov/Login','TDLR_TABS'),('https://permits.fargond.gov/PrmtView.aspx','BAD')]:
            with self.subTest(url=url,kind=kind),self.assertRaises(ValueError):
                extract_application_fields(b'<div></div>',page_url=url,kind=kind)

    def test_nola_description_section_and_license_keep_role_entity_not_footer(self):
        html=b'<section class="tab-section"><h5>Description</h5><p>Conversion for retail. Property owner of record: Fixture Owner LLC. Applicant/tenant: Fixture Shop LLC.</p></section><footer>support@city.example</footer>'
        r=extract_application_fields(html,page_url='https://onestopapp.nola.gov/PrmtView.aspx?ref=fixture',kind='NOLA_PERMIT')
        self.assertEqual([(s['role'],s['name']) for s in r['subjects']],[('TENANT','Fixture Shop LLC'),('PROPERTY_OWNER','Fixture Owner LLC')])
        self.assertEqual(r['contactState'],'NO_CONTACT_FIELDS')
        self.assertEqual(r['subjects'][0]['fieldSelectors']['name'],'section:Description/Applicant/tenant')
