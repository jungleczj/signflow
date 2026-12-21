"""Synthetic Austin API rows; original roles never imply a buyer or tenant."""
from unittest import TestCase
from austin_primary_fields import parse_austin_primary_row


class AustinPrimaryFieldsTest(TestCase):
    def test_owner_and_other_original_name_business_groups_survive_without_channels(self):
        r=parse_austin_primary_row({'folderrsn':'12345','owner_full_name':'Fixture Owner',
            'owner_organization_name':'Fixture Property LLC','other_full_name':'Fixture Representative',
            'other_organization_name':'Fixture Design LLC'})
        self.assertEqual([s['role'] for s in r['subjects']],['PROPERTY_OWNER','PERMIT_CONTACT'])
        owner,other=r['subjects']
        self.assertEqual(owner['name'],'Fixture Owner');self.assertEqual(owner['businessName'],'Fixture Property LLC')
        self.assertEqual(other['name'],'Fixture Representative');self.assertEqual(other['sourceRoleGroup'],'other')
        self.assertEqual(other['fieldSelectors']['name'],'$.other_full_name')
        self.assertEqual(other['fieldSelectors']['businessName'],'$.other_organization_name')
        self.assertIsNone(other['sourceRoleLabel'])
        self.assertEqual(other['roleBasis'],'ORIGINAL_FIELD_GROUP')
        self.assertTrue(all(s['phone'] is None and s['email'] is None for s in r['subjects']))
        self.assertTrue(all(s['buyerAuthority']==s['reachability']=='UNKNOWN' for s in r['subjects']))
        self.assertEqual(r['contactState'],'NO_CONTACT_FIELDS');self.assertEqual(r['subjectState'],'FOUND')
        self.assertEqual(r['contactsStatus'],'NOT_RUN');self.assertFalse(r['needsExternalLookup'])
        self.assertEqual(r['missingFields'],[]);self.assertFalse(r['confidenceCalculated'])

    def test_subject_business_only_keeps_no_invented_person(self):
        r=parse_austin_primary_row({'folderrsn':'12345','owner_organization_name':'Fixture Property LLC'})
        self.assertEqual(len(r['subjects']),1);self.assertIsNone(r['subjects'][0]['name'])
        self.assertEqual(r['subjects'][0]['businessName'],'Fixture Property LLC')

    def test_same_name_in_two_original_groups_keeps_both_roles_without_independent_corroboration(self):
        r=parse_austin_primary_row({'folderrsn':'12345','owner_full_name':'Fixture Same',
            'other_full_name':'Fixture Same'})
        self.assertEqual(len(r['subjects']),2)
        self.assertEqual([s['sourceRoleGroup'] for s in r['subjects']],['owner','other'])
        self.assertEqual([s['role'] for s in r['subjects']],['PROPERTY_OWNER','PERMIT_CONTACT'])
        self.assertEqual(r['contacts'],[])

    def test_generic_phone_email_and_scope_text_are_not_fixed_official_channels(self):
        r=parse_austin_primary_row({'folderrsn':'12345','owner_full_name':'Fixture Owner',
            'phone':'2125550140','email':'help@example.invalid','folder_description':'Call 2125550141'})
        self.assertEqual(r['contacts'],[]);self.assertEqual(len(r['subjects']),1)
        self.assertIsNone(r['subjects'][0]['phone'])
        self.assertIsNone(r['subjects'][0]['email'])

    def test_original_published_detail_must_match_same_record_without_guessing_contacts_links(self):
        url='https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=12345'
        r=parse_austin_primary_row({'folderrsn':'12345','web_link':{'url':url}})
        self.assertEqual(r['links'],[{'surface':'DETAIL','url':url,'fieldSelector':'$.web_link.url','outcome':'NOT_RUN'}])
        self.assertEqual(r['detailsStatus'],'NOT_RUN');self.assertEqual(r['attachmentsStatus'],'NOT_RUN')
        self.assertFalse(r['needsExternalLookup'])

    def test_bad_published_detail_is_retained_as_unverified_evidence_not_followed(self):
        for url in ('https://attacker.invalid/path','https://abc.austintexas.gov/Login',
                'https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=999',
                'https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=12345&t_selected_folderrsn=999'):
            with self.subTest(url=url):
                r=parse_austin_primary_row({'folderrsn':'12345','web_link':{'url':url}})
                self.assertEqual(r['links'],[]);self.assertEqual(r['linkState'],'UNVERIFIED_RECORD_RELATION')
                self.assertEqual(r['detailsStatus'],'NOT_RUN')

    def test_placeholder_names_and_nonstring_fields_are_not_subjects(self):
        for v in ('','N/A','NOT APPLICABLE',None,123,{}):
            with self.subTest(value=v):
                r=parse_austin_primary_row({'folderrsn':'12345','owner_full_name':v})
                self.assertEqual(r['subjects'],[])

    def test_bad_input_or_missing_record_identity_fails_before_extraction(self):
        for row in ([],{}, {'folderrsn':None},{'folderrsn':True},{'folderrsn':'12345 OR 1=1'}):
            with self.subTest(row=row),self.assertRaises(ValueError):parse_austin_primary_row(row)

