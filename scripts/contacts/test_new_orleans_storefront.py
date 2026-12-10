"""Synthetic construction scopes: application timing and actual new shop use."""
from datetime import date
import unittest

from new_orleans_storefront import review_storefront_application as review

SINCE, THROUGH = date(2026, 11, 10), date(2026, 12, 10)


def row(**patch):
    value = dict(prmtid='1234567', permitnumber='26-99999-RNVN',
                 address='100 Fictional St', application_submitted='2026-12-02T00:00:00.000',
                 d_create='2026-12-09T10:00:00.000', issue_date=None,
                 landuse='Business Use', **{'class': 'Building'},
                 type='Renovation (Structural or Non-structural)',
                 currentstatus='Application Submitted', isclosed='False', isdeleted='False',
                 descr='Renovation of existing building into coffee shop.')
    value.update(patch)
    return value


class NewOrleansStorefrontTest(unittest.TestCase):
    def test_explicit_new_use_and_source_application_day(self):
        result = review(row(), SINCE, THROUGH)
        self.assertIsNotNone(result)
        self.assertEqual(result['plannedUse'], 'New coffee shop tenant interior renovation')
        self.assertEqual(result['appliedOn'], '2026-12-02')
        self.assertEqual(result['signageNeed'], 'UNKNOWN')
        self.assertEqual(result['supplierSelection'], 'UNKNOWN')

    def test_office_to_retail_and_kitchen_with_customer_retail(self):
        for scope in (
            'Change of use from existing office use to retail use. Interior fit-out of the new shop.',
            'Interior renovation and conversion of an existing commercial building into an artisan kitchen and retail gift shop.',
            'Interior renovation and conversion of an existing commercial building into a confectionery kitchen and retail chocolate shop.',
            'Renovation of existing building to accommodate a new restaurant.',
        ):
            with self.subTest(scope=scope):
                self.assertIsNotNone(review(row(descr=scope), SINCE, THROUGH))

    def test_existing_shop_maintenance_and_unidentified_shell_not_new_shop(self):
        for scope in (
            'Repairs to fire damage at an existing restaurant. Repair exterior wall.',
            'New awnings and equipment to existing coffee shop.',
            'Interior white-box renovations to existing vacant retail space. New finishes.',
            'Change of use from existing retail to office. Renovate interior.',
            'Conversion of shop into a warehouse.',
            'Renovation of existing building, not into coffee shop.',
            'No conversion to a restaurant; repair roof only.',
        ):
            with self.subTest(scope=scope):
                self.assertIsNone(review(row(descr=scope), SINCE, THROUGH))

    def test_closed_deleted_and_withdrawn_not_qualified(self):
        for patch in ({'isclosed':'True'}, {'isdeleted':'True'},
                      {'currentstatus':'VOIDED - Applicant Withdrew Permit'},
                      {'currentstatus':'Closed'}, {'isclosed':None}):
            with self.subTest(patch=patch):
                self.assertIsNone(review(row(**patch), SINCE, THROUGH))

    def test_issue_and_refresh_cannot_refresh_old_or_missing_application(self):
        for value in ('2026-01-01T00:00:00.000', None, '2026-02-30T00:00:00.000',
                      '2026-12-10T00:00:00.000'):
            with self.subTest(application=value):
                self.assertIsNone(review(row(application_submitted=value,
                                            issue_date='2026-12-08T00:00:00.000'), SINCE, THROUGH))

    def test_business_application_and_safe_cursor_required(self):
        for patch in ({'landuse':'Residential'}, {'class':'Mechanical'},
                      {'type':'Sign'}, {'prmtid':''}, {'address':''}):
            with self.subTest(patch=patch):
                self.assertIsNone(review(row(**patch), SINCE, THROUGH))


if __name__ == '__main__':
    unittest.main()
