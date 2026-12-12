"""Synthetic source-shaped LA registry contracts; no network or real people."""
from datetime import date
import unittest

from los_angeles_business_registry import review_registry_candidates


def target(**patch):
    return {'address': '100 W TEST BOULEVARD A-39', 'unit': 'A-39',
            'city': 'Los Angeles', 'stateCode': 'CA', 'postalCode': '90012',
            'industryLabel': 'Restaurant', 'appliedOn': '2026-12-01', **patch}


def row(**patch):
    return {'location_account': 'SYNTHETIC-ACCOUNT-1',
            'business_name': 'SYNTHETIC BUSINESS', 'dba_name': 'SYNTHETIC DBA',
            'street_address': '100 WEST TEST BLVD #A-39', 'city': 'LOS ANGELES',
            'zip_code': '90012-1234', 'naics': '722511',
            'primary_naics_description': 'Synthetic restaurant category',
            'location_start_date': '1953-01-01T00:00:00.000', **patch}


class LosAngelesBusinessRegistryContract(unittest.TestCase):
    def review(self, t=None, rows=None):
        result = review_registry_candidates(target() if t is None else t,
                                            [row()] if rows is None else rows,
                                            date(2026, 12, 9))
        self.assertIsInstance(result, dict)
        return result

    def test_exact_source_location_is_a_candidate_without_current_tenant_or_contacts(self):
        result = self.review()
        self.assertEqual(result['outcome'], 'FOUND')
        self.assertEqual(result['candidateCount'], 1)
        candidate = result['candidates'][0]
        self.assertEqual(candidate['sourceRecordId'], 'SYNTHETIC-ACCOUNT-1')
        self.assertEqual(candidate['businessName'], 'SYNTHETIC BUSINESS')
        self.assertEqual(candidate['dbaName'], 'SYNTHETIC DBA')
        self.assertEqual(candidate['unit'], 'A-39')
        self.assertEqual(candidate['industryAssessment'], 'SUPPORTS')
        self.assertEqual(candidate['currentTenant'], 'UNKNOWN')
        self.assertEqual(candidate['identity'], 'UNKNOWN')
        self.assertEqual(candidate['buyer'], 'UNKNOWN')
        self.assertIn('REGISTRATION_PREDATES_APPLICATION', candidate['cautions'])
        self.assertEqual(result['contactCount'], 0)
        self.assertFalse(result['canBind'])

    def test_known_different_house_street_zip_city_or_unit_never_match(self):
        for patch in [{'street_address': '101 W TEST BLVD A-39'},
                      {'street_address': '100 E TEST BLVD A-39'},
                      {'zip_code': '90013'}, {'city': 'NEW YORK'},
                      {'street_address': '100 W TEST BLVD A-40'}]:
            with self.subTest(patch=patch):
                result = self.review(rows=[row(**patch)])
                self.assertEqual(result['outcome'], 'NOT_FOUND')
                self.assertEqual(result['candidateCount'], 0)

    def test_missing_unit_on_either_side_remains_ambiguous(self):
        for t, r in [(target(), row(street_address='100 W TEST BLVD')),
                     (target(address='100 W TEST BLVD', unit=None), row())]:
            with self.subTest(targetUnit=t['unit']):
                result = self.review(t, [r])
                self.assertEqual(result['outcome'], 'AMBIGUOUS')
                self.assertEqual(result['candidateCount'], 1)
                self.assertEqual(result['candidates'][0]['locationMatch'], 'AMBIGUOUS')
                self.assertFalse(result['canBind'])

    def test_both_missing_units_are_exact_at_building_scope_only(self):
        result = self.review(target(address='100 W TEST BLVD', unit=None),
                             [row(street_address='100 WEST TEST BOULEVARD')])
        self.assertEqual(result['outcome'], 'FOUND')
        self.assertEqual(result['candidates'][0]['unit'], None)
        self.assertEqual(result['candidates'][0]['currentTenant'], 'UNKNOWN')

    def test_unknown_zip_city_or_target_state_cannot_be_treated_as_exact(self):
        for t, r in [(target(postalCode=None), row()),
                     (target(), row(city=None)),
                     (target(stateCode='NY'), row())]:
            with self.subTest(targetState=t['stateCode']):
                self.assertEqual(self.review(t, [r])['outcome'], 'AMBIGUOUS')

    def test_source_end_date_before_as_of_is_rejected_but_old_start_date_is_not(self):
        for end in ['12/08/2026', '2026-12-08', '2026-12-08T00:00:00.000']:
            with self.subTest(end=end):
                result = self.review(rows=[row(location_end_date=end)])
                self.assertEqual(result['candidateCount'], 0)
                self.assertEqual(result['rejectionCounts']['LOCATION_ENDED'], 1)
        self.assertEqual(self.review()['candidateCount'], 1)
        self.assertEqual(self.review(rows=[row(location_end_date='12/09/2026')])['candidateCount'], 1)

    def test_unparseable_nonempty_end_date_is_ambiguous_without_claiming_active(self):
        result = self.review(rows=[row(location_end_date='unknown date')])
        self.assertEqual(result['outcome'], 'AMBIGUOUS')
        self.assertIn('END_DATE_UNPARSEABLE', result['candidates'][0]['cautions'])

    def test_real_naics_field_controls_support_and_conflict_not_the_description(self):
        result = self.review(rows=[row(naics='812111', primary_naics='722511')])
        self.assertEqual(result['candidateCount'], 0)
        self.assertEqual(result['rejectionCounts']['INDUSTRY_CONFLICT'], 1)
        self.assertEqual(result['rejectedCandidates'][0]['industryAssessment'], 'CONFLICT')
        self.assertEqual(result['rejectedCandidates'][0]['currentTenant'], 'UNKNOWN')
        unknown = self.review(rows=[row(naics=None)])
        self.assertEqual(unknown['candidates'][0]['industryAssessment'], 'UNKNOWN')

    def test_source_text_whitespace_does_not_turn_a_compatible_naics_into_a_conflict(self):
        result = self.review(rows=[row(naics=' 722511 ')])
        self.assertEqual(result['outcome'], 'FOUND')
        self.assertEqual(result['candidates'][0]['industryAssessment'], 'SUPPORTS')

    def test_identical_mirrors_deduplicate_account_but_conflicting_rows_fail_closed(self):
        self.assertEqual(self.review(rows=[row(), dict(reversed(list(row().items())))])['candidateCount'], 1)
        with self.assertRaisesRegex(ValueError, 'REGISTRY_ACCOUNT_CONFLICT'):
            self.review(rows=[row(), row(business_name='CONFLICTING SYNTHETIC BUSINESS')])

    def test_multiple_accounts_same_unit_remain_candidates_without_selecting_a_business(self):
        result = self.review(rows=[row(), row(location_account='SYNTHETIC-ACCOUNT-2')])
        self.assertEqual(result['outcome'], 'AMBIGUOUS')
        self.assertEqual(result['candidateCount'], 2)
        self.assertFalse(result['canBind'])

    def test_missing_source_account_and_conflicting_target_units_are_not_silently_repaired(self):
        with self.assertRaisesRegex(ValueError, 'REGISTRY_ACCOUNT_REQUIRED'):
            self.review(rows=[row(location_account='')])
        result = self.review(target(unit='A-40'))
        self.assertEqual(result['outcome'], 'AMBIGUOUS')
        self.assertEqual(result['candidateCount'], 0)

    def test_invalid_inputs_fail_and_no_match_only_describes_provided_rows(self):
        for t, rows, as_of in [(None, [], date(2026,12,9)), (target(), {}, date(2026,12,9)),
                               (target(), [], 'not-a-date')]:
            with self.subTest(asOf=str(as_of)), self.assertRaises(ValueError):
                review_registry_candidates(t, rows, as_of)
        result = self.review(rows=[])
        self.assertEqual(result['outcome'], 'NOT_FOUND')
        self.assertEqual(result['coverageScope'], 'PROVIDED_ROWS_ONLY')


if __name__ == '__main__':
    unittest.main()
