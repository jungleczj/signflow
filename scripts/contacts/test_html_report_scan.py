"""Published complete-table sources; all source facts here are synthetic."""
from datetime import date
from copy import deepcopy
import unittest
from fixed_source_scan import scan_source, ScanError
from html_report_scan import parse_report

HEADERS=['Project','Address','Filed','Type','Description','Inspections','Planning','Engineering','Health','Fire']

def document(rows, headers=HEADERS):
    import html
    return ('<html><table><thead><tr>'+''.join('<th>'+html.escape(h)+'</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+html.escape(v).replace('\n','<br>')+'</td>' for v in r)+'</tr>' for r in rows)+'</tbody></table></html>').encode()

def row(**patch):
    r={'Project':'2611-0001-REN','Address':'100 Example St','Filed':'11/20/26','Type':'Remodel / Repair','Description':'Synthetic new restaurant tenant interior build-out.','Inspections':'Pending','Planning':'N/A','Engineering':'N/A','Health':'Pending','Fire':'Pending',**patch}
    return [r[k] for k in HEADERS]

def source():
    return {'key':'fixture-report','version':2,'kind':'APPLICATION','status':'VERIFIED','permission':'PUBLIC_READ','endpoint':'https://permits.example.gov/Dashboard.aspx?report=publicCommercial',
            'configuration':{'scanRecipe':{'version':1,'platform':'HTML_TABLE','stream':'APPLICATIONS','idField':'Project','dateField':'Filed','idMode':'TEXT','dateMode':'US_DATE_ONLY','select':HEADERS,'tableIndex':0,'reportScope':'CURRENT_OPEN_APPLICATIONS'}}}

class HtmlReportContract(unittest.TestCase):
    def test_nested_text_newlines_and_html_entities_preserve_source_cells(self):
        rows=parse_report(document([row(Description='Synthetic coffee\nfit-out & retail')]),HEADERS,table_index=0)
        self.assertEqual(rows[0]['Description'],'Synthetic coffee\nfit-out & retail')

    def test_changed_headers_partial_rows_and_duplicate_ids_fail_closed(self):
        for body in [document([row()],HEADERS[::-1]),document([row()[:-1]]),document([row(),row()])]:
            with self.subTest(body=len(body)),self.assertRaises(ScanError):parse_report(body,HEADERS,table_index=0)

    def test_no_silent_page_one_success_or_source_size_expansion(self):
        for body in [document([row()]).replace(b'</html>',b'<a href="javascript:__doPostBack(\'grid\',\'Page$Next\')">Next</a></html>'),document([row(),row(Project='2611-0002-REN')])]:
            with self.assertRaises(ScanError):parse_report(body,HEADERS,table_index=0,max_rows=1)

    def test_full_report_is_saved_before_parse_and_filtered_by_filing_date(self):
        body=document([row(),row(Project='1909-0002-REN',Filed='09/20/19')]);events=[]
        def read(url):events.append(('read',url));return {'status':200,'body':body,'observedAt':'2026-12-08T00:00:00Z'}
        result=scan_source(source(),region_key='US:XX:CITY:FIXTURE',since=date(2026,11,9),through=date(2026,12,9),mode='REVIEW',read=read,capture=lambda value:events.append(('capture',value['body'])))
        self.assertEqual(events[0][1],source()['endpoint']);self.assertEqual(events[1],('capture',body))
        self.assertEqual(result['recordCount'],1);self.assertEqual(result['reportRecordCount'],2)
        self.assertTrue(result['allPagesComplete']);self.assertFalse(result['archiveCommitted'])
        self.assertEqual(result['coverageScope'],'CURRENT_OPEN_APPLICATIONS')

    def test_bad_date_in_old_record_cannot_be_hidden_by_date_filter(self):
        body=document([row(Filed='not-a-date')]);saved=[]
        with self.assertRaisesRegex(ScanError,'SOURCE_SCHEMA_DRIFT'):
            scan_source(source(),region_key='US:XX',since=date(2026,11,9),through=date(2026,12,9),mode='REVIEW',read=lambda _: {'status':200,'body':body,'observedAt':'2026-12-08T00:00:00Z'},capture=saved.append)
        self.assertEqual(len(saved),1)

    def test_review_mode_is_explicit_and_query_endpoint_remains_https(self):
        kwargs={'region_key':'US:XX','since':date(2026,11,9),'through':date(2026,12,9),'read':lambda _:self.fail('no network'),'capture':lambda _:None}
        with self.assertRaisesRegex(ScanError,'SOURCE_NOT_ACTIVE'):scan_source(source(),**kwargs)
        invalid={**source(),'endpoint':'http://127.0.0.1/private?report=public'}
        with self.assertRaises(ScanError):scan_source(invalid,mode='REVIEW',**kwargs)

if __name__=='__main__':unittest.main()
