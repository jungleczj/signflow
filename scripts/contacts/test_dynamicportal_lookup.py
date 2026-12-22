from unittest import TestCase
from dynamicportal_lookup import application_search,application_detail,parse_application_detail,PATH,CONTROL,EVENT

class DynamicPortalLookup(TestCase):
 def test_wichita_uses_published_form_for_one_exact_building_number(self):
  body,_=self.fixture();url='https://mabcdportal.sedgwickcounty.org/Views/CDR/GeneralLookUp.aspx?PID=PUBLIC_ROUTE'
  result=application_search(body,url,'BLD2026-99999',profile='WICHITA')
  self.assertEqual(result['url'],'https://mabcdportal.sedgwickcounty.org/Views/CDR/GeneralLookUp.aspx?tab=0&apID=0')
  self.assertEqual(result['form']['ctl00$'+CONTROL],'BLD2026-99999')
  for wrong in ('BLD2026-*','999999999','PLR2026-99999','PLM2026-99999','BLD2026-99999 OR 1=1'):
   with self.assertRaises(ValueError):application_search(body,url,wrong,profile='WICHITA')
  with self.assertRaises(ValueError):application_search(body,url.replace('mabcdportal.sedgwickcounty.org','other.example'),'BLD2026-99999',profile='WICHITA')
 def test_registered_little_rock_profile_uses_same_observed_readonly_controls(self):
  body,_=self.fixture();url='https://permitpayment.littlerock.gov/ips_PD/Views/CDR/GeneralLookUp.aspx?PID=PUBLIC_ROUTE'
  r=application_search(body,url,'999999999',profile='LITTLE_ROCK')
  self.assertEqual(r['url'],'https://permitpayment.littlerock.gov/ips_PD/Views/CDR/GeneralLookUp.aspx?tab=0&apID=0')
  self.assertEqual(r['form']['ctl00$'+CONTROL],'999999999')
  with self.assertRaises(ValueError):application_search(body,url,'999999999')
 def test_little_rock_does_not_authorize_other_origins_wildcards_or_mutations(self):
  body,_=self.fixture();url='https://permitpayment.littlerock.gov/ips_PD/Views/CDR/GeneralLookUp.aspx'
  for number in ('99999999*','C26-9999','99999999','9999999999','999999999 OR 1=1'):
   with self.assertRaises(ValueError):application_search(body,url,number,profile='LITTLE_ROCK')
  for changed in (url.replace('permitpayment.littlerock.gov','other.example'),url.replace('GeneralLookUp','Submit'),url+'#x'):
   with self.assertRaises(ValueError):application_search(body,changed,'999999999',profile='LITTLE_ROCK')
  with self.assertRaises(ValueError):application_search(body,url,'999999999',profile='UNREGISTERED')
 def test_little_rock_detail_requires_unique_literal_application_anchor(self):
  body,_=self.fixture();url='https://permitpayment.littlerock.gov/ips_PD/Views/CDR/GeneralLookUp.aspx'
  anchor=b'<a href="javascript:__doPostBack(\'ctl00$ctl00$ContentPlaceHolder1$middlecolumn$LookupTC$SearchResultTab$LookupResultsGrid$ctl02$ApplicationNumberLink\',\'\')">999999999</a>'
  r=application_detail(body+anchor,url,'999999999',profile='LITTLE_ROCK')
  self.assertTrue(r['form']['__EVENTTARGET'].endswith('$ApplicationNumberLink'))
  with self.assertRaises(ValueError):application_detail(body+anchor+anchor,url,'999999999',profile='LITTLE_ROCK')
 def fixture(self):
  body=('<form method="post" action="./GeneralLookUp.aspx?tab=0&amp;apID=0">'
   '<input name="__VIEWSTATE" value="TRANSIENT_SYNTHETIC_STATE" type="hidden">'
   '<input name="__EVENTVALIDATION" value="TRANSIENT_SYNTHETIC_EVENT" type="hidden">'
   '<input name="ctl00$'+CONTROL+'" value="">'
   '<a id="ctl00_'+EVENT.replace('$','_')+'" href=\'javascript:WebForm_DoPostBackWithOptions(new WebForm_PostBackOptions("ctl00$'+EVENT+'", "", true))\'>Search</a></form>').encode()
  return body,'https://www.muni.org'+PATH+'?PID=PUBLIC_ROUTE'
 def test_only_exact_official_application_number_action_and_original_state(self):
  body,url=self.fixture();r=application_search(body,url,'C26-9999')
  self.assertEqual(r['url'],'https://www.muni.org'+PATH+'?tab=0&apID=0')
  self.assertEqual(r['form']['ctl00$'+CONTROL],'C26-9999')
  self.assertEqual(r['form']['__VIEWSTATE'],'TRANSIENT_SYNTHETIC_STATE')
  self.assertEqual(r['form']['__EVENTTARGET'],'ctl00$'+EVENT)
 def test_no_guessing_wildcards_person_search_or_cross_domain(self):
  body,url=self.fixture()
  for app in ('C26-*','*','John Doe','C26-9999 OR 1=1',''):
   with self.assertRaises(ValueError):application_search(body,url,app)
  for changed in (url.replace('www.muni.org','other.example.org'),url.replace('GeneralLookUp','Delete'),url+'#x'):
   with self.assertRaises(ValueError):application_search(body,changed,'C26-9999')
 def test_original_controls_required_and_challenges_stop(self):
  body,url=self.fixture()
  for raw in (body.replace(b'__VIEWSTATE',b'other'),body.replace(b'ApplicationNumberSearchButton',b'NoSuchButton'),
   body+b'<div id="captcha">x</div>',body.replace(b'?tab=0&amp;apID=0',b'?tab=1&amp;apID=0')):
   with self.assertRaises(ValueError):application_search(raw,url,'C26-9999')
 def test_detail_only_follows_unique_original_result_anchor(self):
  body,url=self.fixture();anchor=b'<a href="javascript:__doPostBack(\'ctl00$ctl00$ContentPlaceHolder1$middlecolumn$LookupTC$SearchResultTab$LookupResultsGrid$ctl02$ApplicationNumberLink\',\'\')">C26-9999</a>'
  result=body+anchor;r=application_detail(result,url,'C26-9999')
  self.assertTrue(r['form']['__EVENTTARGET'].endswith('$ApplicationNumberLink'))
  for changed in [body+anchor+anchor,body+anchor.replace(b'C26-9999',b'C26-9998'),body+anchor.replace(b'ApplicationNumberLink',b'DeleteLink')]:
   with self.assertRaises(ValueError):application_detail(changed,url,'C26-9999')
 def test_literal_detail_keeps_issue_date_and_contacts_separate_from_application(self):
  prefix='ctl00_ctl00_ContentPlaceHolder1_middlecolumn_ApplicationDetailControl1_TabContainer1_ApplicationDetailTab_'
  fields=dict(LabelProjectName='Fixture Shop',LabelApplicationType='Commercial Building App',LabelApplicationNumber='C26-9999',
    LabelSiteLocation='100 Fictional St',LabelIssueDate='11/12/2026',LabelDescriptionOfWork='Fixture interior alteration',
    LabelMilestone='Complete',LabelLegalOccupancy='',LabelDeclaredValue='0')
  raw=''.join('<span id="'+prefix+k+'">'+v+'</span>' for k,v in fields.items()).encode()
  r=parse_application_detail(raw,'https://www.muni.org'+PATH,'C26-9999')
  self.assertEqual(r['issuedDateText'],'11/12/2026');self.assertIsNone(r['applicationDate'])
  self.assertEqual(r['originalContacts'],[]);self.assertEqual(r['contactsTab'],'NOT_RUN')
  self.assertFalse(r['confidenceCalculated'])
  with self.assertRaises(ValueError):parse_application_detail(raw,'https://www.muni.org'+PATH,'C26-9998')
 def test_little_rock_detail_profile_allows_unpublished_name_and_issue_date(self):
  prefix='ctl00_ctl00_ContentPlaceHolder1_middlecolumn_ApplicationDetailControl1_TabContainer1_ApplicationDetailTab_'
  fields=dict(LabelApplicationType='Commercial Building App',LabelApplicationNumber='999999999',
    LabelSiteLocation='100 Fictional St LITTLE ROCK AR 00000',LabelDescriptionOfWork='Fixture interior alteration',
    LabelMilestone='REVIEW',LabelLegalOccupancy='',LabelDeclaredValue='0')
  raw=''.join('<span id="'+prefix+k+'">'+v+'</span>' for k,v in fields.items()).encode()
  url='https://permitpayment.littlerock.gov/ips_PD/Views/CDR/GeneralLookUp.aspx'
  r=parse_application_detail(raw,url,'999999999',profile='LITTLE_ROCK')
  self.assertIsNone(r['projectName'])
  self.assertIsNone(r['issuedDateText'])
  self.assertEqual(r['status'],'REVIEW')
  self.assertIsNone(r['applicationDate'])
  for changed in (url.replace('permitpayment.littlerock.gov','other.example'),url+'#other'):
   with self.assertRaises(ValueError):parse_application_detail(raw,changed,'999999999',profile='LITTLE_ROCK')
  with self.assertRaises(ValueError):parse_application_detail(raw,url,'999999998',profile='LITTLE_ROCK')
