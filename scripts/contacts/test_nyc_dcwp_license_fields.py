"""Synthetic fixed DCWP fields; never source values or live IO."""
from copy import deepcopy
from unittest import TestCase
from nyc_dcwp_license_fields import parse_nyc_dcwp_license
DEFAULT=object()


def row():
    return {'license_nbr':'FIXTURE-DCWP','business_name':'Fixture Retail LLC','dba_trade_name':'Fixture Shop',
            'business_unique_id':'FIXTURE-BUSINESS','business_category':'Fixture Licensed Category',
            'license_type':'Premises','license_status':'Expired','contact_phone':'2125550140',
            'license_creation_date':'2001-02-03T00:00:00.000','lic_expir_dd':'2020-12-31T00:00:00.000',
            'address_building':'100','address_street_name':'Fictional Street','address_borough':'Queens',
            'address_state':'NY','unit_type':'Suite','apt_suite':'4'}


class NYCDiscretionaryLicenseFieldsTest(TestCase):
    def parse(self,r=DEFAULT,**patch):
        return parse_nyc_dcwp_license(row() if r is DEFAULT else r,target_building='100',target_street='Fictional Street',
            target_borough='Queens',target_unit=patch.get('target_unit'))

    def test_current_metadata_fields_are_preserved_as_external_unverified_license_contacts(self):
        original=row();before=deepcopy(original);r=self.parse(original)
        self.assertEqual(original,before);self.assertEqual(r['datasetId'],'w7w3-xahh')
        self.assertEqual(r['sourceRecordId'],'FIXTURE-DCWP')
        self.assertEqual(r['legalBusinessName'],'Fixture Retail LLC');self.assertEqual(r['dbaTradeName'],'Fixture Shop')
        self.assertEqual(r['siteMatch'],'ADDRESS_MATCH_UNIT_NOT_PROVEN')
        c=r['contactCandidates'][0];self.assertEqual(c['contactValue'],'2125550140')
        self.assertEqual(c['fieldSelector'],'$.contact_phone');self.assertEqual(c['role'],'SOURCE_LICENSE_CONTACT')
        self.assertEqual(c['verificationMethod'],'EXTERNAL_MULTISOURCE')
        self.assertEqual(c['publicationStatus'],'CANDIDATE_NOT_VERIFIED')
        for key in ('currentRenovationTenant','buyerAuthority','reachability','supplierSelection'):
            self.assertEqual(r[key],'UNKNOWN');self.assertEqual(c[key],'UNKNOWN')
        self.assertEqual(c['suppressionStatus'],'UNASSESSED');self.assertFalse(r['confidenceCalculated'])

    def test_historical_license_dates_are_not_recent_renovation_or_opening_dates(self):
        r=self.parse();self.assertEqual(r['licenseInitiallyIssuedOn'],'2001-02-03')
        self.assertEqual(r['licenseExpiresOn'],'2020-12-31');self.assertEqual(r['licenseStatus'],'Expired')
        self.assertNotIn('appliedOn',r);self.assertNotIn('openingDate',r)
        self.assertEqual(len(r['contactCandidates']),1)

    def test_wrong_number_fractional_number_street_borough_or_state_never_generates_contact(self):
        for patch in ({'address_building':'100-1'},{'address_building':'1001'},
                      {'address_street_name':'Other Street'},{'address_borough':'Brooklyn'},
                      {'address_state':'NJ'},{'address_borough':None}):
            data=row();data.update(patch)
            with self.subTest(patch=patch):self.assertEqual(self.parse(data)['contactCandidates'],[])

    def test_explicit_unit_matches_or_conflicts_separately_from_address(self):
        self.assertEqual(self.parse(target_unit='Suite 4')['siteMatch'],'ADDRESS_AND_UNIT_MATCH')
        r=self.parse(target_unit='Suite 5');self.assertEqual(r['siteMatch'],'UNIT_CONFLICT')
        self.assertEqual(r['contactCandidates'],[])
        r=row();r.pop('apt_suite');result=self.parse(r,target_unit='Suite 4')
        self.assertEqual(result['siteMatch'],'TARGET_UNIT_NOT_PROVEN');self.assertEqual(result['contactCandidates'],[])

    def test_individual_or_unknown_license_type_does_not_become_a_business_phone_candidate(self):
        for kind in ('Individual',None,'UNKNOWN'):
            data=row();data['license_type']=kind
            self.assertEqual(self.parse(data)['contactCandidates'],[])

    def test_unmapped_historical_field_name_is_not_phone_and_empty_or_fake_phone_is_rejected(self):
        for phone in (None,'N/A','0000000000','not a phone','123'):
            data=row();data['contact_phone']=phone;data['ContactPhoneNumber']='2125550141'
            self.assertEqual(self.parse(data)['contactCandidates'],[])

    def test_names_are_not_promoted_to_owner_and_missing_name_does_not_invent_subject(self):
        data=row();data.update(business_name=None,dba_trade_name=None)
        self.assertEqual(self.parse(data)['contactCandidates'],[])
        self.assertNotIn('owner',str(self.parse()['contactCandidates'][0]).lower())

    def test_bad_dates_are_preserved_as_text_without_becoming_valid_dates(self):
        data=row();data.update(license_creation_date='1900-02-30T00:00:00',lic_expir_dd='n/a')
        result=self.parse(data);self.assertIsNone(result['licenseInitiallyIssuedOn'])
        self.assertIsNone(result['licenseExpiresOn']);self.assertEqual(result['licenseCreationSourceText'],data['license_creation_date'])

    def test_missing_id_and_malformed_target_fail_explicitly(self):
        for value in (None,{},[],{'license_nbr':'N/A'}):
            with self.subTest(value=value),self.assertRaises(ValueError):self.parse(value)
        with self.assertRaises(ValueError):
            parse_nyc_dcwp_license(row(),target_building='',target_street='Fictional Street',target_borough='Queens',target_unit=None)
