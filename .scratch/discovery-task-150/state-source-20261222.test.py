"""Synthetic metadata and aggregate edge cases. No network or contact fixtures."""
from pathlib import Path
from runpy import run_path
import json
import unittest

MODULE=run_path(str(Path(__file__).with_name('state-source-20261222.read.py')))
SOURCE=dict(endpoint=MODULE['DE']+'/query',version=1,
    configuration=dict(publication_stage='APPROVED_DEVELOPMENT_APPLICATION_ONLY'))


class Transport:
    def __init__(self, attributes):
        self.attributes=attributes
        self.manifest=[]

    def _read(self,url,accept=None):
        return dict(status=404,body=b'',observedAt='2026-12-22T01:00:00Z')

    def capture(self,entry):
        self.manifest.append(entry)

    def read(self,url):
        if 'outStatistics' in url:
            value=dict(features=[dict(attributes=self.attributes)])
        else:
            value=dict(name='Development Applications',fields=[dict(name='P_YEAR',type='esriFieldTypeString')])
        return dict(status=200,body=json.dumps(value).encode(),observedAt='2026-12-22T01:00:00Z')


class StateBoundaryTests(unittest.TestCase):
    def test_uppercase_aggregate_alias_is_supported_but_never_claims_application_day(self):
        result=MODULE['inspect_de'](Transport(dict(RECORDS=12,FIRST_YEAR='2008',LAST_YEAR='2024')),SOURCE)
        self.assertEqual(result['last_year'],'2024')
        self.assertEqual(result['records'],12)
        self.assertFalse(result['earlyLeadReady'])
        self.assertFalse(result['applicationDayPresent'])
        self.assertIsNone(result['recentApplicationCount'])

    def test_duplicate_alias_case_cannot_hide_one_value(self):
        with self.assertRaisesRegex(ValueError,'DE_STATS_ALIAS_COLLISION'):
            MODULE['inspect_de'](Transport(dict(records=12,RECORDS=13,FIRST_YEAR='2008',LAST_YEAR='2024')),SOURCE)

    def test_null_count_is_not_a_zero(self):
        with self.assertRaisesRegex(ValueError,'DE_STATS'):
            MODULE['inspect_de'](Transport(dict(RECORDS=None,FIRST_YEAR=None,LAST_YEAR=None)),SOURCE)

    def test_wrong_kind_does_not_use_existing_endpoint(self):
        changed=dict(SOURCE,configuration=dict(publication_stage='IN_REVIEW'))
        with self.assertRaisesRegex(ValueError,'DE_SCOPE'):
            MODULE['inspect_de'](Transport({}),changed)


if __name__=='__main__':
    unittest.main()
