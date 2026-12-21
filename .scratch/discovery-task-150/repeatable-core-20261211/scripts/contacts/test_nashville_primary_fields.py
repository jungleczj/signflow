"""Synthetic original POC blocks only; no real names or channel values."""
import unittest

try:
    from nashville_primary_fields import parse_nashville_primary_row
except ModuleNotFoundError as error:
    if error.name != 'nashville_primary_fields':
        raise
    parse_nashville_primary_row = None


class NashvillePrimaryFieldsTest(unittest.TestCase):
    def parse(self, purpose, **extra):
        self.assertIsNotNone(parse_nashville_primary_row, 'explicit original POC extraction is missing')
        return parse_nashville_primary_row({'Permit__': 'T2026000001', 'Purpose': purpose, **extra})

    def test_labelled_name_phone_retains_exact_original_offsets_and_role(self):
        result = self.parse('New tenant. POC: Fixture Person 212.555.0140')
        self.assertEqual(result['sourceKey'], 'TN-NASHVILLE-APPLICATIONS')
        self.assertEqual(result['recordId'], 'T2026000001')
        self.assertEqual(len(result['subjects']), 1)
        subject = result['subjects'][0]
        self.assertEqual(subject['name'], 'Fixture Person')
        self.assertEqual(subject['phone'], '212.555.0140')
        self.assertEqual(subject['role'], 'PERMIT_CONTACT')
        self.assertEqual(subject['sourceRoleLabel'], 'POC:')
        self.assertEqual(subject['sourceRoleGroup'], 'POC')
        self.assertEqual(subject['roleBasis'], 'EXPLICIT_ORIGINAL_LABEL')
        self.assertEqual(subject['fieldSelectors'], {
            'name': '$.Purpose', 'phone': '$.Purpose', 'sourceRoleLabel': '$.Purpose'})
        self.assertEqual(subject['fieldSpans'], {
            'name': {'start': 17, 'end': 31}, 'phone': {'start': 32, 'end': 44},
            'sourceRoleLabel': {'start': 12, 'end': 16}})
        self.assertEqual(result['contacts'][0]['contactValue'], '212.555.0140')
        self.assertEqual(result['contacts'][0]['fieldSpan'], {'start': 32, 'end': 44})
        self.assertEqual(result['contacts'][0]['verificationMethod'], 'PRIMARY_APPLICATION_RECORD')

    def test_hyphen_phone_and_unicode_original_spelling_are_not_normalized(self):
        result = self.parse("Café work. POC: Renée O'Fixture 212-555-0141")
        subject = result['subjects'][0]
        self.assertEqual(subject['name'], "Renée O'Fixture")
        self.assertEqual(subject['phone'], '212-555-0141')
        self.assertEqual(subject['fieldSpans']['name'], {'start': 16, 'end': 31})
        self.assertEqual(subject['fieldSpans']['phone'], {'start': 32, 'end': 44})

    def test_role_authority_reachability_and_supplier_are_separate_unknown_facts(self):
        result = self.parse('POC: Fixture Person 212-555-0140')
        subject = result['subjects'][0]
        self.assertIsNone(subject['businessName'])
        self.assertIsNone(subject['email'])
        self.assertEqual(subject['buyerAuthority'], 'UNKNOWN')
        self.assertEqual(subject['reachability'], 'UNKNOWN')
        self.assertEqual(subject['supplierSelection'], 'UNKNOWN')
        self.assertFalse(result['confidenceCalculated'])
        self.assertNotIn('confidence', result)
        self.assertNotIn('confidence', subject)
        self.assertNotIn('confidence', result['contacts'][0])

    def test_no_label_does_not_mine_scope_or_generic_contact_columns(self):
        result = self.parse('Support 212-555-0149. Electrical load 2125550140.',
                            phone='212-555-0141', email='fixture@example.invalid',
                            Contact='Fixture Person 212-555-0142')
        self.assertEqual(result['subjects'], [])
        self.assertEqual(result['contacts'], [])
        self.assertEqual(result['contactState'], 'NO_CONTACT_FIELDS')

    def test_name_only_does_not_borrow_a_phone_from_later_footer(self):
        result = self.parse('POC: Fixture Person\nCity support 212-555-0149')
        self.assertEqual(len(result['subjects']), 1)
        self.assertEqual(result['subjects'][0]['name'], 'Fixture Person')
        self.assertIsNone(result['subjects'][0]['phone'])
        self.assertEqual(result['contacts'], [])

    def test_sentence_separator_does_not_extend_name_to_city_footer(self):
        result = self.parse('POC: Fixture Person. City support 212-555-0149')
        self.assertEqual(result['subjects'][0]['name'], 'Fixture Person')
        self.assertIsNone(result['subjects'][0]['phone'])

    def test_label_is_literal_and_does_not_cross_into_the_next_line(self):
        for value in ('SPOC: Fixture Person 212-555-0140',
                      'POC\nFixture Person 212-555-0140',
                      'POC:\nFixture Person 212-555-0140',
                      'POC: ; City support 212-555-0149'):
            with self.subTest(value=value):
                self.assertEqual(self.parse(value)['subjects'], [])

    def test_two_labelled_blocks_keep_their_own_names_and_phone_offsets(self):
        purpose = 'POC: Fixture Alpha 212-555-0140; POC: Fixture Beta 212.555.0141'
        result = self.parse(purpose)
        self.assertEqual([s['name'] for s in result['subjects']], ['Fixture Alpha', 'Fixture Beta'])
        self.assertEqual([s['phone'] for s in result['subjects']], ['212-555-0140', '212.555.0141'])
        self.assertEqual([c['subjectIndex'] for c in result['contacts']], [0, 1])
        self.assertEqual(result['subjects'][1]['fieldSpans']['phone'], {'start': 51, 'end': 63})

    def test_email_in_scope_is_not_an_explicit_original_email_field(self):
        result = self.parse('POC: Fixture Person 212-555-0140. Help fixture@example.invalid')
        self.assertEqual([c['channel'] for c in result['contacts']], ['PHONE'])
        self.assertIsNone(result['subjects'][0]['email'])

    def test_placeholder_blank_or_nonstring_purpose_produces_no_subject(self):
        for value in ('', 'POC: N/A', 'POC: UNKNOWN', None, 123, {}):
            with self.subTest(value=value):
                self.assertEqual(self.parse(value)['subjects'], [])

    def test_malformed_phone_is_not_a_channel_or_part_of_the_name(self):
        for value in ('POC: Fixture Person 212-555-014',
                      'POC: Fixture Person 212-555-01400',
                      'POC: Fixture Person 212.555-0140'):
            with self.subTest(value=value):
                self.assertEqual(self.parse(value)['contacts'], [])

    def test_parse_does_not_claim_unread_surfaces_or_enable_external_lookup(self):
        result = self.parse('POC: Fixture Person 212-555-0140')
        self.assertEqual(result['detailsStatus'], 'NOT_RUN')
        self.assertEqual(result['contactsStatus'], 'NOT_RUN')
        self.assertEqual(result['attachmentsStatus'], 'NOT_RUN')
        self.assertFalse(result['needsExternalLookup'])
        self.assertEqual(result['missingFields'], [])
        self.assertEqual(result['links'], [])

    def test_bad_input_and_record_identity_fail_without_echoing_private_values(self):
        self.assertIsNotNone(parse_nashville_primary_row, 'explicit original POC extraction is missing')
        for row in ([], {}, {'Permit__': None}, {'Permit__': True},
                    {'Permit__': 123}, {'Permit__': 'T1 OR 1=1'}):
            with self.subTest(row=row), self.assertRaisesRegex(ValueError, '^PRIMARY_SOURCE_'):
                parse_nashville_primary_row(row)


if __name__ == '__main__':
    unittest.main()
