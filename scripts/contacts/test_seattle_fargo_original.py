"""Exact permit links, cross-origin limits, and unchanged original channels."""
import unittest

from seattle_fargo_original import published_detail, original_channels


class TestSeattleFargoOriginal(unittest.TestCase):
    def setUp(self):
        self.url = 'https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId=1234567-CN'
        self.row = dict(permitnum='1234567-CN', originaladdress1='Example suite 2',
                        link=dict(url=self.url))

    def test_exact_published_link(self):
        self.assertEqual(self.url, published_detail(self.row, '1234567-CN', 'Example suite 2'))

    def test_reject_wrong_record_or_unit(self):
        for number, address in [('1234567-CN', 'Example suite 23'), ('1234567', 'Example suite 2')]:
            with self.subTest(number=number), self.assertRaises(ValueError):
                published_detail(self.row, number, address)

    def test_reject_ambiguous_or_unpublished_url(self):
        for url in [self.url + '&altId=other', self.url + '#alternate',
                    self.url.replace('services.', 'other.'), self.url.replace('https:', 'http:'),
                    self.url.replace('1234567', '12345670'), self.url.replace('CN','CN\n'),
                    'https://services.seattle.gov/Portal', None]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                published_detail(dict(self.row, link=dict(url=url)), '1234567-CN', 'Example suite 2')

    def test_recheck_contacts_preserves_record_role_channel_and_selector(self):
        contact = dict(channel='PHONE', role='CONTRACTOR', contactValue='EXAMPLE',
                       fieldSelector='table', verificationMethod='PRIMARY_APPLICATION_RECORD',
                       applicationRecordId='1234567-CN', buyerAuthority='UNKNOWN', reachability='UNKNOWN')
        channels = original_channels([contact])
        self.assertEqual(channels, original_channels([contact, contact]))
        for key in ['role', 'channel', 'contactValue', 'fieldSelector', 'applicationRecordId']:
            self.assertNotEqual(channels, original_channels([dict(contact, **{key:'changed'})]))
        with self.assertRaises(ValueError):
            original_channels([dict(contact, verificationMethod='OTHER')])
        with self.assertRaises(ValueError):
            original_channels([dict(contact, buyerAuthority='CONFIRMED')])
