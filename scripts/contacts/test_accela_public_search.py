from copy import deepcopy
from datetime import date
from hashlib import sha256
import unittest
from test_accela_public_fields import HTML
try:
    from accela_public_search import read_public_search
except ImportError:
    def read_public_search(*args,**kwargs):return {'outcome':'UNIMPLEMENTED'}
ORIGIN='https://aca.example.gov';SEARCH=ORIGIN+'/OMAHA/Cap/CapHome.aspx?module=Permits&TabName=Permits';WELCOME=ORIGIN+'/OMAHA/Welcome.aspx'
DETAIL=ORIGIN+'/OMAHA/Cap/CapDetail.aspx?capID1=OBSERVED&Module=Permits'
RESULT=HTML.replace('</body>', '''<p>45 Record results matching your search results</p><table id="ctl00_PlaceHolderMain_dgvPermitList_gdvPermitList"><tr><th>Date</th><th>Permit Number</th><th>Permit Type</th><th>Address</th><th>Status</th><th>Description</th></tr><tr><td>12/07/2026</td><td><a href="/OMAHA/Cap/CapDetail.aspx?capID1=OBSERVED&amp;Module=Permits">SYNTHETIC-1</a></td><td>Remodel of Existing Spaces</td><td>Synthetic shop site</td><td>Pending</td><td>Retail storefront fitout</td></tr></table></body>''')
def source():
    return {'id':62,'key':'fixture-accela','version':1,'url':WELCOME,'status':'VERIFIED','permission':'REVIEW_REQUIRED','configuration':{'accelaPublicSearchRecipe':{'version':1,'searchUrl':SEARCH,'typeLabel':'Remodel of Existing Spaces','requestLimit':8}}}
def response(url,html,status=200):return {'url':url,'body':html.encode(),'status':status,'observedAt':'2026-12-10T08:00:00Z'}
def pages(detail=False):
    data=[response(ORIGIN+'/robots.txt','Not found',404),response(WELCOME,"<script>var links=[['URL','/OMAHA/Cap/CapHome.aspx?module=Permits&TabName=Permits']];</script>"),response(SEARCH,HTML),response(SEARCH,RESULT)]
    if detail:data.append(response(DETAIL,'Access denied',403))
    return data
class AccelaPublicSearchTests(unittest.TestCase):
    def run_read(self,source_value=None,answers=None,**extra):
        answers=pages() if answers is None else answers;calls=[];captures=[]
        def transport(method,url,**kwargs):calls.append({'method':method,'url':url,**kwargs});return answers.pop(0)
        def capture(item):captures.append(item);return {'redactedHash':item['redactedHash'],'captureCommitted':True}
        r=read_public_search(source_value or source(),since=date(2026,11,11),through=date(2026,12,11),transport=transport,capture=capture,readonly_post_authorized=True,**extra)
        return r,calls,captures
    def test_exact_observed_search_runs_once_and_keeps_pagination_partial(self):
        r,calls,_=self.run_read();self.assertEqual(r['outcome'],'PARTIAL_RESULTS');self.assertEqual(r['totalMatches'],45);self.assertEqual(r['recordsRead'],1)
        posts=[x for x in calls if x['method']=='POST'];self.assertEqual(len(posts),1);self.assertEqual(posts[0]['url'],SEARCH)
        self.assertEqual(posts[0]['form']['ctl00$PlaceHolderMain$generalSearchForm$txtGSStartDate'],'11/11/2026')
        self.assertIsNone(r['records'][0]['applicationDate']);self.assertFalse(r['records'][0]['qualifiedStorefront'])
    def test_opaque_state_is_carried_in_memory_but_only_redacted_capture_is_persisted(self):
        r,calls,captures=self.run_read();post=next(x for x in calls if x['method']=='POST')
        self.assertEqual(post['form']['__VIEWSTATE'],'SYNTHETIC_OPAQUE_STATE')
        for item in captures:
            self.assertNotIn(b'SYNTHETIC_OPAQUE_STATE',item['redactedBody']);self.assertNotIn(b'SYNTHETIC_NONCE',item['redactedBody'])
            self.assertEqual(item['redactedHash'],'sha256:'+sha256(item['redactedBody']).hexdigest());self.assertFalse(item['originalBytesPersisted'])
        self.assertNotIn('SYNTHETIC_OPAQUE_STATE',str(r));self.assertFalse(r['rawProofReady'])
    def test_real_detail_403_stops_without_contacts_or_other_method_attempts(self):
        r,calls,_=self.run_read(answers=pages(True),detail_record_id='SYNTHETIC-1')
        self.assertEqual(r['outcome'],'STOPPED');self.assertEqual(r['reason'],'HTTP_403');self.assertEqual(len(calls),5)
        self.assertEqual(r['detail']['contacts'],'NOT_RUN_ACCESS_DENIED')
    def test_captcha_form_stops_before_post(self):
        answers=pages();answers[2]=response(SEARCH,HTML.replace('<body>','<body><div class="g-recaptcha">Verify you are human</div>'))
        r,calls,_=self.run_read(answers=answers);self.assertEqual(r['outcome'],'STOPPED');self.assertFalse(any(x['method']=='POST'for x in calls))
    def test_unobserved_recipe_url_is_not_fetched_or_guessed(self):
        s=source();s['configuration']['accelaPublicSearchRecipe']['searchUrl']=ORIGIN+'/OMAHA/InternalAPI'
        r,calls,_=self.run_read(s);self.assertEqual(r['reason'],'RECIPE_SEARCH_URL_NOT_OBSERVED');self.assertEqual(len(calls),2)
    def test_previous_origin_denial_prevents_any_new_request(self):
        r,calls,_=self.run_read(access_evidence={'origins':[{'origin':ORIGIN,'status':403}]})
        self.assertEqual(r['outcome'],'NOT_RUN');self.assertEqual(calls,[])
    def test_no_authorized_search_post_means_no_network(self):
        calls=[]
        r=read_public_search(source(),since=date(2026,11,11),through=date(2026,12,11),transport=lambda *a,**k:calls.append(a),capture=lambda x:None)
        self.assertEqual(r['outcome'],'NOT_RUN');self.assertEqual(calls,[])
    def test_capture_receipt_must_match_stored_redacted_bytes(self):
        data=pages()
        with self.assertRaisesRegex(ValueError,'REDACTED_CAPTURE_UNCONFIRMED'):
            read_public_search(source(),since=date(2026,11,11),through=date(2026,12,11),transport=lambda m,u,**k:data.pop(0),capture=lambda x:{'captureCommitted':True,'redactedHash':'bad'},readonly_post_authorized=True)
if __name__=='__main__':unittest.main()
