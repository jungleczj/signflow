from copy import deepcopy
from hashlib import sha256
from unittest import TestCase
from unittest.mock import patch

from primary_document_runner import run_primary_documents

URL='https://permits.fargond.gov/PrmtView.aspx?ref=ROOT'
BASE=b'<table><tr><td>Project Number</td><td>F-123</td></tr><tr><td>Address</td><td>100 Fictional St Unit 1</td></tr>'
NAME=b'<tr><td>Contact Name</td><td>Fixture Builder</td></tr><tr><td>Contact Type</td><td>GC</td></tr>'
PHONE=b'<tr><td>Contact Phone Number</td><td>2125550140</td></tr>'
EMAIL=b'<tr><td>Contact Email</td><td>builder@example.invalid</td></tr>'
BODY=BASE+NAME+PHONE+b'</table>'


def source(**patch):
    return {'key':'fixture-db-source','version':4,'status':'VERIFIED','permission':'PUBLIC_READ',
        'permissionUrl':'https://permits.fargond.gov/terms',
        'configuration':{'primaryContactRecipe':{'kind':'FARGO_PERMIT','contacts':'EXPLICIT_MAIN_TABLE_FIELDS'}},**patch}


def binding(**patch):
    return {'leadId':1,'leadKey':'FIXTURE:LEAD:1','regionKey':'FIXTURE:REGION',
        'parentRecord':{'id':10,'recordId':'APPLICATION-123'},'renovationRecordId':10,
        'url':URL,'recordNeedle':'F-123','addressNeedle':'100 Fictional St','unitNeedle':'Unit 1',
        'actorKey':'system:fixture-primary-runner',**patch}


def response(body=BODY,**patch):
    return {'status':200,'body':body,'contentType':'text/html; charset=utf-8',
        'observedAt':'2026-12-08T08:00:00Z',**patch}


class Adapters:
    def __init__(self,pages):
        self.pages=pages;self.calls=[];self.captures=[]

    def transport(self,url,**limits):
        self.calls.append((url,limits))
        value=self.pages[url]
        if isinstance(value,Exception):raise value
        return {**value,'url':value.get('url',url)}

    def capture(self,item):
        self.captures.append(deepcopy(item))
        return {'captureCommitted':True,'rawHash':item['rawHash']}

    def run(self,**kwargs):
        return run_primary_documents(source(),binding(),transport=self.transport,capture=self.capture,**kwargs)


