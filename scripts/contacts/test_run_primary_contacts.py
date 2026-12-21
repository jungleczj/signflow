"""Control only external HTTP/DNS; exercise the CLI's real parser/captures."""
from contextlib import redirect_stdout
from io import StringIO
import json
import os
from pathlib import Path
import socket
import ssl
import tempfile
import unittest
from urllib.error import URLError
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from run_primary_contacts import main, run_manifest

URL='https://permits.fargond.gov/PrmtView.aspx?ref=FIXTURE'
ROBOTS='https://permits.fargond.gov/robots.txt'
BODY=b'<table><tr><td>Project Number</td><td>F-123</td></tr><tr><td>Address</td><td>100 Fictional St Unit 1</td></tr><tr><td>Contact Type</td><td>GC</td></tr><tr><td>Contact Name</td><td>Fixture Builder</td></tr><tr><td>Contact Phone Number</td><td>2125550140</td></tr></table>'


def manifest():
    return {'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
            'registry':{'sources':[{'id':339,'key':'fixture-db-source','version':2,'status':'VERIFIED',
                'permission':'PUBLIC_READ','permissionUrl':'https://permits.fargond.gov/terms',
                'configuration':{'primaryContactRecipe':{'kind':'FARGO_PERMIT','contacts':'EXPLICIT_MAIN_TABLE_FIELDS'}}}]},
            'binding':{'sourceId':339,'sourceVersion':2,'leadId':1,'leadKey':'FIXTURE:LEAD','regionKey':'FIXTURE:REGION',
                'renovationRecordId':10,'parentRecord':{'id':10,'recordId':'APPLICATION-123'},'url':URL,
                'recordNeedle':'F-123','addressNeedle':'100 Fictional St','unitNeedle':'Unit 1','actorKey':'system:fixture'}}


class Response:
    def __init__(self, body=BODY, status=200, content_type='text/html'):
        self.body=body; self.status=status; self.code=status; self.headers={'Content-Type':content_type}
    def __enter__(self): return self
    def __exit__(self,*args): return None
    def read(self,limit): return self.body[:limit]


class HTTP:
    def __init__(self,pages=None):
        self.pages=pages or {ROBOTS:Response(b'User-agent: *\nDisallow:\n',content_type='text/plain'),URL:Response()}
        self.calls=[]
    def open(self,request,timeout):
        self.calls.append((request.full_url,timeout)); value=self.pages[request.full_url]
        if isinstance(value,Exception): raise value
        return value


