import unittest
from datetime import date,datetime,timezone
from slc_source_review import evaluate,FIELDS,ScanError

class SLCFreshnessTests(unittest.TestCase):
 def fixture(self):
  meta=dict(name='Active Building Permits',type='Feature Layer',capabilities='Query,Map',
   fields=[dict(name=k,type=v) for k,v in FIELDS.items()])
  empty=dict(features=[])
  result=dict(features=[dict(attributes=dict(records=100,latest_applied=1743638400000))])
  return meta,empty,result,date(2026,11,14),date(2026,12,14)
 def test_successful_read_with_no_current_rows_is_stale_not_no_city_opportunity(self):
  result=evaluate(*self.fixture())
  self.assertEqual(result['status'],'STALE')
  self.assertIsNone(result['cityOpportunityCount'])
  self.assertEqual(result['latestPublishedAppliedDate'],'2025-04-03')
  self.assertFalse(result['contactFieldsRead'])
 def test_current_dates_remain_unqualified_without_business_and_date_semantics(self):
  args=list(self.fixture())
  args[2]=dict(features=[dict(attributes=dict(records=10,latest_applied=1796688000000))])
  result=evaluate(*args)
  self.assertEqual(result['status'],'NEEDS_APPLICATION_REVIEW')
  self.assertFalse(result['earlyLeadReady'])
  self.assertIsNone(result['cityOpportunityCount'])
 def test_errors_or_incomplete_groups_do_not_turn_into_zero(self):
  for pos,bad in [(0,{}),(1,{'error':{'code':500}}),(1,dict(features=[],exceededTransferLimit=True)),
    (2,dict(features=[])),(2,dict(features=[dict(attributes=dict(records=-1,latest_applied=1))]))]:
   args=list(self.fixture());args[pos]=bad
   with self.assertRaises(ScanError):evaluate(*args)
