"""Synthetic source-contract cases; no real people or business contacts."""
from datetime import date
import unittest

from nyc_storefront import review_storefront_application


def row(**patch):
    value = {
        'job_filing_number': 'B99999901-I1', 'filing_date': '2026-12-03T00:00:00.000',
        'filing_status': 'Prof Cert QA Review', 'job_type': 'Alteration',
        'general_construction_work_type_': 'YES', 'house_no': '100',
        'street_name': 'FIXTURE AVENUE', 'borough': 'Brooklyn',
        'work_on_floor': 'Floor Number(s) 001 through 001',
        'job_description': 'Interior renovation for a new restaurant. No change in use, egress or occupancy.',
        'sign': 'NO',
    }
    return {**value, **patch}


class NycStorefrontContract(unittest.TestCase):
    def review(self, value):
        return review_storefront_application(value, date(2026, 11, 7), date(2026, 12, 7))

    def test_new_restaurant_ground_floor_has_only_sourced_public_summary(self):
        result = self.review(row())
        self.assertEqual(result['appliedOn'], '2026-12-03')
        self.assertEqual(result['dateSemantics'], 'SOURCE_INITIAL_FILING_DAY')
        self.assertIn('restaurant', result['plannedUse'])
        self.assertNotIn('job_description', result)
        self.assertEqual(result['signageNeed'], 'UNKNOWN')
        self.assertEqual(result['supplierSelection'], 'UNKNOWN')

    def test_same_row_sign_yes_is_retained_for_lower_priority_not_removed(self):
        self.assertIsNotNone(self.review(row(sign='YES')))

    def test_approval_or_construction_permit_is_not_completion_or_supplier_selection(self):
        for status in ['Approved', 'Permit Entire', 'Permit Issued']:
            with self.subTest(status=status):
                self.assertIsNotNone(self.review(row(filing_status=status, first_permit_date='2026-12-04T00:00:00.000')))

    def test_date_is_initial_filing_not_issue_or_recent_update(self):
        for patch in [
            {'filing_date': '2026-11-06T00:00:00.000', 'current_status_date': '2026-12-03T00:00:00.000'},
            {'filing_date': '2026-12-07T00:00:00.000'},
            {'job_filing_number': 'B99999901-P1'},
            {'filing_date': None},
        ]:
            with self.subTest(patch=patch): self.assertIsNone(self.review(row(**patch)))

    def test_existing_restaurant_interior_alone_does_not_prove_new_sign_work(self):
        for scope in ['Interior kitchen renovation for an existing restaurant.',
                      'New electrical panel for a restaurant.',
                      'Interior renovation of retail space. No new storefront or change of tenant.',
                      'Convert existing retail store to office.',
                      'Interior renovation for a new tenant office; restaurant unchanged.',
                      'No new restaurant. Interior office alteration only.']:
            with self.subTest(scope=scope): self.assertIsNone(self.review(row(job_description=scope)))

    def test_explicit_storefront_replacement_or_change_to_shop_can_qualify(self):
        for scope in ['Interior alteration and replacement of existing retail storefront.',
                      'Convert existing office to a new coffee shop with interior build-out.']:
            with self.subTest(scope=scope): self.assertIsNotNone(self.review(row(job_description=scope)))

    def test_rejects_non_storefront_floor_or_finished_withdrawn_records(self):
        for patch in [
            {'work_on_floor': 'Floor Number(s) 031 through 031'},
            {'work_on_floor': 'Cellar'}, {'work_on_floor': None},
            {'filing_status': 'Filing Withdrawn'}, {'filing_status': 'Incomplete'},
            {'filing_status': 'Unknown'},
            {'filing_status': 'LOC Issued'}, {'signoff_date': '2026-12-05T00:00:00.000'},
            {'general_construction_work_type_': 'NO'},
        ]:
            with self.subTest(patch=patch): self.assertIsNone(self.review(row(**patch)))


if __name__ == '__main__': unittest.main()
