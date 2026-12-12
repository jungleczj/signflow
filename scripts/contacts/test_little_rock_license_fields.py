"""Synthetic rows only; official license names are external identity candidates."""
import csv
from datetime import datetime,timezone
from hashlib import sha256
import io
import json
import unittest

try:
    from little_rock_license_fields import parse_license_csv,lookup_license_csv,CSV_URL
except ModuleNotFoundError as error:
    if error.name!='little_rock_license_fields':raise
    parse_license_csv=lookup_license_csv=None
    CSV_URL='https://littlerock.gov/wp-content/uploads/Business_Licenses_20260430.csv'

FIELDS=['LICENSE TYPE','LICENSE CLASSIFICATION','LICENSE CATEGORY','LICENSE NUMBER','BUSINESS NAME',
        'STREET ADDRESS','CITY','STATE','ZIP CODE','CONTACT NAME','GENDER','ETHNICITY','ACCOUNT START DATE','LOCATION']


def fixture(rows=None):
    rows=rows or [{'LICENSE NUMBER':'FIXTURE-001','BUSINESS NAME':'Fixture Shop LLC',
        'STREET ADDRESS':'100 Fictional St UNIT 2','CITY':'Little Rock','STATE':'AR','ZIP CODE':'72201',
        'CONTACT NAME':'Fixture Recorded Contact','GENDER':'sensitive-fixture-gender',
        'ETHNICITY':'sensitive-fixture-ethnicity','ACCOUNT START DATE':'1/2/1998'}]
    text=io.StringIO();writer=csv.DictWriter(text,fieldnames=FIELDS);writer.writeheader();writer.writerows(rows)
    body=text.getvalue().encode('utf-8-sig')
    capture={'url':CSV_URL,'httpStatus':200,'complete':True,'rawHash':'sha256:'+sha256(body).hexdigest(),
             'observedAt':datetime.now(timezone.utc).isoformat()}
    return body,capture


class LittleRockLicenseFieldsTest(unittest.TestCase):
    def parse(self,*args,**kwargs):
        self.assertIsNotNone(parse_license_csv,'Fixed CSV parser is missing')
        return parse_license_csv(*(args or fixture()),**kwargs)

    def test_official_license_contact_is_a_literal_external_candidate_not_permit_owner_or_buyer(self):
        result=self.parse();record=result['records'][0]
        self.assertEqual(record['businessSubject'],'Fixture Shop LLC')
        self.assertEqual(record['recordedContactName'],'Fixture Recorded Contact')
        self.assertEqual(record['recordedContactRole'],'SOURCE_LICENSE_CONTACT_NAME_ONLY')
        self.assertEqual(record['verificationMethod'],'EXTERNAL_MULTISOURCE')
        self.assertEqual(record['publicationStatus'],'CANDIDATE_NOT_VERIFIED')
        self.assertEqual(record['currentRenovationTenant'],'UNKNOWN')
        self.assertEqual(record['buyerAuthority'],'UNKNOWN')
        self.assertEqual(record['contactCandidates'],[])
        self.assertEqual(record['businessStartedOn'],'1998-01-02')
        self.assertEqual(record['fieldSelectors']['recordedContactName'],'$csv.rows[0]["CONTACT NAME"]')
        self.assertNotIn('confidence',record)
        self.assertNotIn('sensitive-fixture-',json.dumps(result))

    def test_repeated_license_numbers_and_identical_rows_are_preserved_with_distinct_capture_locators(self):
        body,capture=fixture();row=next(csv.DictReader(io.StringIO(body.decode('utf-8-sig'))))
        raw,proof=fixture([row,row,{**row,'STREET ADDRESS':'200 Fictional St'}]);result=self.parse(raw,proof)
        self.assertEqual(result['rowCount'],3)
        self.assertEqual(result['repeatedLicenseNumberCount'],1)
        self.assertEqual(len({r['captureRecordKey'] for r in result['records']}),3)
        self.assertEqual(result,self.parse(raw,proof))

    def test_capture_requires_exact_url_complete_success_real_bytes_and_utc(self):
        body,capture=fixture()
        for changes in ({'url':CSV_URL+'?changed=1'},{'httpStatus':500},{'complete':False},
                        {'rawHash':'sha256:'+'0'*64},{'observedAt':'2026-01-01T00:00:00+08:00'}):
            with self.subTest(changes=changes),self.assertRaisesRegex(ValueError,'^LITTLE_ROCK_LICENSE_'):
                self.parse(body,{**capture,**changes})

    def test_changed_duplicate_or_missing_headers_and_malformed_rows_fail_instead_of_silent_empty(self):
        for raw in (b'<html>login</html>',b'LICENSE NUMBER,LICENSE NUMBER\n1,2\n',
                    b'LICENSE NUMBER,BUSINESS NAME\nFIXTURE-001,Fixture\n'):
            body,proof=fixture();proof['rawHash']='sha256:'+sha256(raw).hexdigest()
            with self.subTest(raw=raw[:20]),self.assertRaisesRegex(ValueError,'^LITTLE_ROCK_LICENSE_'):
                self.parse(raw,proof)
        body,proof=fixture();body+=b'extra,unexpected,columns\n';proof['rawHash']='sha256:'+sha256(body).hexdigest()
        with self.assertRaisesRegex(ValueError,'^LITTLE_ROCK_LICENSE_'):self.parse(body,proof)

    def test_lookup_does_not_mix_units_house_numbers_or_cities(self):
        self.assertIsNotNone(lookup_license_csv,'Fixed CSV lookup is missing')
        body,proof=fixture();row=next(csv.DictReader(io.StringIO(body.decode('utf-8-sig'))))
        body,proof=fixture([row,{**row,'STREET ADDRESS':'100 Fictional St UNIT 3'},
            {**row,'STREET ADDRESS':'1000 Fictional St UNIT 2'},
            {**row,'CITY':'Different City'}])
        result=lookup_license_csv(body,proof,target_address='100 fictional st UNIT 2',target_unit='2')
        self.assertEqual(len(result['matches']),1)
        self.assertEqual(result['matches'][0]['siteMatch'],'ADDRESS_AND_UNIT_MATCH')
        self.assertEqual(result['matches'][0]['currentRenovationTenant'],'UNKNOWN')

    def test_missing_unit_or_blank_name_is_not_promoted_and_dates_do_not_filter_history(self):
        self.assertIsNotNone(lookup_license_csv,'Fixed CSV lookup is missing')
        body,proof=fixture([{'LICENSE NUMBER':'FIXTURE-002','BUSINESS NAME':'Fixture Shop LLC',
            'STREET ADDRESS':'100 Fictional St','CITY':'Little Rock','STATE':'AR','CONTACT NAME':'N/A',
            'ACCOUNT START DATE':'1/2/1990'}])
        result=lookup_license_csv(body,proof,target_address='100 Fictional St',target_unit='2')
        self.assertEqual(len(result['matches']),1)
        self.assertEqual(result['matches'][0]['siteMatch'],'ADDRESS_MATCH_UNIT_NOT_PROVEN')
        self.assertIsNone(result['matches'][0]['recordedContactName'])
        self.assertEqual(result['matches'][0]['businessStartedOn'],'1990-01-02')


if __name__=='__main__':unittest.main()