class RunPrimaryContactsTest(unittest.TestCase):
    def test_explicitly_missing_parent_site_cannot_read_without_original_byte_proof(self):
        from run_primary_contacts import run_manifest
        data=manifest();data['binding']['parentRecord']['address']=None
        with tempfile.TemporaryDirectory() as directory, patch('run_primary_contacts.PublicOriginalTransport') as reader:
            with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_PARENT_SITE'):
                run_manifest(data,Path(directory)/'must-not-read')
            reader.assert_not_called()

    def test_malformed_original_site_proof_is_rejected_before_network(self):
        from run_primary_contacts import run_manifest
        data=manifest();data['binding']['originalSiteProof']={'verified':True}
        data['binding']['parentRecord'].update(address=None,unit=None)
        with tempfile.TemporaryDirectory() as directory, patch('run_primary_contacts.PublicOriginalTransport') as reader:
            with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_ORIGINAL_SITE_PROOF'):
                run_manifest(data,Path(directory)/'must-not-read')
            reader.assert_not_called()

    def test_full_parent_metadata_may_not_hide_missing_address_key(self):
        from run_primary_contacts import run_manifest
        for missing in ('address','unit'):
            data=manifest();p=data['binding']['parentRecord'];p.update(sourceId=339,sourceVersion=2,rawHash='sha256:'+'a'*64,address=None,unit=None)
            del p[missing]
            with tempfile.TemporaryDirectory() as directory, patch('run_primary_contacts.PublicOriginalTransport') as reader:
                with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_PARENT_SITE_FIELDS_REQUIRED'):
                    run_manifest(data,Path(directory)/'must-not-read')
                reader.assert_not_called()
    def test_same_primary_command_automatically_consumes_registered_fixed_source(self):
        from test_primary_external_research import registry,site,Reader
        data=manifest();fixed=registry()
        data['registry'].update({k:fixed[k] for k in ('regions','routes')})
        data['registry']['sources']+=fixed['sources'];data['site']=site()
        data['binding'].update(regionKey='US:XX:CITY:FIXTURE',addressNeedle='100 Example St',unitNeedle='Unit 2')
        body=BODY.replace(b'100 Fictional St Unit 1',b'100 Example St Unit 2')
        http=HTTP({ROBOTS:Response(b'none',404),URL:Response(body)})
        with patch('primary_external_research.DirectoryReader',Reader):
            result,directory,_=self.run_controlled(data,http)
        research=result['fixedExternalResearch']
        self.assertEqual(research['readerCalls'],2);self.assertEqual(research['searchOutcome'],'FOUND')
        self.assertEqual(research['suppressionContext'],'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE')
        self.assertEqual(research['qualifiedContacts'],0);self.assertEqual(research['candidates'][0]['suppressionStatus'],'UNASSESSED')
        original_metadata=json.loads((directory/result['archiveCommands'][0]['captureReceipt']['metadataFile']).read_text())
        self.assertEqual(original_metadata['sourceId'],339)
        captures=list((directory/'external').glob('capture-*.json'))
        self.assertEqual(len(captures),2)
        for path in captures:
            metadata=json.loads(path.read_text())
            self.assertEqual(metadata['sourceId'],10);self.assertEqual(metadata['sourceVersion'],2)
            self.assertEqual(metadata['parentRecordId'],10)
            projection=(directory/'external'/metadata['rawFile']).read_bytes()
            self.assertEqual(metadata['rawHash'],'sha256:'+__import__('hashlib').sha256(projection).hexdigest())
            self.assertTrue(json.loads(projection)['notHttpOrParquetBytes'])
        self.assertEqual(os.stat(directory/'external').st_mode&0o777,0o700)
        self.assertTrue(all(os.stat(p).st_mode&0o777==0o600 for p in (directory/'external').iterdir()))
        self.assertFalse(result['aiFallbackAllowed']);self.assertEqual(result['cloudWrites'],0)

    def test_missing_site_does_not_guess_geometry_or_read_directory(self):
        with patch('primary_external_research.DirectoryReader') as reader:
            result,directory,_=self.run_controlled()
        self.assertEqual(result['fixedExternalResearch']['outcome'],'NOT_RUN')
        self.assertFalse((directory/'external').exists());reader.assert_not_called()

    def test_independent_reader_failure_preserves_original_capture_and_archive_command(self):
        from test_primary_external_research import registry,site,Reader
        class Failed(Reader):
            def load_identities(self):raise OSError('private-value@example.invalid')
        data=manifest();fixed=registry()
        data['registry'].update({k:fixed[k] for k in ('regions','routes')})
        data['registry']['sources']+=fixed['sources'];data['site']=site()
        data['binding'].update(regionKey='US:XX:CITY:FIXTURE',addressNeedle='100 Example St',unitNeedle='Unit 2')
        http=HTTP({ROBOTS:Response(b'none',404),URL:Response(BODY.replace(b'100 Fictional St Unit 1',b'100 Example St Unit 2'))})
        with patch('primary_external_research.DirectoryReader',Failed):
            result,directory,_=self.run_controlled(data,http)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE');self.assertEqual(len(result['archiveCommands']),1)
        self.assertEqual(result['fixedExternalResearch']['searchOutcome'],'UNAVAILABLE')
        self.assertNotIn('private-value',json.dumps(result))

    def test_cli_reports_failed_automatic_research_as_partial_with_nonzero_exit(self):
        from test_primary_external_research import registry,site,Reader
        class Failed(Reader):
            def load_identities(self):raise OSError('private-value@example.invalid')
        data=manifest();fixed=registry()
        data['registry'].update({k:fixed[k] for k in ('regions','routes')})
        data['registry']['sources']+=fixed['sources'];data['site']=site()
        data['binding'].update(regionKey='US:XX:CITY:FIXTURE',addressNeedle='100 Example St',unitNeedle='Unit 2')
        http=HTTP({ROBOTS:Response(b'none',404),URL:Response(BODY.replace(b'100 Fictional St Unit 1',b'100 Example St Unit 2'))})
        with tempfile.TemporaryDirectory() as temp:
            temp=Path(temp);(temp/'input.json').write_text(json.dumps(data));out=StringIO()
            with patch('primary_external_research.DirectoryReader',Failed),patch('urllib.request.build_opener',return_value=http),\
                 patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('8.8.8.8',443))]),redirect_stdout(out):
                with self.assertRaises(SystemExit) as stopped:
                    main(['--manifest',str(temp/'input.json'),'--raw-directory',str(temp/'run')])
            self.assertEqual(stopped.exception.code,2)
            report=json.loads(out.getvalue())
            self.assertEqual(report['fixedResearch']['searchOutcome'],'UNAVAILABLE')
            self.assertNotIn('private-value',out.getvalue());self.assertEqual(report['archiveCommandCount'],1)

    def run_controlled(self, data=None, http=None, receipt=None):
        temp=tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        directory=Path(temp.name)/'private-run'; http=http or HTTP()
        with patch('urllib.request.build_opener',return_value=http), patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('8.8.8.8',443))]):
            result=run_manifest(data or manifest(),directory,receipt=receipt)
        return result,directory,http

    def test_real_runner_extracts_after_robots_and_fsynced_private_capture(self):
        result,directory,http=self.run_controlled()
        self.assertEqual([u for u,_ in http.calls],[ROBOTS,URL])
        self.assertEqual(result['transportRequests'],2); self.assertEqual(result['originalContactCount'],1)
        command=result['archiveCommands'][0]
        self.assertEqual(command['primaryExtraction']['contacts'][0]['role'],'CONTRACTOR')
        self.assertTrue(command['captureReceipt']['captureCommitted'])
        self.assertEqual(os.stat(directory).st_mode&0o777,0o700)
        self.assertTrue(all(os.stat(p).st_mode&0o777==0o600 for p in directory.iterdir()))
        self.assertEqual((directory/command['captureReceipt']['rawFile']).read_bytes(),BODY)

    def test_denial_redirect_robots_and_login_never_produce_archive_commands(self):
        for robots,detail,expected in ((Response(b'User-agent: *\nDisallow: /\n',content_type='text/plain'),Response(),'NOT_ALLOWED'),
            (Response(b'redirect',302),Response(),'UNAVAILABLE'),
            (Response(b'ok',404),Response(b'forbidden',403),'NOT_ALLOWED'),
            (Response(b'ok',404),Response(b'<form><input type="password"></form>'),'NOT_ALLOWED'),
            (Response(b'ok',404),Response(b'<div id="g-recaptcha">verify you are human</div>'),'NOT_ALLOWED'),
            (Response(b'ok',404),Response(b'<div class="paywall">Protected records</div>'),'NOT_ALLOWED')):
            with self.subTest(expected=expected):
                result,_,http=self.run_controlled(http=HTTP({ROBOTS:robots,URL:detail}))
                self.assertEqual(result['archiveCommands'],[])
                self.assertEqual(result['attempts'][0]['outcome'],expected)
                self.assertLessEqual(len(http.calls),2)

    def test_registry_identity_current_version_scope_and_recipe_are_required_before_http(self):
        for mutate in (lambda d:d.update(projectRef='other'),lambda d:d['binding'].update(sourceId=3),
                       lambda d:d['binding'].update(sourceVersion=1),lambda d:d['registry']['sources'][0].update(configuration={}),
                       lambda d:d['registry']['sources'][0]['configuration'].update(primaryContactRecipe=None),
                       lambda d:d['registry']['sources'].append({**d['registry']['sources'][0],'id':340,'version':3})):
            data=manifest();mutate(data);http=HTTP()
            with self.assertRaises(ValueError):self.run_controlled(data,http)
            self.assertEqual(http.calls,[])

    def test_private_dns_and_size_limits_stop_without_commands(self):
        http=HTTP()
        with tempfile.TemporaryDirectory() as temp, patch('urllib.request.build_opener',return_value=http), patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('127.0.0.1',443))]):
            result=run_manifest(manifest(),Path(temp)/'run')
            self.assertEqual(http.calls,[]);self.assertEqual(result['archiveCommands'],[])
        result,_,http=self.run_controlled(http=HTTP({ROBOTS:Response(b'none',404),URL:Response(b'x'*1_000_001)}))
        self.assertEqual(result['archiveCommands'],[]);self.assertLessEqual(len(http.calls),2)

    def test_transport_failure_preserves_safe_boundary_without_exception_text_or_retry(self):
        secret='synthetic-private-value@example.invalid'
        failures=(
            (ROBOTS,socket.gaierror(-2,secret),'gaierror',None,'ROBOTS'),
            (ROBOTS,URLError(ssl.SSLCertVerificationError(1,secret)),
                'URLError','SSLCertVerificationError','ROBOTS'),
            (URL,URLError(ssl.SSLEOFError(8,secret)),
                'URLError','SSLEOFError','ORIGINAL'),
            (URL,TimeoutError(secret),'TimeoutError',None,'ORIGINAL'),
        )
        for failed_url,error,error_class,cause_class,stage in failures:
            with self.subTest(error_class=error_class,cause_class=cause_class):
                pages={ROBOTS:Response(b'User-agent: *\nDisallow:\n',content_type='text/plain'),URL:Response()}
                pages[failed_url]=error
                result,directory,http=self.run_controlled(http=HTTP(pages))
                self.assertEqual(result['archiveCommands'],[])
                self.assertEqual(result['transportFailures'],[{'request':1 if stage=='ROBOTS' else 2,
                    'stage':stage,'errorClass':error_class,'causeClass':cause_class}])
                self.assertEqual(len(http.calls),1 if stage=='ROBOTS' else 2)
                report=json.loads(next(directory.glob('failed-*.json')).read_text())
                self.assertEqual(report['transportFailure'],result['transportFailures'][0])
                self.assertNotIn(secret,json.dumps(result))
                self.assertNotIn(secret,repr([p.read_bytes() for p in directory.iterdir()]))

    def test_robots_http_denial_is_not_allowed_and_reports_the_real_stop_before_original_read(self):
        for status in (401,403,429):
            with self.subTest(status=status):
                result,_,http=self.run_controlled(http=HTTP({ROBOTS:Response(b'access restricted',status),URL:Response()}))
                self.assertEqual(result['attempts'][0]['outcome'],'NOT_ALLOWED')
                self.assertEqual(result['archiveCommands'],[])
                self.assertEqual([url for url,_ in http.calls],[ROBOTS])
                self.assertEqual(result['transportStops'],[{'request':1,'stage':'ROBOTS',
                    'httpStatus':status,'kind':'ACCESS_DENIED'}])
                self.assertEqual(result['transportFailures'],[])

    def test_redirect_is_a_review_stop_and_does_not_expose_target_or_follow_it(self):
        result,_,http=self.run_controlled(http=HTTP({ROBOTS:Response(b'redirect',302),URL:Response()}))
        self.assertEqual(result['attempts'][0]['outcome'],'UNAVAILABLE')
        self.assertEqual(result['transportStops'],[{'request':1,'stage':'ROBOTS',
            'httpStatus':302,'kind':'REDIRECT_REQUIRES_REVIEW'}])
        self.assertEqual(len(http.calls),1)

    def test_committed_receipt_suppresses_only_duplicate_commands(self):
        first,_,_=self.run_controlled()
        again,_,_=self.run_controlled(receipt={'archiveCommitted':True,'fingerprint':first['fingerprint']})
        self.assertEqual(again['outcome'],'UNCHANGED_ARCHIVED');self.assertEqual(again['archiveCommands'],[])
        self.assertEqual(again['missingFields'],['email']);self.assertTrue(again['needsExternalLookup'])
        wrong,_,_=self.run_controlled(receipt={'archiveCommitted':False,'fingerprint':first['fingerprint']})
        self.assertFalse(wrong['archiveCommitted']);self.assertEqual(len(wrong['archiveCommands']),1)

    def test_cli_prints_counts_and_private_result_without_contact_values(self):
        with tempfile.TemporaryDirectory() as temp:
            temp=Path(temp);path=temp/'input.json';path.write_text(json.dumps(manifest()));out=StringIO();http=HTTP()
            with patch('urllib.request.build_opener',return_value=http),patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('8.8.8.8',443))]),redirect_stdout(out):
                main(['--manifest',str(path),'--raw-directory',str(temp/'run')])
            summary=json.loads(out.getvalue());self.assertEqual(summary['requests'],2)
            self.assertNotIn('Fixture Builder',out.getvalue());self.assertNotIn('2125550140',out.getvalue())
            self.assertTrue((temp/'run'/'result.private.json').exists())

    def test_cli_failed_read_has_nonzero_exit_and_keeps_private_failure_report(self):
        with tempfile.TemporaryDirectory() as temp:
            temp=Path(temp);path=temp/'input.json';path.write_text(json.dumps(manifest()));out=StringIO()
            http=HTTP({ROBOTS:Response(b'not found',404),URL:Response(b'forbidden',403)})
            with patch('urllib.request.build_opener',return_value=http),patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('8.8.8.8',443))]),redirect_stdout(out):
                with self.assertRaises(SystemExit) as stopped:
                    main(['--manifest',str(path),'--raw-directory',str(temp/'run')])
            self.assertEqual(stopped.exception.code,2)
            self.assertEqual(json.loads(out.getvalue())['archiveCommandCount'],0)
            self.assertTrue((temp/'run'/'result.private.json').is_file())

    def test_total_get_and_byte_budgets_include_robots_and_never_follow_redirects(self):
        links=b''.join(('<a href="?ref=P%s">Details</a>'%i).encode() for i in range(9))
        pages={ROBOTS:Response(b'not found',404),URL:Response(BODY+links)}
        pages.update({URL.replace('FIXTURE','P'+str(i)):Response(BODY) for i in range(9)})
        result,_,http=self.run_controlled(http=HTTP(pages))
        self.assertEqual(len(http.calls),8);self.assertEqual(result['transportRequests'],8)
        self.assertEqual(result['surfaceStatus'],'INCOMPLETE');self.assertTrue(all(t<=15 for _,t in http.calls))
        for url in pages:
            if url!=ROBOTS: pages[url]=Response((BODY+links).ljust(900_000,b' '))
        result,_,http=self.run_controlled(http=HTTP(pages))
        self.assertLessEqual(len(http.calls),6);self.assertEqual(result['surfaceStatus'],'INCOMPLETE')
        result,_,http=self.run_controlled(http=HTTP({ROBOTS:Response(b'none',404),URL:Response(b'moved',302)}))
        self.assertEqual(result['archiveCommands'],[]);self.assertEqual([u for u,_ in http.calls],[ROBOTS,URL])

    def test_raw_is_preserved_before_rejecting_unsupported_html_structure(self):
        invalid=b'<div>'*110+BODY+b'</div>'*110
        with tempfile.TemporaryDirectory() as temp:
            directory=Path(temp)/'run';http=HTTP({ROBOTS:Response(b'none',404),URL:Response(invalid)})
            with patch('urllib.request.build_opener',return_value=http),patch('socket.getaddrinfo',return_value=[(socket.AF_INET,1,6,'',('8.8.8.8',443))]):
                with self.assertRaises(ValueError):run_manifest(manifest(),directory)
            self.assertTrue(any(p.read_bytes()==invalid for p in directory.glob('*.response')))

    def test_registered_nyc_recipe_reads_original_json_fields_through_existing_cli(self):
        from copy import deepcopy
        endpoint='https://data.cityofnewyork.us/resource/w9ak-ipjd.json'
        data=manifest();data['registry']['sources'][0].update(id=7,version=4,
            key='us-ny-nyc-dob-now-job-application-filings',endpoint=endpoint,
            permissionUrl='https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje',
            configuration={'primaryContactRecipe':{'kind':'NYC_DOB_NOW',
                'ruleVersion':'primary-application-fields-v1','noConfidenceCalculation':True,
                'idField':'job_filing_number','addressFields':['house_no','street_name'],
                'unitField':'apt_condo_no_s','feedFieldsReviewed':True}})
        binding=data['binding'];binding.update(sourceId=7,sourceVersion=4,
            parentRecord={'id':10,'recordId':'M00000001-I1'},recordNeedle='M00000001-I1',
            addressNeedle='100 Fictional St',unitNeedle='Unit 1')
        binding.pop('url')
        before=deepcopy(data)
        row={'job_filing_number':'M00000001-I1','house_no':'100','street_name':'Fictional St',
             'apt_condo_no_s':'Unit 1','applicant_first_name':'Alex','applicant_last_name':'Fixture',
             'owner_s_business_name':'Fixture Property LLC'}
        class NYCRead:
            def __init__(self):self.calls=[]
            def open(self,request,timeout):
                self.calls.append((request.full_url,timeout))
                if urlsplit(request.full_url).path=='/robots.txt':
                    return Response(b'User-agent: *\nDisallow:\n',content_type='text/plain')
                return Response(json.dumps([row]).encode(),content_type='application/json')
        http=NYCRead();result,directory,_=self.run_controlled(data,http)
        self.assertEqual(data,before)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(result['transportRequests'],2)
        self.assertEqual(result['originalContactCount'],0)
        self.assertFalse(result['needsExternalLookup']);self.assertFalse(result['aiFallbackAllowed'])
        command,=result['archiveCommands']
        self.assertEqual([s['role'] for s in command['primaryExtraction']['subjects']],
                         ['APPLICANT','PROPERTY_OWNER'])
        self.assertFalse(command['primaryExtraction']['confidenceCalculated'])
        self.assertEqual(result['surfaces'],{'DETAIL':'NOT_RUN','CONTACTS':'NOT_RUN','ATTACHMENTS':'NOT_RUN'})
        query=parse_qs(urlsplit(http.calls[1][0]).query)
        self.assertEqual(query['$where'],["job_filing_number = 'M00000001-I1'"])
        self.assertEqual(query['$limit'],['2'])
        self.assertIn('applicant_first_name',query['$select'][0])
        self.assertNotIn('filing_date',query['$where'][0])
        self.assertEqual((directory/command['captureReceipt']['rawFile']).read_bytes(),
                         json.dumps([row]).encode())

    def test_chicago_uses_exact_registered_cross_origin_city_policy_only(self):
        from primary_archive_sql import CHICAGO_ENDPOINT, CHICAGO_POLICY, CHICAGO_RECIPE
        from primary_source_rows import CHICAGO
        from primary_structured_runner import primary_row_request
        data=manifest();s=data['registry']['sources'][0]
        s.update(key=CHICAGO,endpoint=CHICAGO_ENDPOINT,permissionUrl=CHICAGO_POLICY)
        s['configuration']['primaryContactRecipe']=dict(CHICAGO_RECIPE)
        b=data['binding'];b.update(parentRecord={'id':10,'recordId':'100000001'},recordNeedle='100000001',
            addressNeedle='100 S FICTIONAL ST',unitNeedle=None)
        b['url']=primary_row_request(s,b)
        robots='https://data.cityofchicago.org/robots.txt'
        row={'permit_':'100000001','street_number':'100','street_direction':'S','street_name':'FICTIONAL ST',
             'contact_1_type':'OWNER','contact_1_name':'Fixture Owner'}
        http=HTTP({robots:Response(b'User-agent: *\nDisallow:\n',content_type='text/plain'),
                   b['url']:Response(json.dumps([row]).encode(),content_type='application/json')})
        result,_,_=self.run_controlled(data,http)
        self.assertEqual(result['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(result['originalContactCount'],0)
        self.assertEqual(result['originalSubjectCount'],1)
        s['permissionUrl']='https://other.invalid/terms';http=HTTP()
        with self.assertRaises(ValueError):self.run_controlled(data,http)
        self.assertEqual(http.calls,[])


class StandardLibraryStartupTest(unittest.TestCase):
    def test_primary_cli_starts_without_undeclared_site_packages(self):
        import subprocess
        import sys
        result = subprocess.run([sys.executable, '-S', str(Path(__file__).with_name('run_primary_contacts.py')), '--help'],
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('--manifest', result.stdout)


if __name__=='__main__':unittest.main()
