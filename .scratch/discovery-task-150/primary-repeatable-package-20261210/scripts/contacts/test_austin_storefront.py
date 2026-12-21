from datetime import date
import unittest
from austin_storefront import review_storefront_application


def row(**patch):
    return {'folderrsn':'90000001','permit_number':'2026-999999 PR','project_name':'100 TEST ST UNIT 1',
            'sub_type':'C-1000 Commercial Remodel','work_class':'Remodel','status_current':'In Review',
            'applied_date':'2026-12-02T00:00:00.000','folder_description':'Convert existing office tenant space to restaurant with interior remodel.',**patch}


class AustinStorefrontContract(unittest.TestCase):
    def review(self,value):return review_storefront_application(value,date(2026,11,8),date(2026,12,8))
    def test_new_commercial_store_use_keeps_application_day_and_uncertainty(self):
        facts=self.review(row());self.assertEqual(facts['appliedOn'],'2026-12-02');self.assertEqual(facts['supplierSelection'],'UNKNOWN');self.assertEqual(facts['signageNeed'],'UNKNOWN')
    def test_vacant_finishout_requires_an_actual_shop_use(self):
        self.assertIsNotNone(self.review(row(folder_description='First tenant finish-out of vacant whitebox for a coffee shop.')))
        self.assertIsNone(self.review(row(folder_description='First tenant finish-out of vacant whitebox.')))
    def test_rejects_office_destination_and_non_store_facilities(self):
        for scope in ['Convert restaurant to an office with interior remodel.','New employee cafeteria within office building.','Interior remodel of a hospital cafeteria.','Restaurant kitchen hood replacement.','Interior renovation of existing restaurant restrooms only.', 'No new restaurant. Interior office changes only.', 'New HVAC installation in existing restaurant.', 'First floor office repairs above restaurant.']:
            with self.subTest(scope=scope):self.assertIsNone(self.review(row(folder_description=scope)))
    def test_excludes_residential_and_inactive_applications(self):
        for patch in [{'sub_type':'R-101 Single Family Houses'},{'status_current':'VOID'},{'status_current':'Withdrawn'},{'work_class':'Repair'}]:
            with self.subTest(patch=patch):self.assertIsNone(self.review(row(**patch)))
    def test_applied_not_observation_or_status_date_defines_window(self):
        self.assertIsNone(self.review(row(applied_date=None,status_date='2026-12-02T00:00:00.000')))
        self.assertIsNone(self.review(row(applied_date='2026-11-07T00:00:00.000')))
        self.assertIsNone(self.review(row(applied_date='2026-12-08T00:00:00.000')))
    def test_explicit_storefront_replacement_is_preserved(self):
        self.assertIsNotNone(self.review(row(folder_description='Interior retail remodel with replacement of storefront and new entry.')))


if __name__=='__main__':unittest.main()
