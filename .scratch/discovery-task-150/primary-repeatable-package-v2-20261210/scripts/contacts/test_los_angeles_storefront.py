"""Source-specific early storefront qualification; synthetic permit scopes."""
from datetime import date
import unittest
from los_angeles_storefront import review_storefront_application, permit_address


def application(**patch):
    return {'permit_nbr':'26016-10000-12345','permit_type':'Bldg-Alter/Repair',
            'permit_sub_type':'Commercial','use_desc':'Restaurant','primary_address':'100 TEST ST',
            'submitted_date':'2026-11-20T00:00:00.000','status_desc':'PC Assigned',
            'work_desc':'Interior tenant improvement for a new restaurant in vacant tenant space.', **patch}


class LosAngelesStorefrontContract(unittest.TestCase):
    def test_bare_source_suite_is_preserved_separately_from_street(self):
        self.assertEqual(permit_address('17401 W TEST BLVD A-39'),{'streetAddress':'17401 W TEST BLVD','unit':'A-39'})
        self.assertEqual(permit_address('1530 S TEST ST 8'),{'streetAddress':'1530 S TEST ST','unit':'8'})
        self.assertEqual(permit_address('4507 W TEST BLVD'),{'streetAddress':'4507 W TEST BLVD','unit':None})
        self.assertEqual(permit_address('100 TEST UNKNOWN 12'),{'streetAddress':'100 TEST UNKNOWN 12','unit':None})

    def review(self,row):return review_storefront_application(row,date(2026,11,8),date(2026,12,8))

    def test_new_storefront_uses_actual_application_day_and_does_not_claim_open_buying_window(self):
        facts=self.review(application())
        self.assertEqual(facts['appliedOn'],'2026-11-20')
        self.assertEqual(facts['supplierSelection'],'UNKNOWN')
        self.assertEqual(facts['signageNeed'],'UNKNOWN')
        self.assertEqual(facts['buyerAuthority'],'UNKNOWN')

    def test_office_to_restaurant_conversion_is_kept_but_reverse_conversion_is_not(self):
        self.assertIsNotNone(self.review(application(use_desc='Office',work_desc='Change of use from office to restaurant with interior alterations.')))
        self.assertIsNone(self.review(application(work_desc='Change of use from restaurant to office with tenant improvements.')))

    def test_nonshop_and_equipment_or_existing_business_maintenance_are_not_new_storefronts(self):
        for scope in ['Tenant improvement for new professional office.',
                      'Replace kitchen hood in existing restaurant.',
                      'Interior remodel of existing restaurant restrooms only.',
                      'New roof over a restaurant.',
                      'Tenant improvement for a new hospital cafeteria.']:
            with self.subTest(scope=scope):self.assertIsNone(self.review(application(work_desc=scope)))

    def test_blank_use_can_only_qualify_with_explicit_new_storefront_scope(self):
        self.assertIsNotNone(self.review(application(use_desc='',work_desc='First time tenant improvement of vacant shell space for a retail shop.')))
        self.assertIsNone(self.review(application(use_desc='',work_desc='Interior tenant improvement.')))

    def test_refresh_or_status_day_never_replace_submission_and_boundaries_are_exact(self):
        for row in [application(submitted_date=None,refresh_time='2026-12-07T00:00:00.000'),
                    application(submitted_date='2026-10-01T00:00:00.000',status_date='2026-12-01T00:00:00.000'),
                    application(submitted_date='2026-12-08T00:00:00.000'),
                    application(permit_sub_type='Apartment')]:
            with self.subTest(row=row):self.assertIsNone(self.review(row))

    def test_completed_or_cancelled_work_is_not_kept_but_plan_review_completed_can_be_pending(self):
        for status in ['Cancelled','Permit Finaled','Expired','Withdrawn']:
            with self.subTest(status=status):self.assertIsNone(self.review(application(status_desc=status)))
        self.assertIsNotNone(self.review(application(status_desc='Quality Review Completed')))


if __name__=='__main__':unittest.main()
