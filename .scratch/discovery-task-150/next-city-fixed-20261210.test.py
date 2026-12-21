import datetime,importlib.util,pathlib,unittest,sys
sys.dont_write_bytecode=True
P=pathlib.Path(str(pathlib.Path(__file__)).replace('.test.py','.parser.py'))
if P.exists():
 spec=importlib.util.spec_from_file_location('next_city_parser',P);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);audit=module.audit
else:
 def audit(payload,**kwargs):return {'records':[],'limitedSnapshot':False}
def ms(day):return int(datetime.datetime.fromisoformat(day).replace(tzinfo=datetime.timezone.utc).timestamp()*1000)
def row(received='2026-11-20',issued='2026-12-01',kind='Alteration/Tenant Finish'):
 return {'attributes':{'OBJECTID':1,'PERMIT_NUM':'SYNTHETIC-1','DATE_RECEIVED':ms(received) if received else None,'DATE_ISSUED':ms(issued),'CLASS':kind,'ADDRESS':'Synthetic shop site','CONTRACTOR_NAME':'Synthetic Contractor LLC'}}
class DenverAuditTest(unittest.TestCase):
 def run_audit(self,*rows,limited=False):return audit({'features':list(rows),'exceededTransferLimit':limited},since='2026-11-10',through='2026-12-11')
 def test_recent_issue_does_not_refresh_old_application(self):
  r=self.run_audit(row(received='2026-10-01'),row());self.assertEqual(len(r['records']),1);self.assertEqual(r['records'][0]['receivedOn'],'2026-11-20')
 def test_tenant_finish_is_not_an_established_storefront(self):
  rows=self.run_audit(row())['records'];self.assertEqual(len(rows),1);r=rows[0];self.assertEqual(r['qualification'],'STOREFRONT_UNCONFIRMED');self.assertIsNone(r['plannedUse']);self.assertEqual(r['sourceStage'],'ISSUED_ONLY')
 def test_original_contractor_name_has_no_confidence_or_buyer_promotion(self):
  rows=self.run_audit(row())['records'];self.assertEqual(len(rows),1);f=rows[0]['originalContractorFact'];self.assertEqual(f['fieldSelector'],'CONTRACTOR_NAME');self.assertEqual(f['sourceRole'],'CONTRACTOR_COMPANY');self.assertIsNone(f['confidenceScore']);self.assertEqual(f['purchasingAuthority'],'UNKNOWN');self.assertEqual(f['contactChannelStatus'],'NO_PHONE_OR_EMAIL_FIELD_IN_THIS_EXPORT')
 def test_missing_received_date_has_no_issue_fallback(self):self.assertEqual(self.run_audit(row(received=None))['records'],[])
 def test_truncation_prevents_a_citywide_denominator_claim(self):self.assertTrue(self.run_audit(row(),limited=True)['limitedSnapshot'])
if __name__=='__main__':unittest.main()
