"""Synthetic filing references. No network or personal data."""
import unittest
from urllib.parse import parse_qs,urlsplit
from austin_sign_scope import sign_url, assess, validate, SIGN_FIELDS

LEAD=dict(id=7,address='120 TEST ST UNIT 3',unit='3',longitude=-97.75,latitude=30.25,source_record_id='1234')
ROW=dict(permit_id='56',permit_number='F-100 SB',permit_location_name='120 Test Street Ste 3',
         permit_in_date='12/04/2026',permit_status='In Review',permit_sub_type='Sign',permit_parent_id='2345')


class ScopedSignTests(unittest.TestCase):
    def test_no_date_or_status_filter_or_contact_query(self):
        url=sign_url([LEAD])
        self.assertEqual(urlsplit(url).hostname,'data.austintexas.gov')
        q=parse_qs(urlsplit(url).query)
        self.assertIn("like '%120%'",q['$where'][0])
        self.assertIn("'1234'",q['$where'][0])
        self.assertNotIn('permit_in_date',q['$where'][0])
        self.assertNotIn('permit_status',q['$where'][0])
        self.assertNotIn('applicant',q['$select'][0])
        self.assertNotIn('description',q['$select'][0])
        for delta in (dict(address="120' OR true"),dict(address='120 1/2 TEST ST'),dict(unit='B'),
                      dict(source_record_id="45')")):
            with self.assertRaises(ValueError):sign_url([dict(LEAD,**delta)])

    def test_no_match_is_scoped_no_confidence_or_supplier_assumption(self):
        for rows in ([],[dict(ROW,permit_location_name='120 TEST ST UNIT 8')],
                     [dict(ROW,permit_location_name='120 OTHER AVE')]):
            out=assess(LEAD,rows)
            self.assertEqual(out['status'],'NO_MATCH_IN_SCOPE')
            self.assertEqual(out['supplierSelection'],'UNKNOWN')
            self.assertFalse(out['jurisdictionComplete'])
            self.assertFalse(out['exclude'])

    def test_pending_or_historical_same_address_never_proves_store_without_parent(self):
        for row in (ROW,dict(ROW,permit_in_date='2011-10-30'),dict(ROW,permit_location_name='120 TEST ST'),
                    dict(ROW,permit_location_name='120 TEST ST #3'),dict(ROW,permit_location_name='120 1/2 TEST ST'),
                    dict(ROW,permit_location_name='120 TEST ST BLDG C UNIT 3')):
            self.assertEqual(assess(LEAD,[row])['status'],'AMBIGUOUS')

    def test_explicit_link_requires_matching_full_address_sign_type_and_no_conflict(self):
        linked=dict(ROW,permit_parent_id='1234')
        r=assess(LEAD,[linked])
        self.assertEqual(r['status'],'MATCH_FOUND')
        self.assertFalse(r['exclude'])
        self.assertEqual(r['supplierSelection'],'UNKNOWN')
        for difference in (dict(permit_location_name='120 TEST ST UNIT 9'),dict(permit_location_name='120 OTHER ST'),
                           dict(permit_sub_type='Banner'),dict(latitude='30.65',longitude='-97.8'),
                           dict(permit_location_name=None)):
            self.assertEqual(assess(LEAD,[dict(linked,**difference)])['status'],'AMBIGUOUS')

    def test_malformed_wrong_scope_truncated_or_unexpected_extra_columns_block(self):
        validate([LEAD],[ROW])
        for entries in ([ROW]*5000, [dict(ROW,permit_location_name='900 OTHER ST')], [dict(ROW,unknown='x')],
                        [dict(ROW,permit_id='')], [dict(ROW,permit_status=None)], [ROW,ROW],{},None):
            with self.assertRaises(ValueError):validate([LEAD],entries)

    def test_unparsed_suffix_at_a_different_street_far_away_is_not_this_site(self):
        far=dict(ROW,permit_location_name='120 OTHER LN REAR',latitude='30.35',longitude='-97.75')
        self.assertEqual(assess(LEAD,[far])['status'],'NO_MATCH_IN_SCOPE')
        self.assertEqual(assess(LEAD,[dict(far,permit_location_name='120 TEST ST REAR')])['status'],'AMBIGUOUS')
        self.assertEqual(assess(LEAD,[dict(far,latitude='30.25')])['status'],'AMBIGUOUS')
        self.assertEqual(assess(LEAD,[dict(far,permit_location_name='120 1/2 TEST ST')])['status'],'AMBIGUOUS')
        self.assertEqual(assess(LEAD,[dict(far,longitude='0')])['status'],'AMBIGUOUS')

    def test_bound_latest_reviewed_version_only(self):
        from austin_sign_scope import scope,PROJECT_REF,POLICY,ENDPOINT,RULE,KEY
        src=dict(id=97,source_key=KEY,source_version=2,source_kind='SIGN_APPLICATION',api_endpoint=ENDPOINT,
                 source_url=POLICY,sample_readable=True,status='VERIFIED',permission_status='PUBLIC_READ',
                 permission_url=POLICY,rule=RULE,routes=[[87,'SIGN_EXCLUSION']],sign_fields=','.join(SIGN_FIELDS))
        data=dict(projectRef=PROJECT_REF,leads=[dict(LEAD,region_id=87,region_key='US:TX:CITY:AUSTIN')],versions=[src])
        self.assertEqual(scope(data),src)
        for change in [dict(rule='X'),dict(sign_fields='applicant_name'),dict(permission_status='REVIEW_REQUIRED'),
                       dict(routes=[]),dict(api_endpoint='https://example.org'),dict(status='PAUSED')]:
            with self.assertRaises(ValueError):scope(dict(data,versions=[src,dict(src,source_version=3,**change)]))

    def test_archived_projection_keeps_unknown_supplier_and_stops_on_unrelated_negative(self):
        from austin_sign_scope import projection
        previous=dict(LEAD,sign_check_status='NOT_CHECKED',sign_checked_at=None,sign_check_evidence={})
        evaluated=projection(previous,[dict(ROW,permit_location_name='120 OTHER ST')],'2026-12-11T00:00:00Z')
        self.assertEqual(evaluated['sb_rows'],0)
        self.assertEqual(evaluated['status'],'NO_MATCH_IN_SCOPE')
        self.assertEqual(evaluated['supplierSelection'],'UNKNOWN')
        self.assertNotIn('sign_construction_rows',evaluated)
        self.assertFalse(evaluated['jurisdictionComplete'])
        self.assertEqual(projection(previous,[ROW],'2026-12-11T00:00:00Z')['sb_rows'],1)
        for old in (dict(previous,sign_check_status='MATCH_FOUND',sign_checked_at='2026-11-09T00:00:00Z'),
                    dict(previous,sign_check_status='AMBIGUOUS',sign_checked_at='2026-11-09T00:00:00Z'),
                    dict(previous,sign_check_status='NO_MATCH_IN_SCOPE',sign_checked_at='2026-12-11T12:00:00Z')):
            with self.assertRaises(ValueError):projection(old,[],'2026-12-11T00:00:00Z')

    def test_unchanged_street_name_but_direction_conflict_and_no_point_remains_ambiguous(self):
        lead=dict(LEAD,address='120 W TEST ST UNIT 3')
        self.assertEqual(assess(lead,[dict(ROW,permit_location_name='120 S TEST ST UNIT 3')])['status'],'AMBIGUOUS')

    def test_rendered_update_is_cas_only_never_rewrites_raw_or_supplier(self):
        from austin_sign_archive import BODY
        self.assertEqual(BODY.count('update private.'),1)
        self.assertIn('where id=l.id and region_id=l.region_id', BODY)
        self.assertIn('AUSTIN_SIGN_PARENT_DRIFT',BODY)
        self.assertIn('AUSTIN_SIGN_STALE',BODY)
        self.assertIn('AUSTIN_SIGN_RAW_DRIFT',BODY)
        self.assertIn('AUSTIN_SIGN_SCOPE_DRIFT',BODY)
        self.assertNotIn('supplier_selection=',BODY)
        self.assertNotIn('delete from',BODY)
        self.assertNotIn('insert into app.',BODY)
