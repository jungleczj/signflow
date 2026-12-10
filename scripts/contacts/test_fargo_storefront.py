from datetime import date
import unittest
from fargo_storefront import review_storefront_application

def record(**patch):
    return {'Project':'2611-0001-REN','Address':'100 Example St','Filed':'11/20/26','Type':'Remodel / Repair','Description':'Interior build-out for a new restaurant tenant.','Inspections':'Pending','Planning':'N/A','Engineering':'N/A','Health':'Pending','Fire':'Pending',**patch}

class FargoStorefrontContract(unittest.TestCase):
    def review(self,**patch):return review_storefront_application(record(**patch),date(2026,11,9),date(2026,12,9))
    def test_new_shop_fitout_uses_filing_day_without_certifying_buyer(self):
        result=self.review();self.assertEqual(result['appliedOn'],'2026-11-20');self.assertEqual(result['signageNeed'],'UNKNOWN');self.assertEqual(result['supplierSelection'],'UNKNOWN')
    def test_former_shop_converted_to_nonshop_is_not_a_coffee_lead(self):
        self.assertIsNone(self.review(Description="Renovation of existing coffee shop for a new mother's room, storage room and staff laundry room."))
    def test_office_converted_to_restaurant_is_eligible_but_reverse_is_not(self):
        self.assertIsNotNone(self.review(Description='Interior renovation converting an office to a new restaurant.'))
        self.assertIsNone(self.review(Description='Interior renovation converting a restaurant to an office.'))
    def test_generic_shell_repair_residential_and_completed_review_are_not_new_shop(self):
        for patch in [{'Type':'New Building','Description':'Build a shell split into three areas.'},{'Description':'Replace existing security gate and restore finishes.'},{'Description':'New restaurant tenant interior renovation in a dwelling.'},{'Filed':'11/01/26'}]:
            with self.subTest(patch=patch):self.assertIsNone(self.review(**patch))
    def test_same_record_sign_reference_does_not_exclude_the_store(self):
        self.assertIsNotNone(self.review(Description='Interior build-out for a new restaurant tenant. Sign permit filed separately.'))

    def test_explicit_new_customer_facing_building_is_an_early_candidate(self):
        result=self.review(Project='2611-0002-NEWC',Type='New Building',Description='We are building a building for Synthetic Sports Fitness. It is a private basketball facility for members only.')
        self.assertIsNotNone(result)
        self.assertEqual(result['signalStage'],'NEW_CUSTOMER_FACING_BUILDING')
        self.assertEqual(result['signageNeed'],'UNKNOWN')

    def test_new_restaurant_building_without_word_tenant_is_not_missed(self):
        self.assertIsNotNone(self.review(Project='2611-0003-NEWC',Type='New Building',Description='Construction of a new restaurant building.'))

    def test_negated_customer_use_in_new_office_does_not_create_a_store(self):
        self.assertIsNone(self.review(Project='2611-0004-NEWC',Type='New Building',Description='New building for offices. No new restaurant or gym.'))

    def test_saved_rule_v1_keeps_its_previous_qualification_results(self):
        from fargo_storefront import review_storefront_application_v1
        original=record(Project='2611-0002-NEWC',Type='New Building',Description='New building for a basketball facility.')
        self.assertIsNone(review_storefront_application_v1(original,date(2026,11,9),date(2026,12,9)))

    def test_denied_department_review_does_not_mean_project_is_withdrawn(self):
        result=self.review(Inspections='Denied')
        self.assertIsNotNone(result);self.assertEqual(result['sourceReviewCaution'],'DEPARTMENT_REVIEW_DENIED')

if __name__=='__main__':unittest.main()
