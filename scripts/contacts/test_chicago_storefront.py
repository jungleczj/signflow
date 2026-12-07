"""Synthetic source-contract examples; no live contacts or private payloads."""
from datetime import date
import unittest

from chicago_storefront import review_storefront_application


def row(**patch):
    return {**{
        'permit_': '199999999', 'permit_status': 'ACTIVE',
        'permit_type': 'PERMIT - RENOVATION/ALTERATION',
        'application_start_date': '2026-11-25T00:00:00.000',
        'issue_date': '2026-11-27T00:00:00.000',
        'street_number': '999', 'street_direction': 'S', 'street_name': 'FIXTURE DR',
        'work_description': 'Selective interior demolition and alterations to an existing first-floor restaurant space for a new restaurant tenant within an existing office building.',
    }, **patch}


class ChicagoStorefrontContract(unittest.TestCase):
    def review(self, value):
        return review_storefront_application(value, date(2026,11,7), date(2026,12,7))

    def test_first_floor_new_restaurant_inside_office_building_is_a_storefront(self):
        result=self.review(row())
        self.assertEqual(result['appliedOn'], '2026-11-25')
        self.assertEqual(result['dateSemantics'], 'SOURCE_APPLICATION_START_DAY')
        self.assertEqual(result['plannedUse'], 'New restaurant tenant interior renovation')
        self.assertEqual(result['signageNeed'], 'UNKNOWN')
        self.assertNotIn('work_description', result)

    def test_issuance_and_sign_match_do_not_remove_current_renovation(self):
        for patch in [{'issue_date':None}, {'sign_check_status':'MATCH_FOUND'}]:
            with self.subTest(patch=patch):self.assertIsNotNone(self.review(row(**patch)))

    def test_recent_issued_or_updated_day_cannot_replace_old_initial_application(self):
        for value in ['2026-11-06T00:00:00.000',None,'2026-12-07T00:00:00.000','12/01/2026']:
            with self.subTest(value=value):self.assertIsNone(self.review(row(application_start_date=value)))

    def test_existing_tenant_cosmetic_or_kitchen_renovation_is_insufficient(self):
        for scope in ['Interior alterations to an existing first floor retail store.',
                      'New kitchen equipment in an existing first-floor restaurant.',
                      'First floor restaurant renovation. No new tenant or storefront.',
                      'New retail tenant finishes on the 27th floor.',
                      'Interior demolition only at first-floor restaurant.']:
            with self.subTest(scope=scope):self.assertIsNone(self.review(row(work_description=scope)))

    def test_conversion_to_shop_and_storefront_replacement_are_explicit_sign_related_work(self):
        for scope in ['First floor interior alteration and conversion from office to a new coffee shop.',
                      'First-floor retail store interior alterations and replacement of existing storefront.']:
            with self.subTest(scope=scope):self.assertIsNotNone(self.review(row(work_description=scope)))

    def test_reverse_conversion_and_non_store_targets_are_rejected(self):
        for scope in ['First floor conversion of restaurant to office.',
                      'First floor alteration for a new office tenant. Restaurant remains unchanged.',
                      'Alterations for a new residential tenant at the ground floor.']:
            with self.subTest(scope=scope):self.assertIsNone(self.review(row(work_description=scope)))

    def test_completion_withdrawn_and_unrecognised_status_fail_closed(self):
        for value in ['COMPLETE','CLOSED','CANCELLED','WITHDRAWN','UNKNOWN','']:
            with self.subTest(value=value):self.assertIsNone(self.review(row(permit_status=value)))

    def test_trade_only_missing_address_or_wrong_permit_id_is_not_renovation(self):
        for patch in [{'permit_type':'PERMIT - ELECTRIC WIRING'}, {'street_name':''},
                      {'permit_':'bad-id'}, {'work_description':'New first-floor restaurant tenant electrical panel only.'}]:
            with self.subTest(patch=patch):self.assertIsNone(self.review(row(**patch)))


if __name__=='__main__':unittest.main()
