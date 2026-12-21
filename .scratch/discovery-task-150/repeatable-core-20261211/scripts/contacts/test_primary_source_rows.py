"""Synthetic original-source fields only; no real names or contact values."""
import unittest

from primary_source_rows import parse_source_row as parse_row


def parse_source_row(source_key, row):
    result = parse_row(source_key, row)
    assert isinstance(result, dict), 'parser must return a structured original-source result'
    return result

NYC = 'us-ny-nyc-dob-now-job-application-filings'
SEA = 'WA-SEATTLE-BUILDING-PERMITS'
CHI = 'us-il-chicago-issued-permits'
LA = 'us-ca-los-angeles-submitted-building'


class StructuredPrimarySourceContract(unittest.TestCase):
    def test_nyc_combines_only_original_name_parts_and_keeps_three_distinct_roles(self):
        result = parse_source_row(NYC, {'job_filing_number': 'B00000001-I1',
            'applicant_first_name': 'Alex', 'applicants_middle_initial': 'J', 'applicant_last_name': 'Fixture',
            'applicant_business_name': 'Fixture Design LLC', 'applicant_professional_title': 'RA',
            'filing_representative_first_name': 'Casey', 'filing_representative_last_name': 'Example',
            'owner_first_name': 'Jordan', 'owner_last_name': 'Synthetic', 'owner_s_business_name': 'Fixture Property LLC',
            'owner_type': 'Corporation'})
        self.assertIsInstance(result, dict)
        self.assertEqual([s['role'] for s in result['subjects']], ['APPLICANT', 'FILING_REPRESENTATIVE', 'PROPERTY_OWNER'])
        applicant, representative, owner = result['subjects']
        self.assertEqual(applicant['name'], 'Alex J Fixture')
        self.assertEqual(applicant['businessName'], 'Fixture Design LLC')
        self.assertEqual(applicant['sourceRoleLabel'], 'RA')
        self.assertEqual(applicant['fieldSelectors']['name'], ['$.applicant_first_name', '$.applicants_middle_initial', '$.applicant_last_name'])
        self.assertEqual(representative['name'], 'Casey Example')
        self.assertEqual(owner['businessName'], 'Fixture Property LLC')
        self.assertEqual(owner['sourceRoleLabel'], 'Corporation')
        self.assertTrue(all(s['buyerAuthority'] == s['reachability'] == 'UNKNOWN' for s in result['subjects']))
        self.assertTrue(all(s['phone'] is None and s['email'] is None for s in result['subjects']))
        self.assertEqual(result['contactState'], 'NO_CONTACT_FIELDS')
        self.assertEqual(result['subjectState'], 'FOUND')
        self.assertNotIn('confidence', result)
        self.assertTrue(all('confidence' not in s for s in result['subjects']))

    def test_nyc_org_only_owner_is_retained_without_inventing_a_person(self):
        result = parse_source_row(NYC, {'job_filing_number': 'B00000001-I1',
                                        'owner_s_business_name': 'Fixture Property LLC'})
        self.assertEqual(len(result['subjects']), 1)
        owner = result['subjects'][0]
        self.assertEqual(owner['role'], 'PROPERTY_OWNER')
        self.assertIsNone(owner['name'])
        self.assertEqual(owner['businessName'], 'Fixture Property LLC')
        self.assertEqual(owner['fieldSelectors']['businessName'], '$.owner_s_business_name')

    def test_chicago_pairs_same_index_role_and_name_through_slot_15(self):
        result = parse_source_row(CHI, {'permit_': 'SYNTHETIC-1',
            'contact_1_type': 'OWNER', 'contact_1_name': 'Fixture Property LLC',
            'contact_2_type': 'GENERAL CONTRACTOR', 'contact_2_name': 'Fixture Builder LLC',
            'contact_3_type': 'TENANT', 'contact_3_name': 'Fixture Operator LLC',
            'contact_15_type': 'Unfamiliar role', 'contact_15_name': 'Fixture Other'})
        self.assertEqual([s['role'] for s in result['subjects']], ['PROPERTY_OWNER', 'CONTRACTOR', 'TENANT', 'PERMIT_CONTACT'])
        self.assertEqual(result['subjects'][1]['sourceRoleLabel'], 'GENERAL CONTRACTOR')
        self.assertEqual(result['subjects'][-1]['sourceRoleLabel'], 'Unfamiliar role')
        self.assertEqual(result['subjects'][-1]['fieldSelectors']['name'], '$.contact_15_name')
        self.assertEqual(result['subjects'][-1]['fieldSelectors']['sourceRoleLabel'], '$.contact_15_type')
        self.assertEqual(result['contactState'], 'NO_CONTACT_FIELDS')

    def test_chicago_missing_type_does_not_borrow_adjacent_slot_role(self):
        result = parse_source_row(CHI, {'permit_': 'SYNTHETIC-1',
            'contact_1_type': 'OWNER', 'contact_2_name': 'Fixture Unknown'})
        self.assertEqual(len(result['subjects']), 1)
        self.assertEqual(result['subjects'][0]['role'], 'PERMIT_CONTACT')
        self.assertIsNone(result['subjects'][0]['sourceRoleLabel'])

    def test_seattle_contractor_company_is_business_only_without_person_or_phone_guess(self):
        result = parse_source_row(SEA, {'permitnum': 'SYNTHETIC-CN',
            'contractorcompanyname': 'Fixture Construction LLC', 'contact_phone': '+1 212 555 0101',
            'email': 'support@fixture.example', 'description': 'Questions: help@fixture.example'})
        self.assertEqual(len(result['subjects']), 1)
        subject = result['subjects'][0]
        self.assertEqual(subject['role'], 'CONTRACTOR')
        self.assertEqual(subject['businessName'], 'Fixture Construction LLC')
        self.assertIsNone(subject['name'])
        self.assertIsNone(subject['phone'])
        self.assertIsNone(subject['email'])
        self.assertEqual(subject['fieldSelectors']['businessName'], '$.contractorcompanyname')

    def test_generic_footer_help_and_source_header_data_are_not_original_contacts(self):
        for source, row in [(NYC, {'job_filing_number': 'B00000001-I1'}),
                            (SEA, {'permitnum': 'SYNTHETIC-CN'}),
                            (CHI, {'permit_': 'SYNTHETIC-1'}),
                            (LA, {'permit_nbr': '26016-10000-99999'})]:
            with self.subTest(source=source):
                result = parse_source_row(source, {**row, 'phone': '+1 212 555 0102',
                    'email': 'support@fixture.example', 'body': 'Contact City Support',
                    'header': {'agency': 'Fixture City', 'contact': 'City staff'}})
                self.assertEqual(result['subjects'], [])
                self.assertEqual(result['contactState'], 'NO_CONTACT_FIELDS')

    def test_la_business_unit_is_not_a_contact_or_business_name(self):
        result = parse_source_row(LA, {'permit_nbr': '26016-10000-99999', 'business_unit': 'METRO'})
        self.assertEqual(result['subjects'], [])
        self.assertEqual(result['subjectState'], 'NO_SUBJECT_FIELDS')
        self.assertEqual(result['contactState'], 'NO_CONTACT_FIELDS')

    def test_blank_placeholder_or_nonstring_names_are_not_people(self):
        for value in ['', '  ', 'N/A', 'NOT APPLICABLE', None, 123, {'text': 'Fixture'}]:
            with self.subTest(value=value):
                result = parse_source_row(SEA, {'permitnum': 'SYNTHETIC-CN', 'contractorcompanyname': value})
                self.assertEqual(result['subjects'], [])

    def test_exact_original_name_spelling_and_role_are_preserved_without_recency_filter(self):
        result = parse_source_row(NYC, {'job_filing_number': 'B00000001-I1', 'filing_date': '1953-01-01',
                                        'applicant_first_name': '  ALEX  ', 'applicant_last_name': 'O\'Fixture'})
        self.assertEqual(result['subjects'][0]['name'], "ALEX O'Fixture")
        self.assertEqual(result['subjects'][0]['role'], 'APPLICANT')

    def test_bad_input_unknown_source_or_missing_record_identity_fail_before_extraction(self):
        for source, row, reason in [(NYC, [], 'PRIMARY_SOURCE_ROW_INVALID'),
                                    ('unsupported-source', {}, 'PRIMARY_SOURCE_UNSUPPORTED'),
                                    (NYC, {'applicant_first_name': 'Fixture'}, 'PRIMARY_SOURCE_RECORD_ID_REQUIRED')]:
            with self.subTest(source=source), self.assertRaisesRegex(ValueError, reason):
                parse_source_row(source, row)


if __name__ == '__main__':
    unittest.main()
