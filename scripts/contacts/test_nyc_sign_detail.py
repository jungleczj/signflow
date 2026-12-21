import json
import unittest
from urllib.parse import parse_qs, urlsplit

from nyc_sign_detail import classify_details, detail_requests
from review_permit_cohort import NY, NY_BIS, NY_SIG


APPLICATION = dict(bin='1234567', job_filing_number='M01234567-I1', filing_date='2026-12-01T00:00:00',
                   house_no='82', street_name='Example Rd', borough='Manhattan')
HISTORIC = dict(bin__='1234567', job__='123456789', doc__='01', pre__filing_date='01/06/2017',
                dobrundate='2026-12-20T00:00:00', house__='84', street_name='Example Rd', borough='1')


class DetailReviewTests(unittest.TestCase):
    def test_builds_positive_scope_only_and_does_not_request_contact_fields(self):
        groups = {NY: [], NY_SIG: [], NY_BIS: [dict(bin__='1234567',records='1')]}
        item, = detail_requests([APPLICATION],groups)
        self.assertEqual(item[0],NY_BIS)
        query = parse_qs(urlsplit(item[1]).query)
        self.assertIn("'1234567'",query['$where'][0])
        self.assertNotIn('owner',query['$select'][0])
        self.assertNotIn('phone',query['$select'][0])

    def test_refresh_is_not_filing_and_bin_is_not_an_exact_address(self):
        match, = classify_details(json.dumps([HISTORIC]).encode(),NY_BIS,{'1234567':1},[APPLICATION])
        self.assertEqual(match['filedOn'],'2017-01-06')
        self.assertEqual(match['scope'],'HISTORY_OVER_ONE_YEAR_BEFORE_RENOVATION')
        self.assertEqual(match['addressMatch'],'STREET_OR_BOROUGH_DIFFERS')
        self.assertFalse(match['sameStoreConfirmed'])
        self.assertEqual(match['supplierSelection'],'UNKNOWN')

    def test_missing_filing_date_remains_unknown_even_with_same_street(self):
        row = dict(HISTORIC, pre__filing_date='not a date', house__='82')
        match, = classify_details(json.dumps([row]).encode(),NY_BIS,{'1234567':1},[APPLICATION])
        self.assertIsNone(match['filedOn'])
        self.assertEqual(match['addressMatch'],'STREET_AND_BOROUGH_MATCH')
        self.assertEqual(match['scope'],'SAME_BUILDING_TENANCY_UNPROVEN')

    def test_rejects_count_drift_duplicate_and_wrong_bins(self):
        for rows in ([], [dict(HISTORIC,bin__='9876543')], [HISTORIC,HISTORIC]):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                classify_details(json.dumps(rows).encode(),NY_BIS,{'1234567':len(rows) or 1},[APPLICATION])

    def test_caps_detail_requests_and_rejects_unbound_bins(self):
        for bin_number,count in (('1234567','51'),('9876543','1')):
            with self.assertRaises(ValueError):
                detail_requests([APPLICATION],{NY:[],NY_SIG:[],NY_BIS:[dict(bin__=bin_number,records=count)]})
