"""Synthetic business licenses; no real source names or phone values."""
import unittest

try:
    from nola_license_fields import parse_nola_license
except ModuleNotFoundError as error:
    if error.name != 'nola_license_fields':
        raise
    parse_nola_license = None


class NolaLicenseFieldsTest(unittest.TestCase):
    def parse(self, row=None, **kwargs):
        self.assertIsNotNone(parse_nola_license, 'fixed published license field parser is missing')
        return parse_nola_license(row or {'businesslicensenumber': 'FIXTURE-001',
            'businessname': 'Fixture Shop LLC', 'ownername': 'Fixture Recorded Name',
            'businessstartdate': '1998-01-02T00:00:00.000', 'address': '100 Fictional St',
            'phonenumber': '(212) 555-0140'}, target_address='100 Fictional St, New Orleans',
            target_unit=None, **kwargs)

    def test_historical_license_same_address_is_only_a_location_candidate(self):
        parsed = self.parse()
        self.assertEqual(parsed['businessSubject']['name'], 'Fixture Shop LLC')
        self.assertEqual(parsed['businessSubject']['role'], 'BUSINESS_SUBJECT')
        self.assertEqual(parsed['recordedOwnerName'], 'Fixture Recorded Name')
        self.assertEqual(parsed['fieldSelectors']['recordedOwnerName'], '$.ownername')
        self.assertEqual(parsed['businessStartedOn'], '1998-01-02')
        self.assertEqual(parsed['siteMatch'], 'ADDRESS_MATCH_UNIT_NOT_PROVEN')
        self.assertEqual(parsed['currentRenovationTenant'], 'UNKNOWN')
        self.assertEqual(parsed['supplierSelection'], 'UNKNOWN')

    def test_phone_belongs_to_published_business_field_not_recorded_owner(self):
        parsed = self.parse()
        contact = parsed['contactCandidates'][0]
        self.assertEqual(contact['contactValue'], '(212) 555-0140')
        self.assertEqual(contact['role'], 'BUSINESS_SUBJECT')
        self.assertEqual(contact['fieldSelector'], '$.phonenumber')
        self.assertEqual(contact['verificationMethod'], 'EXTERNAL_MULTISOURCE')
        self.assertEqual(contact['publicationStatus'], 'CANDIDATE_NOT_VERIFIED')
        self.assertEqual(contact['buyerAuthority'], 'UNKNOWN')
        self.assertEqual(contact['reachability'], 'UNKNOWN')
        self.assertEqual(contact['whatsappStatus'], 'NOT_RUN')
        self.assertEqual(contact['linkedinStatus'], 'NOT_RUN')
        self.assertNotIn('confidence', contact)

    def test_suite_conflict_cannot_be_exact_match(self):
        self.assertIsNotNone(parse_nola_license, 'fixed published license field parser is missing')
        row = {'businesslicensenumber': 'FIXTURE-001', 'businessname': 'Fixture Shop LLC',
               'address': '100 Fictional St', 'suite': '2'}
        parsed = parse_nola_license(row, target_address='100 Fictional St', target_unit='3')
        self.assertEqual(parsed['siteMatch'], 'UNIT_CONFLICT')
        self.assertEqual(parsed['contactCandidates'], [])

    def test_other_address_is_retained_with_no_binding_or_contact_promotion(self):
        parsed = self.parse({'businesslicensenumber': 'FIXTURE-001', 'businessname': 'Fixture Shop LLC',
                             'address': '200 Fictional St', 'phonenumber': '2125550140'})
        self.assertEqual(parsed['siteMatch'], 'ADDRESS_MISMATCH')
        self.assertEqual(parsed['currentRenovationTenant'], 'UNKNOWN')
        self.assertEqual(parsed['contactCandidates'], [])

    def test_generic_email_footer_phone_and_placeholder_fields_do_not_create_contacts(self):
        for value in ('', None, 'UNKNOWN', '0000000000', 'N/A'):
            with self.subTest(value=value):
                parsed = self.parse({'businesslicensenumber': 'FIXTURE-001', 'businessname': 'Fixture Shop LLC',
                    'address': '100 Fictional St', 'phonenumber': value,
                    'phone': '2125550140', 'email': 'fixture@example.invalid'})
                self.assertEqual(parsed['contactCandidates'], [])

    def test_missing_or_nonstring_license_identity_fails_without_values_in_error(self):
        self.assertIsNotNone(parse_nola_license)
        for row in ({}, [], {'businesslicensenumber': 123}):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, '^NOLA_LICENSE_'):
                parse_nola_license(row, target_address='100 Fictional St', target_unit=None)


if __name__ == '__main__':
    unittest.main()
