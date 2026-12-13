"""Synthetic merchant and reserved NANP examples. No platform lookup."""
from hashlib import sha256
import json
import unittest

from business_social_review import review_business_pages


class BusinessSocialReviewTests(unittest.TestCase):
    def setUp(self):
        self.source = dict(key='fixture:shop', version=2, status='VERIFIED',
                           kind='CONTACT', permission='PUBLIC_READ', sampleReadable=True,
                           channelKey='merchant-website', url='https://shop.invalid/')
        self.registry = dict(sources=[self.source], routes=[], regions=[])
        self.business = dict(candidateKind='BUSINESS_CHANNEL', channel='PHONE',
                             identityStatus='VERIFIED', permission='PUBLIC_BUSINESS',
                             suppression='CLEAR', phone='+12025550123', sourceKey='fixture:shop',
                             sourceVersion=2, leadKey='test:shop')

    def page(self, body, kind='html', record='contact'):
        raw = body.encode()
        digest = 'sha256:' + sha256(raw).hexdigest()
        if record == 'contact':
            self.business.update(identityHash=digest, phoneHash=digest)
        return dict(raw=raw, rawHash=digest, recordId=record, sourceKey='fixture:shop',
                    sourceVersion=2, leadKey='test:shop', url='https://shop.invalid/' + record,
                    permission='PUBLIC_READ', observedAt='2026-01-01T12:00:00Z', kind=kind)

    def check(self, *pages):
        result = review_business_pages(self.registry, self.business, list(pages))
        encoded = json.dumps(result)
        for private in ('5550123', 'shop.invalid', 'wa.me/', 'linkedin.com/', 'test:shop'):
            self.assertNotIn(private, encoded)
        self.assertEqual(result['platformRequests'], 0)
        return result

    def test_approved_company_and_exact_number_have_separate_scope(self):
        result = self.check(self.page('''<a href="https://wa.me/12025550123">Message</a>
            <a href="https://www.linkedin.com/company/shop">Company</a>
            <a href="https://linkedin.com/in/example">Staff</a>'''))
        self.assertEqual(result['whatsapp'], 'PUBLISHED_SAME_NUMBER')
        self.assertEqual(result['linkedinCompany'], 'PUBLISHED_COMPANY_LINK')
        self.assertEqual(result['linkedinPersonRole'], 'UNKNOWN')
        self.assertEqual(result['phoneOwnershipByIndividual'], 'UNKNOWN')

    def test_invisible_script_links_and_platform_features_are_not_contacts(self):
        result = self.check(self.page('''<script>WhatsApp: +1 202 555 0123</script>
          <div hidden><a href="https://wa.me/12025550123"></a></div>
          <a href="https://linkedin.com/shareArticle?url=x">Share</a>
          <a href="https://linkedin.com.evil.invalid/company/test"></a>
          <a href="https://linkedin.com/in/example"></a>
          <a href="https://wa.me@bad.invalid/12025550123"></a>'''))
        self.assertEqual(result['whatsapp'], 'NOT_PUBLISHED_IN_SOURCE')
        self.assertEqual(result['linkedinCompany'], 'NOT_PUBLISHED_IN_SOURCE')

    def test_phone_difference_and_conflict(self):
        page = self.page('<a href="https://api.whatsapp.com/send?phone=12025550124">Message</a>')
        self.assertEqual(self.check(page)['whatsapp'], 'PUBLISHED_DIFFERENT_NUMBER')
        other = self.page('<p>WhatsApp: +1 (202) 555-0123</p>', record='home')
        self.assertEqual(self.check(page, other)['whatsapp'], 'CONFLICT')

    def test_unknown_link_and_company_conflict(self):
        for href in ['https://wa.me/message/EXAMPLE', 'https://wa.me/2025550123',
                     'https://api.whatsapp.com/send?phone=12025550123&amp;phone=12025550124']:
            page = self.page(f'''<a href="{href}">Message</a>
                <a href="https://www.linkedin.com/company/one"></a>
                <a href="https://www.linkedin.com/company/two"></a>''')
            self.assertEqual(self.check(page)['whatsapp'], 'PUBLISHED_NUMBER_UNASSESSED')
            self.assertEqual(self.check(page)['linkedinCompany'], 'CONFLICT')

    def test_checked_home_and_contact_are_both_required(self):
        page = self.page('<p>WhatsApp: +1 (202) 555-0123</p>')
        home = self.page('<p>Official merchant</p>', record='home')
        self.business['identityHash'] = home['rawHash']
        self.assertEqual(self.check(page)['status'], 'NOT_RUN')
        self.assertEqual(self.check(page, home)['whatsapp'], 'PUBLISHED_SAME_NUMBER')
        self.source['permission'] = 'REVIEW_REQUIRED'
        self.assertEqual(self.check(page, home)['status'], 'NOT_ALLOWED')

    def test_no_phone_derived_url_or_unverified_identity(self):
        page = self.page('<p>Telephone +1 (202) 555-0123</p>')
        self.assertEqual(self.check(page)['whatsapp'], 'NOT_PUBLISHED_IN_SOURCE')
        for key, denied in [('candidateKind', 'APPLICANT'), ('candidateKind', 'PERSON'),
                            ('identityStatus', 'CANDIDATE'), ('permission', 'REVIEW_REQUIRED'),
                            ('suppression', 'UNASSESSED'), ('phoneHash', 'other')]:
            original = self.business[key]
            self.business[key] = denied
            self.assertEqual(self.check(page)['whatsapp'], 'NOT_RUN')
            self.business[key] = original

    def test_immutable_page_registry_version_and_scope(self):
        page = self.page('<p>WhatsApp: +1 (202) 555-0123</p>')
        for key, value in [('raw', b'different'), ('url', 'https://wrong.invalid/'),
                           ('leadKey', 'other'), ('sourceVersion', 3), ('permission', 'NOT_ALLOWED')]:
            result = self.check(dict(page, **{key: value}))
            self.assertEqual(result['linkedinCompany'], 'NOT_RUN')
        self.registry['sources'].append(dict(self.source, version=3, status='PAUSED'))
        self.assertEqual(self.check(page)['status'], 'NOT_ALLOWED')

    def test_locator_never_inherits_other_branch_socials(self):
        rows = [dict(phone='2025550123', url='https://shop.invalid'),
                dict(phone='2025550124', url='https://wa.me/12025550124')]
        locator = self.page(json.dumps(rows), kind='locator')
        self.assertEqual(self.check(locator)['whatsapp'], 'NOT_PUBLISHED_IN_SOURCE')
        rows.append(rows[0])
        self.assertEqual(self.check(self.page(json.dumps(rows), kind='locator'))['whatsapp'], 'NOT_RUN')
