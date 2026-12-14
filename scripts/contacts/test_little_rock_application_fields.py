"""Synthetic original-field tests; no real names, phone, address or permit IDs."""
from datetime import date
import unittest
from little_rock_application_fields import (review_application,review_storefront_application,review_cohort,
 application_day,stable_id,FIELD_MAP,DATE_SEMANTICS)
SINCE=date(2026,11,15);THROUGH=date(2026,12,15)
def row(**changes):
 value=dict(PermitNumber='000000001',OBJECTID=1,AppDate='2026-12-04T21:04:26',
  PermitIssueDate=None,LastModifiedDate='2026-12-14T23:59:59',PermitStatus='Open',
  ProjectDesc='Interior tenant improvements for a new restaurant.',WorkClass='ALT',
  WorkClassMapped='ALTERATION',PermitType='BLD',PermitDesc='BUILDING PERMIT',BldUseDesc='COMMERCIAL',
  PropertyAddress='Fictional site for unit test',PropertyCity='Little Rock',PropertyState='AR',PropertyZip='00000',
  Latitude=34.0,Longitude=-92.0)
 value.update(changes);return value
class LittleRockOriginalFields(unittest.TestCase):
 def test_source_appdate_is_nominal_and_issue_or_refresh_never_substitute(self):
  value=review_application(row(),SINCE,THROUGH)
  self.assertEqual(value['appliedOn'],'2026-12-04');self.assertEqual(value['dateSemantics'],DATE_SEMANTICS)
  self.assertEqual(value['status'],'QUALIFIED_CANDIDATE');self.assertEqual(value['fieldSelectors']['applicationTimestamp'],'$.AppDate')
  for stamp in [None,'','2026-02-30T01:00:00','2026-12-04T21:04:26Z','2026-12-04T21:04:26-06:00',1796500000000]:
   r=review_application(row(AppDate=stamp,PermitIssueDate='2026-12-04T00:00:00'),SINCE,THROUGH)
   self.assertIsNone(r['candidate']);self.assertEqual(r['status'],'NEEDS_REVIEW')
  self.assertEqual(review_application(row(AppDate='2026-10-01T00:00:00'),SINCE,THROUGH)['reason'],'APPLICATION_OUTSIDE_WINDOW')
 def test_explicit_shop_tenant_and_conversion_share_existing_scope_rules(self):
  for scope in ['Interior tenant improvements for a new restaurant.',
   'Interior conversion of office to new retail shop.',
   'Interior build-out for a new tenant coffee shop.',
   'Remodel existing retail store including replacement of storefront.',
   'Interior renovation for new bakery.']:
   with self.subTest(scope=scope):
    result=review_application(row(ProjectDesc=scope),SINCE,THROUGH)
    self.assertEqual(result['status'],'QUALIFIED_CANDIDATE')
    self.assertEqual(result['signageNeed'],'UNKNOWN');self.assertEqual(result['buyerAuthority'],'UNKNOWN')
    self.assertFalse(result['scoreCalculated']);self.assertIsNotNone(review_storefront_application(row(ProjectDesc=scope),SINCE,THROUGH))
 def test_existing_renovation_unknown_use_and_unverified_status_remain_review(self):
  for change in [dict(ProjectDesc='Renovation of existing retail store with new finishes.'),
   dict(ProjectDesc='Restroom alterations for an existing cafe.'),dict(ProjectDesc='Interior commercial tenant improvements.'),
   dict(ProjectDesc='Convert existing space into a commercial venue.'),dict(PermitStatus='Unknown'),
   dict(BldUseDesc='BUSINESS'),dict(PropertyAddress=''),dict(WorkClass='REP')]:
   self.assertEqual(review_application(row(**change),SINCE,THROUGH)['status'],'NEEDS_REVIEW')
 def test_residential_trades_repairs_office_and_unidentified_shell_excluded(self):
  for change in [dict(BldUseDesc='SINGLE FAMILY/DUPLEX'),dict(PermitType='ELE'),dict(WorkClass='REP',ProjectDesc='Exterior wall repairs.'),
   dict(ProjectDesc='Repair existing restaurant restroom fixtures only.'),
   dict(ProjectDesc='Convert retail store into an office. Interior renovation.'),
   dict(ProjectDesc='Whitebox shell tenant improvements without identified use.'),
   dict(ProjectDesc='Interior office tenant improvements.'),
   dict(ProjectDesc='New HVAC equipment at existing restaurant.'),dict(PermitStatus='Closed')]:
   with self.subTest(change=change):self.assertEqual(review_application(row(**change),SINCE,THROUGH)['status'],'EXCLUDED')
 def test_negation_and_no_new_storefront_do_not_create_candidate(self):
  for scope in ['No conversion to a restaurant; interior repairs.',
    'Interior remodel of cafe. No new storefront.', 'Existing restaurant converted into a warehouse.']:
   self.assertIsNone(review_storefront_application(row(ProjectDesc=scope),SINCE,THROUGH))
 def test_permitnumber_is_stable_not_gis_objectid(self):
  self.assertEqual(stable_id(row()),stable_id(row(OBJECTID=999)))
  self.assertNotEqual(stable_id(row()),stable_id(row(PermitNumber='000000002')))
  for bad in [1,'123','000000001;','']:
   self.assertEqual(review_application(row(PermitNumber=bad),SINCE,THROUGH)['status'],'NEEDS_REVIEW')
  self.assertEqual(FIELD_MAP['sourceRowId'],'OBJECTID')
 def test_same_permit_identical_originals_fold_except_objectid(self):
  result=review_cohort([row(),row(OBJECTID=2),row(OBJECTID=3)],SINCE,THROUGH)
  self.assertEqual(len(result),1);self.assertEqual(result[0]['duplicateCount'],2)
  self.assertEqual(result[0]['sourceRowIds'],[1,2,3]);self.assertEqual(len(result[0]['originalRowHashes']),3)
  self.assertEqual(result[0]['status'],'QUALIFIED_CANDIDATE')
 def test_any_same_number_original_field_conflict_is_not_silently_folded(self):
  for change in [dict(PropertyAddress='Another fictional site'),dict(AppDate='2026-12-05T10:00:00'),
    dict(ProjectDesc='Different work scope'),dict(Longitude=-93.0),dict(NewOriginalColumn='unmapped value')]:
   result=review_cohort([row(),row(OBJECTID=2,**change)],SINCE,THROUGH)
   self.assertEqual(len(result),1);self.assertEqual(result[0]['status'],'NEEDS_REVIEW')
   self.assertEqual(result[0]['reason'],'SAME_PERMIT_ORIGINAL_FIELD_CONFLICT');self.assertIsNone(result[0]['candidate'])
 def test_half_open_window_includes_source_times_without_timezone_shift(self):
  self.assertEqual(application_day('2026-12-04T23:59:59.999'),date(2026,12,4))
  self.assertIsNotNone(review_storefront_application(row(AppDate='2026-11-15T00:00:00'),SINCE,THROUGH))
  self.assertIsNone(review_storefront_application(row(AppDate='2026-12-15T00:00:00'),SINCE,THROUGH))
 def test_only_literal_contractor_fields_create_original_subject_without_confidence(self):
  r=review_application(row(Contractor='Fictional Contractor',ContractorTrade='General',LICENSENUMBER='TEST-ONLY'),SINCE,THROUGH)
  self.assertEqual(len(r['originalSubjects']),1);s=r['originalSubjects'][0]
  self.assertEqual(s['role'],'CONTRACTOR');self.assertEqual(s['name'],'Fictional Contractor')
  self.assertEqual(s['trade'],'General');self.assertEqual(s['license'],'TEST-ONLY')
  self.assertEqual(s['fieldSelectors']['name'],'$.Contractor');self.assertFalse(s['confidenceCalculated'])
  self.assertIsNone(s['phone']);self.assertIsNone(s['email']);self.assertEqual(s['buyerAuthority'],'UNKNOWN')
  self.assertEqual(review_application(row(),SINCE,THROUGH)['originalSubjects'],[])
  self.assertEqual(review_application(row(ProjectDesc='Interior fit-out for new restaurant Fictional Brand'),SINCE,THROUGH)['originalSubjects'],[])
 def test_conflicting_contractors_all_retained_with_exact_original_row_provenance(self):
  first=row(Contractor='Fictional Contractor A',ContractorTrade='General',LICENSENUMBER='TEST-A')
  second=row(OBJECTID=2,Contractor='Fictional Contractor B',ContractorTrade='Electrical',LICENSENUMBER='TEST-B')
  result=review_cohort([first,second],SINCE,THROUGH)[0]
  self.assertEqual(result['status'],'NEEDS_REVIEW');self.assertIsNone(result['candidate'])
  subjects=result['originalSubjects'];self.assertEqual(len(subjects),2)
  self.assertEqual([s['name'] for s in subjects],['Fictional Contractor A','Fictional Contractor B'])
  for i,s in enumerate(subjects):
   self.assertEqual(s['role'],'CONTRACTOR');self.assertEqual(s['sourceRowIds'],[i+1])
   self.assertEqual(s['rowHashes'],[result['originalRowHashes'][i]])
   self.assertFalse(s['confidenceCalculated']);self.assertEqual(s['buyerAuthority'],'UNKNOWN')
 def test_repeated_subject_is_one_with_all_original_row_bindings(self):
  first=row(Contractor='Fictional Contractor A',ContractorTrade='General',LICENSENUMBER='TEST-A')
  result=review_cohort([first,dict(first,OBJECTID=2),first],SINCE,THROUGH)[0]
  self.assertEqual(len(result['originalSubjects']),1);s=result['originalSubjects'][0]
  self.assertEqual(s['sourceRowIds'],[1,2]);self.assertEqual(s['rowHashes'],result['originalRowHashes'][:2])
 def test_subject_comparison_keeps_literal_case_space_and_nameless_role_values(self):
  originals=[row(OBJECTID=i+1,Contractor=name,ContractorTrade='General',LICENSENUMBER='TEST-A')
    for i,name in enumerate(['Fictional Contractor','fictional contractor',' Fictional Contractor ',None])]
  result=review_cohort(originals,SINCE,THROUGH)[0]
  self.assertEqual(len(result['originalSubjects']),4)
  self.assertEqual([s['name'] for s in result['originalSubjects']],['Fictional Contractor','fictional contractor',' Fictional Contractor ',None])
  nameless=result['originalSubjects'][-1]
  self.assertEqual(nameless['license'],'TEST-A');self.assertEqual(nameless['trade'],'General')
  self.assertNotIn('name',nameless['fieldSelectors']);self.assertEqual(nameless['role'],'CONTRACTOR')
  self.assertEqual(nameless['sourceRowIds'],[4]);self.assertEqual(nameless['buyerAuthority'],'UNKNOWN')