class PrimaryDocumentRunnerTest(TestCase):
    def test_original_is_captured_exactly_and_only_missing_email_queues_external_work(self):
        io=Adapters({URL:response()});r=io.run()
        self.assertEqual(r.get('outcome'),'READY_TO_ARCHIVE')
        self.assertEqual(r.get('missingFields'),['email']);self.assertTrue(r['needsExternalLookup'])
        captured=io.captures[0]
        self.assertEqual(captured['body'],BODY);self.assertEqual(captured['status'],200)
        self.assertEqual(captured['rawHash'],'sha256:'+sha256(BODY).hexdigest())
        self.assertEqual(captured['observedAt'],'2026-12-08T08:00:00Z')
        command=r['archiveCommands'][0]
        self.assertEqual(command['parentRecordId'],10)
        self.assertEqual(command['primaryExtraction']['applicationRecordId'],'APPLICATION-123')
        contact=command['primaryExtraction']['contacts'][0]
        self.assertEqual((contact['role'],contact['channel'],contact['contactValue']),('CONTRACTOR','PHONE','2125550140'))
        self.assertEqual(contact['buyerAuthority'],'UNKNOWN');self.assertEqual(contact['reachability'],'UNKNOWN')
        self.assertEqual(contact['url'],URL);self.assertNotIn('score',contact)

    def test_visible_detail_and_contacts_links_are_read_before_deciding_field_absence(self):
        detail=URL.replace('ROOT','DETAIL');contacts=URL.replace('ROOT','CONTACTS')
        body=BASE+b'</table><a href="?ref=DETAIL">Application details</a><a href="?ref=CONTACTS">Contacts</a>'
        io=Adapters({URL:response(body),detail:response(BODY),contacts:response(BASE+NAME+EMAIL+b'</table>')})
        r=io.run()
        self.assertEqual([call[0] for call in io.calls],[URL,detail,contacts])
        self.assertEqual(r.get('surfaceStatus'),'COMPLETE_VISIBLE_SURFACES')
        self.assertFalse(r['needsExternalLookup']);self.assertEqual(r['missingFields'],[])
        values=[c for a in r['archiveCommands'] for c in a['primaryExtraction']['contacts']]
        self.assertEqual([(c['channel'],c['url']) for c in values],[('PHONE',detail),('EMAIL',contacts)])

    def test_unconfigured_contacts_remains_not_run_even_when_detail_has_original_phone(self):
        s=source(configuration={'primaryContactRecipe':{'kind':'FARGO_PERMIT'}})
        io=Adapters({URL:response()})
        r=run_primary_documents(s,binding(),transport=io.transport,capture=io.capture)
        self.assertEqual(r.get('surfaces',{}).get('CONTACTS'),'NOT_RUN')
        self.assertEqual(r['missingFields'],[]);self.assertFalse(r['needsExternalLookup'])
        self.assertEqual(len(r['archiveCommands']),1)

    def test_pdf_attachment_is_captured_but_not_claimed_parsed_or_absent(self):
        pdf='https://permits.fargond.gov/Documents/fixture.pdf'
        io=Adapters({URL:response(BODY+b'<a href="/Documents/fixture.pdf">Attachment</a>'),
            pdf:response(b'%PDF-fixture',contentType='application/pdf')})
        r=io.run()
        self.assertEqual(r.get('surfaceStatus'),'INCOMPLETE');self.assertFalse(r['needsExternalLookup'])
        self.assertEqual(r['missingFields'],[]);self.assertEqual(len(io.captures),2)
        self.assertEqual(r['attempts'][-1]['outcome'],'NOT_RUN')
        self.assertEqual(r['attempts'][-1]['reason'],'UNSUPPORTED_DOCUMENT')
        self.assertEqual(len(r['archiveCommands']),1)

    def test_visible_restricted_original_links_block_false_absence_without_being_requested(self):
        for link in ('/Login?next=record','https://attacker.invalid/attachment.pdf'):
            with self.subTest(link=link):
                body=BASE+b'</table>'+('<a href="%s">Contacts</a>'%link).encode()
                io=Adapters({URL:response(body)});r=io.run()
                self.assertEqual(len(io.calls),1)
                self.assertEqual(r.get('surfaceStatus'),'INCOMPLETE')
                self.assertEqual(r['missingFields'],[]);self.assertFalse(r['needsExternalLookup'])

    def test_unsupported_html_attachment_path_is_captured_without_fabricating_its_evidence_url(self):
        attachment='https://permits.fargond.gov/Documents/fixture.html'
        io=Adapters({URL:response(BODY+b'<a href="/Documents/fixture.html">Attachment</a>'),
            attachment:response(BODY)})
        r=io.run()
        self.assertEqual(r.get('surfaceStatus'),'INCOMPLETE')
        self.assertEqual(r['attempts'][-1]['reason'],'UNSUPPORTED_DOCUMENT')
        self.assertEqual(len(io.captures),2);self.assertEqual(len(r['archiveCommands']),1)
        self.assertFalse(r['needsExternalLookup'])

    def test_http_denial_stops_origin_and_preserves_remaining_work_as_not_run(self):
        first=URL.replace('ROOT','CONTACTS');later=URL.replace('ROOT','LATER')
        body=BODY+b'<a href="?ref=CONTACTS">Contacts</a><a href="?ref=LATER">Details</a>'
        io=Adapters({URL:response(body),first:response(b'denied',status=403)})
        r=io.run()
        self.assertEqual([c[0] for c in io.calls],[URL,first])
        self.assertEqual(r.get('surfaces',{}).get('CONTACTS'),'NOT_ALLOWED')
        self.assertFalse(r['needsExternalLookup']);self.assertEqual(r['missingFields'],[])
        self.assertEqual(r['attempts'][-1]['outcome'],'NOT_RUN')
        self.assertEqual(io.captures[-1]['body'],b'denied')

    def test_same_origin_visible_read_links_only_and_cycles_do_not_repeat_requests(self):
        body=BODY+b'''<a href="?ref=ROOT#contacts">Contacts</a>
            <a href="https://attacker.invalid/x">Details</a><a href="/Login">Contacts</a>
            <a href="/Delete?id=1">Details</a><a hidden href="?ref=HIDDEN">Details</a>
            <a href="http://permits.fargond.gov/plain">Attachment</a>'''
        io=Adapters({URL:response(body)});r=io.run()
        self.assertEqual(len(io.calls),1);self.assertEqual(len(r.get('archiveCommands',[])),1)

    def test_committed_full_fingerprint_skips_archive_commands_but_keeps_missing_field_work(self):
        io=Adapters({URL:response()});first=io.run()
        again=Adapters({URL:response(observedAt='2026-12-09T08:00:00Z')}).run(
            receipt={'fingerprint':first.get('fingerprint'),'archiveCommitted':True})
        self.assertEqual(again.get('outcome'),'UNCHANGED_ARCHIVED')
        self.assertEqual(again['archiveCommands'],[]);self.assertTrue(again['archiveCommitted'])
        self.assertTrue(again['needsExternalLookup']);self.assertEqual(again['missingFields'],['email'])
        pending=Adapters({URL:response()}).run(receipt={'fingerprint':first['fingerprint'],'archiveCommitted':False})
        self.assertEqual(len(pending['archiveCommands']),1)

    def test_changed_body_or_parser_rule_requires_reprocessing(self):
        first=Adapters({URL:response()}).run()
        receipt={'fingerprint':first.get('fingerprint'),'archiveCommitted':True}
        changed=Adapters({URL:response(BODY.replace(b'2125550140',b'2125550141'))}).run(receipt=receipt)
        self.assertEqual(changed.get('outcome'),'READY_TO_ARCHIVE')
        self.assertNotEqual(changed['fingerprint'],first['fingerprint'])
        with patch('primary_backfill.RULE','primary-application-fields-v2'):
            revised=Adapters({URL:response()}).run(receipt=receipt)
        self.assertNotEqual(revised['fingerprint'],first['fingerprint'])
        self.assertEqual(len(revised['archiveCommands']),1)

    def test_global_eight_request_budget_retains_unread_links_and_blocks_fallback(self):
        links=b''.join(('<a href="?ref=R%d">Contacts</a>'%i).encode() for i in range(12))
        pages={URL:response(BODY+links)}
        pages.update({URL.replace('ROOT','R'+str(i)):response(BODY) for i in range(12)})
        io=Adapters(pages);r=io.run()
        self.assertEqual(len(io.calls),8);self.assertEqual(r.get('surfaceStatus'),'INCOMPLETE')
        self.assertFalse(r['needsExternalLookup']);self.assertEqual(r['missingFields'],[])
        self.assertTrue(any(a.get('reason')=='REQUEST_BUDGET' for a in r['attempts']))
        self.assertTrue(all(c[1]['max_bytes']<=1_000_000 and 0<c[1]['timeout_seconds']<=15 and c[1]['follow_redirects'] is False for c in io.calls))

    def test_timeout_is_unavailable_and_never_claims_missing_original_contacts(self):
        io=Adapters({URL:TimeoutError()});r=io.run()
        self.assertEqual((r.get('attempts') or [{}])[0].get('outcome'),'UNAVAILABLE')
        self.assertFalse(r['needsExternalLookup']);self.assertEqual(r['archiveCommands'],[])
        self.assertEqual(io.captures,[])

    def test_transport_not_run_is_not_recorded_as_a_contact_search_with_zero_results(self):
        io=Adapters({URL:{'outcome':'NOT_RUN'}});r=io.run()
        self.assertEqual(r['attempts'][0]['outcome'],'NOT_RUN')
        self.assertEqual(r['missingFields'],[]);self.assertFalse(r['needsExternalLookup'])
        self.assertEqual(io.captures,[]);self.assertEqual(r['archiveCommands'],[])

    def test_total_byte_and_elapsed_time_budgets_are_shared_across_all_links(self):
        links=b''.join(('<a href="?ref=R%d">Contacts</a>'%i).encode() for i in range(7))
        large=BODY+b' '*(700_000-len(BODY))
        pages={URL:response(large+links)}
        pages.update({URL.replace('ROOT','R'+str(i)):response(large) for i in range(7)})
        io=Adapters(pages)
        with self.assertRaisesRegex(ValueError,'PRIMARY_RESPONSE_INVALID_OR_LIMIT'):io.run()
        self.assertEqual(len(io.captures),5)
        io=Adapters({URL:response(BODY+links)});clock={'seconds':0}
        def timed(url,**limits):
            value=io.transport(url,**limits);clock['seconds']=61;return value
        with patch('primary_document_runner.monotonic',side_effect=lambda:clock['seconds']):
            r=run_primary_documents(source(),binding(),transport=timed,capture=io.capture)
        self.assertEqual(len(io.calls),1);self.assertFalse(r['needsExternalLookup'])
        self.assertTrue(any(a.get('reason')=='TIME_BUDGET' for a in r['attempts']))

    def test_captures_must_be_confirmed_before_archive_commands_are_returned(self):
        io=Adapters({URL:response()})
        with self.assertRaisesRegex(ValueError,'PRIMARY_CAPTURE_UNCONFIRMED'):
            run_primary_documents(source(),binding(),transport=io.transport,capture=lambda item:None)

    def test_wrong_record_or_unit_on_linked_page_is_not_bound_to_the_parent(self):
        child=URL.replace('ROOT','DETAIL')
        for bad in (BODY.replace(b'F-123',b'F-999'),BODY.replace(b'Unit 1',b'Unit 2')):
            with self.subTest(body=bad):
                io=Adapters({URL:response(BODY+b'<a href="?ref=DETAIL">Details</a>'),child:response(bad)})
                r=io.run()
                self.assertEqual(r.get('surfaceStatus'),'INCOMPLETE');self.assertFalse(r['needsExternalLookup'])
                self.assertEqual(len(r['archiveCommands']),1);self.assertEqual(len(io.captures),2)

    def test_malformed_response_metadata_and_oversize_body_are_rejected_without_archive(self):
        for patch_value in ({'body':b'x'*1_000_001},{'status':True},
                {'observedAt':'2026-12-08T08:00:00'},{'url':'https://attacker.invalid/redirect'}):
            with self.subTest(keys=list(patch_value)):
                io=Adapters({URL:response(**patch_value)})
                with self.assertRaises(ValueError):io.run()
                self.assertEqual(io.captures,[])

    def test_invalid_binding_recipe_and_denied_source_never_start_transport(self):
        for s,b in ((source(),binding(renovationRecordId=99)),
                (source(configuration={}),binding()),(source(version=True),binding())):
            with self.subTest(source=s,binding=b):
                io=Adapters({URL:response()})
                with self.assertRaises(ValueError):
                    run_primary_documents(s,b,transport=io.transport,capture=io.capture)
                self.assertEqual(io.calls,[])
        io=Adapters({URL:response()})
        r=run_primary_documents(source(permission='NOT_ALLOWED'),binding(),transport=io.transport,capture=io.capture)
        self.assertEqual(r.get('outcome'),'NOT_ALLOWED');self.assertEqual(io.calls,[])

