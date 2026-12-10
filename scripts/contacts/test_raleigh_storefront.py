"""Synthetic Raleigh semantics; no real people or contact fixtures."""
from datetime import date, datetime, timezone
import unittest
from raleigh_storefront import review_storefront_application, is_sign_record


def row(**patch):
    return {**{'permitnum': 'BLDNR-099999-2026', 'permittypemapped': 'Building',
               'permitclassmapped': 'Non-Residential', 'workclass': 'Interior Completion',
               'applieddate': int(datetime(2026, 11, 24, tzinfo=timezone.utc).timestamp() * 1000),
               'statuscurrent': 'Submitted', 'originaladdress1': '999 FIXTURE RD STE 100',
               'description': 'Fixture Cafe - Interior completion of existing vacant shell building tenant space.'}, **patch}


class RaleighStorefrontContract(unittest.TestCase):
    def review(self, value):
        return review_storefront_application(value, date(2026, 11, 7), date(2026, 12, 7))

    def test_first_tenant_fitout_is_candidate_not_confirmed_buyer_or_sign_need(self):
        result = self.review(row())
        self.assertEqual(result['appliedOn'], '2026-11-24')
        self.assertEqual(result['sourcedBusinessName'], 'Fixture Cafe')
        for key in ('signageNeed', 'supplierSelection', 'buyerAuthority'):
            self.assertEqual(result[key], 'UNKNOWN')
        self.assertEqual(result['identityStatus'], 'UNVERIFIED')

    def test_source_capacity_flags_missing_tail_without_claiming_full_scope(self):
        text = row()['description']
        result = self.review(row(description=text + 'x' * (100 - len(text))))
        self.assertTrue(result['scopePotentiallyTruncated'])
        self.assertFalse(self.review(row())['scopePotentiallyTruncated'])

    def test_recent_issue_or_update_never_refreshes_old_application(self):
        for applied in (None, True, '2026-11-24', 0, float('nan'), 1792627200000):
            with self.subTest(applied=applied):
                self.assertIsNone(self.review(row(applieddate=applied, recordupdatedate=1796083200000)))

    def test_non_store_shell_office_maintenance_expansion_and_reverse_conversion_rejected(self):
        for text in ('Interior completion of existing vacant shell office space.',
                     'Renovate existing restaurant kitchen.',
                     'Expansion to our restaurant. Change of use from mercantile to assembly, billiard/pool hall',
                     'Convert existing restaurant to office.',
                     'Restaurant shell building only. No tenant interior work.'):
            with self.subTest(scope=text):
                self.assertIsNone(self.review(row(description=text)))

    def test_terminal_residential_trade_missing_address_and_co_do_not_qualify(self):
        for patch in ({'statuscurrent': 'Complete'}, {'statuscurrent': 'Voided'},
                      {'permitclassmapped': 'Residential'}, {'permittypemapped': 'Electrical'},
                      {'originaladdress1': ''}, {'coissueddate': 1796083200000}):
            with self.subTest(patch=patch):
                self.assertIsNone(self.review(row(**patch)))

    def test_sign_match_does_not_exclude_the_renovation_candidate(self):
        self.assertIsNotNone(self.review(row(sign_check_status='MATCH_FOUND')))

    def test_sign_detection_uses_original_type_and_workclass_not_mapped_type(self):
        for item in ({'permittype': 'SIGN', 'workclass': 'Wall Sign', 'permittypemapped': 'Building'},
                     {'permittype': 'DSLC - Zoning Permit', 'workclass': 'Sign Permit'},
                     {'permittype': 'ELECTRICAL', 'workclass': 'Sign Work'}):
            with self.subTest(item=item):
                self.assertTrue(is_sign_record(item))
        self.assertFalse(is_sign_record({'permittype': 'Building', 'description': 'Design new shop'}))


if __name__ == '__main__':
    unittest.main()
