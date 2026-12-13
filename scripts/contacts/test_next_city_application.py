"""Synthetic-only tests for the supplemental Chicago issued-permit review."""
from datetime import date
import json
import unittest
from urllib.parse import parse_qs, urlsplit

from next_city_application import review, ScanError, find_source, CHICAGO, REGION, ENDPOINT

THROUGH = date(2026, 12, 13)
ROW = dict(permit_='199999999', permit_type='PERMIT - RENOVATION/ALTERATION',
           permit_status='ACTIVE', application_start_date='2026-11-13T00:00:00.000',
           issue_date='2026-12-01T00:00:00.000', street_number='1',
           street_direction='S', street_name='FIXTURE ST',
           work_description='First-floor interior alterations for a new restaurant tenant.')
SOURCE = dict(id=1, key=CHICAGO, kind='ISSUED_PERMIT', version=3,
              endpoint=ENDPOINT, permission='PUBLIC_READ', status='VERIFIED', platform='SOCRATA',
              permissionUrl='https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html',
              publicationStage='MIXED_ISSUED_CONSTRUCTION_PERMITS',
              configuration=dict(cohortLimit=100, applicationDateField='application_start_date',
                  sourceTimeSemantics='SOURCE_APPLICATION_START_DAY',
                  requiresSiteDisclaimer='fixture only', primaryContactRecipe=dict(
                      kind='CHICAGO_PERMIT', idField='permit_', noConfidenceCalculation=True,
                      addressFields=['street_number','street_direction','street_name'],
                      ruleVersion='primary-application-fields-v1',
                      feedFieldsReviewed=True)))


def run(rows, count=None, original=None):
    calls = []
    def get(url, kind):
        calls.append(parse_qs(urlsplit(url).query))
        response = {'COHORT': rows, 'COUNT': [{'records': str(len(rows) if count is None else count)}],
                    'PRIMARY': [original or {**ROW, 'contact_1_name':'Sample', 'contact_1_type':'ARCHITECT'}]}[kind]
        return response, {'rawHash':'sha256:'+'a'*64, 'observedAt':'2026-12-12T00:00:00Z', 'url':url}
    report, candidates = review(SOURCE, THROUGH, get)
    return calls, report, candidates


class IssuedReview(unittest.TestCase):
    def test_never_pretend_issued_is_a_pending_application_or_confirmed_buyer(self):
        calls, report, candidates = run([ROW])
        self.assertEqual(report['coverage'], 'ISSUED_ONLY')
        self.assertEqual(report['pendingCoverage'], 'NOT_PROVEN')
        self.assertEqual(report['reviewCandidates'], 1)
        self.assertNotIn('Sample', json.dumps(report))
        self.assertEqual(candidates[0]['primary']['subjects'][0]['role'], 'ARCHITECT')
        self.assertFalse(candidates[0]['primary']['confidenceCalculated'])
        self.assertEqual(candidates[0]['primary']['attachmentsStatus'], 'NOT_RUN')
        self.assertIn("application_start_date >= '2026-11-13", calls[0]['$where'][0])
        self.assertNotIn("issue_date >=", calls[0]['$where'][0])
        self.assertNotIn('contact_1_name', calls[1]['$select'][0])
        self.assertIn('contact_15_name', calls[2]['$select'][0])

    def test_no_record_id_only_match_or_date_fallback(self):
        for change in [dict(street_number='2'),dict(permit_='100000000'),dict(issue_date=None)]:
            with self.subTest(change=change), self.assertRaises(ScanError):
                run([ROW], original={**ROW, **change})
        for applied in ['2026-11-12T00:00:00', '2026-12-13T00:00:00','2026-12-01','2026-12-01 BAD',None]:
            with self.subTest(applied=applied), self.assertRaises(ScanError):
                run([{**ROW, 'application_start_date':applied}])

    def test_no_silent_truncation_or_duplicates(self):
        with self.assertRaises(ScanError):run([ROW], count=101)
        with self.assertRaises(ScanError):run([ROW], count=2)
        with self.assertRaises(ScanError):run([ROW,ROW])

    def test_no_subject_query_for_nonshop(self):
        calls, report, _ = run([{**ROW,'work_description':'Alterations, upper floor office.'}])
        self.assertEqual((len(calls), report['reviewCandidates']), (2,0))

    def test_incomplete_site_cannot_acquire_contacts(self):
        with self.assertRaisesRegex(ScanError,'PRIMARY_ADDRESS_INCOMPLETE'):
            run([{**ROW,'street_direction':''}])

    def test_matching_original_can_be_empty_without_claiming_attachments_checked(self):
        _, report, candidates = run([ROW], original=ROW)
        self.assertEqual(report['originalSubjects'], 0)
        self.assertEqual(candidates[0]['primary']['contactState'], 'NO_CONTACT_FIELDS')
        self.assertEqual(candidates[0]['primary']['detailsStatus'], 'NOT_RUN')
        self.assertEqual(candidates[0]['contactsSection'], 'NOT_RUN')

    def test_latest_route_required_in_issued_scope(self):
        db=dict(regions=[dict(id=2,key=REGION)],sources=[SOURCE],
                routes=[dict(regionId=2,sourceId=1,purpose=p) for p in ('DISCOVER','CONTACT')],
                fieldMappings=[dict(sourceId=1,sourceField=f) for f in
                               ('application_start_date','issue_date','permit_','work_description')])
        self.assertEqual(find_source(db),SOURCE)
        for replacement in [dict(status='PAUSED'),dict(permission='REVIEW_REQUIRED'),
                            dict(kind='APPLICATION'),dict(endpoint=ENDPOINT+'/other')]:
            with self.subTest(replacement=replacement), self.assertRaises(ScanError):
                find_source({**db,'sources':[{**SOURCE,**replacement}]})
        with self.assertRaises(ScanError):
            find_source({**db,'sources':[SOURCE,{**SOURCE,'version':4,'id':3}]})
