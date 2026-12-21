import unittest
from datetime import date,datetime,timezone
from nashville_storefront import review_pending_storefront

class NashvilleStorefrontContract(unittest.TestCase):
    def row(self, **changes):
        return dict(Per_Ty='CACR',Date_Issued=None,Date_Entered=datetime(2026,12,2,tzinfo=timezone.utc).timestamp()*1000,
                    Permit_Subtype_Description='Retail, Department / Retail Stores',Address='100 Example Pike',
                    Purpose='Interior renovations for a new tenant.',**changes)
    def review(self,row):return review_pending_storefront(row,date(2026,11,7),date(2026,12,7))
    def test_recent_pending_new_retail_is_candidate_without_poc_leak(self):
        row=self.row();row['Purpose']+=' POC: Fixture Person, fixture@example.test.'
        result=self.review(row)
        self.assertEqual(result['supplierSelection'],'UNKNOWN')
        self.assertEqual(result['dateSemantics'],'SOURCE_ENTRY_DAY')
        self.assertNotIn('Fixture',result['publicScope'])
        self.assertNotIn('@',result['publicScope'])
    def test_issued_old_future_no_work_and_medical_are_rejected(self):
        changes=[{'Date_Issued':1},{'Date_Entered':0},{'Date_Entered':datetime(2026,12,8,tzinfo=timezone.utc).timestamp()*1000},
                 {'Purpose':'New tenant interior renovation, no construction.'},
                 {'Purpose':'New restaurant interior renovations. Work currently not proposed.'},
                 {'Permit_Subtype_Description':'Medical Office'},
                 {'Purpose':'Interior renovations for an existing tenant.'}]
        for change in changes:
            with self.subTest(change=change):
                row=self.row();row.update(change);self.assertIsNone(self.review(row))
    def test_hotel_kitchen_is_not_new_storefront_evidence(self):
        row=self.row();row.update(Permit_Subtype_Description='Restaurant (Full Service)',Purpose='Interior renovations for a new restaurant kitchen within a hotel.')
        self.assertIsNone(self.review(row))
    def test_exact_window_boundaries(self):
        for day,accepted in [(date(2026,11,6),False),(date(2026,11,7),True),(date(2026,12,6),True),(date(2026,12,7),False)]:
            row=self.row();row['Date_Entered']=datetime.combine(day,datetime.min.time(),timezone.utc).timestamp()*1000
            self.assertEqual(self.review(row) is not None,accepted)

if __name__=='__main__':unittest.main()
