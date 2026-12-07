"""Synthetic Seattle source semantics; no real contact or person fixtures."""
from datetime import date
import unittest
from seattle_storefront import review_storefront_application

def row(**patch):
 return {**{'permitnum':'7999999-CN','permitclassmapped':'Non-Residential','permittypemapped':'Building','permittypedesc':'Addition/Alteration','applieddate':'2026-11-20T00:00:00.000','statuscurrent':'Reviews In Process','originaladdress1':'999 FIXTURE AVE','description':'Establish use as a restaurant per the land use code. Construct initial tenant improvements in an existing mixed-use commercial building, occupy per plans.'},**patch}

class SeattleStorefrontContract(unittest.TestCase):
 def review(self,r):return review_storefront_application(r,date(2026,11,8),date(2026,12,8))
 def test_complete_application_acceptance_date_is_retained_without_inventing_initial_filing(self):
  x=self.review(row());self.assertEqual(x['appliedOn'],'2026-11-20');self.assertEqual(x['dateSemantics'],'SOURCE_ACCEPTED_COMPLETE_APPLICATION_DAY');self.assertEqual(x['signageNeed'],'UNKNOWN')
 def test_general_sales_to_first_floor_restaurant_is_new_store_work(self):
  x=self.review(row(description='Change of use from Sales and services general to Eating and drinking establishments (Restaurant), per land use code. Construct tenant improvements at level 1, occupy per plan.'))
  self.assertIsNotNone(x);self.assertIn('restaurant',x['plannedUse'].lower())
 def test_ground_level_print_and_retail_conversion_preserves_explicit_brand(self):
  x=self.review(row(description='Construct alterations to convert vacant office tenant space to printing press/office/retail [APERTURE PAPER] at ground level of a commercial office building, occupy per plan.'))
  self.assertEqual(x['sourcedBusinessName'],'APERTURE PAPER');self.assertIn('retail',x['plannedUse'].lower());self.assertNotIn('description',x)
 def test_current_official_corrections_and_issuance_are_not_completion_or_supplier_proof(self):
  for status in ['Corrections Required','Ready for Issuance','Issued']:
   with self.subTest(status=status):self.assertIsNotNone(self.review(row(statuscurrent=status,mirrorStatus='Completed',issueddate='2026-12-01T00:00:00.000')))
 def test_same_store_sign_match_is_retained_for_downstream_lower_score(self):self.assertIsNotNone(self.review(row(sign_check_status='MATCH_FOUND')))
 def test_old_acceptance_cannot_be_refreshed_by_recent_issue_or_observation(self):
  for d in ['2026-11-07T00:00:00.000','2026-12-08T00:00:00.000',None]:
   with self.subTest(d=d):self.assertIsNone(self.review(row(applieddate=d,issueddate='2026-12-06T00:00:00.000')))
 def test_rejects_non_store_work_reversed_conversion_and_existing_cosmetic_renovation(self):
  for text in ['Construct alterations to an existing retail building.', 'Construct alterations to an existing restaurant kitchen.', 'Convert existing first floor retail to office.', 'Construct tenant improvements for new office at ground level.', 'Establish use as a restaurant within a school cafeteria for students. Construct interior alterations.']:
   with self.subTest(text=text):self.assertIsNone(self.review(row(description=text)))
 def test_terminal_residential_trade_missing_address_and_completed_date_fail_closed(self):
  for patch in [{'statuscurrent':'Completed'},{'statuscurrent':'Canceled'},{'statuscurrent':'Expired'},{'completeddate':'2026-12-02T00:00:00.000'},{'permitclassmapped':'Residential'},{'permittypemapped':'Trade'},{'originaladdress1':''},{'description':'Establish use as a restaurant. Electrical panel replacement only.'}]:
   with self.subTest(patch=patch):self.assertIsNone(self.review(row(**patch)))

if __name__=='__main__':unittest.main()
