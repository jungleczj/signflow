"""Synthetic fixed-source candidate research; external IO is injected only."""
from copy import deepcopy
from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
from types import SimpleNamespace
import subprocess
import sys
import unittest
from unittest.mock import patch

try:
    from primary_external_research import plan_fixed_external_research,run_fixed_external_research,DirectoryReader
except ModuleNotFoundError as error:
    if error.name!='primary_external_research':raise
    plan_fixed_external_research=run_fixed_external_research=DirectoryReader=None


def registry():
    return {'projectRef':'cqgahycxekkmjgowwldo',
        'regions':[{'id':1,'key':'US','type':'COUNTRY','parentId':None},
                   {'id':2,'key':'US:XX','type':'STATE','parentId':1},
                   {'id':3,'key':'US:XX:CITY:FIXTURE','type':'CITY','parentId':2}],
        'sources':[{'id':10,'key':'contact:overture-places','version':2,'kind':'CONTACT',
            'status':'ACTIVE','permission':'PUBLIC_READ','permissionUrl':'https://docs.overturemaps.org/attribution/',
            'configuration':{'release':'2026-11-18.0','bounds':[-122.38,47.58,-122.27,47.69],
                             'candidateResearchScope':{'leadKeys':['FIXTURE:LEAD']}}}],
        'routes':[{'sourceId':10,'regionId':2,'purpose':'CONTACT'}]}


def binding():
    return {'leadId':39,'leadKey':'FIXTURE:LEAD','regionKey':'US:XX:CITY:FIXTURE',
        'sourceId':345,'sourceVersion':4,'parentRecord':{'id':140,'recordId':'FIXTURE-I1'},
        'renovationRecordId':140,'addressNeedle':'100 Example St','unitNeedle':'2',
        'actorKey':'system:fixture-external'}


def site():
    return {'streetAddress':'100 Example St','unit':'2','city':'Fixture City','state':'XX',
            'latitude':47.61,'longitude':-122.33,'hints':['Fixture Cafe']}


def primary():
    return {'outcome':'READY_TO_ARCHIVE','fingerprint':'sha256:'+'a'*64,
        'surfaceStatus':'INCOMPLETE','surfaces':{'DETAIL':'READ','CONTACTS':'NOT_ALLOWED','ATTACHMENTS':'NOT_RUN'},
        'attempts':[{'outcome':'READ'},{'outcome':'NOT_ALLOWED','status':403}],
        'missingFields':[],'needsExternalLookup':False,'aiFallbackAllowed':False,
        'originalContactCount':0,'archiveCommands':[]}


RELEASE='2026-11-18.0'
URL='https://overturemaps-us-west-2.s3.amazonaws.com/release/'+RELEASE+'/theme=places/type=place/fixture.parquet'


def feature(identity='fixture-id',**properties):
    return {'type':'Feature','id':identity,'geometry':{'type':'Point','coordinates':[-122.33,47.61]},
        'properties':{'_sourceFile':URL,'names':{'primary':'Fixture Cafe'},'addresses':[{'freeform':'100 Example St Unit 2',
            'locality':'Fixture City','region':'XX'}],**properties}}


class Reader:
    def __init__(self,plan):self.plan=plan;self.calls=[]
    def load_identities(self):
        self.calls.append('identities')
        return [feature()],{'provider':'OVERTURE','version':RELEASE,'recordUrl':URL,
            'observedAt':'2026-12-11T08:00:00Z','context':{'version':RELEASE,'files':[URL]}}
    def load_contacts(self,ids):
        self.calls.append(('contacts',ids))
        return [feature(phones=['+1 202 555 0100'],emails=['fixture@example.invalid'],
            websites=['https://fixture.example'],sources=[{'property':'/properties/phones','dataset':'fixture-upstream'}])],\
            {'provider':'OVERTURE','version':RELEASE,'recordUrl':URL,'observedAt':'2026-12-11T08:00:00Z'}


class ExternalResearchTest(unittest.TestCase):
    def test_bound_empty_structured_original_can_research_but_empty_query_cannot(self):
        p=primary();p.update(outcome='NOT_FOUND_ORIGINAL_FIELDS',reason='NO_LITERAL_ORIGINAL_SUBJECT_FIELDS',
            attempts=[{'outcome':'NOT_FOUND_ORIGINAL_FIELDS','status':200,'rawHash':'sha256:'+'a'*64,
                'contentType':'application/json','boundRowRead':{'leadId':39,'parentRecordId':140,
                    'applicationRecordId':'FIXTURE-I1','sourceId':345,'sourceVersion':4,
                    'rowIndex':0,'captureCommitted':True}}])
        result,readers,_=self.run_case(p=p)
        self.assertEqual(len(readers),1);self.assertEqual(result['readerCalls'],2)
        for mutate in (lambda v:v['attempts'][0].pop('boundRowRead'),
                       lambda v:v['attempts'][0]['boundRowRead'].update(parentRecordId=141),
                       lambda v:v['attempts'][0].update(status=403),
                       lambda v:v.update(reason='EXACT_RECORD_NOT_RETURNED')):
            invalid=deepcopy(p);mutate(invalid)
            result,readers,_=self.run_case(p=invalid)
            self.assertEqual(result['reason'],'PRIMARY_ATTEMPT_REQUIRED');self.assertEqual(readers,[])

    def setUp(self):self.assertTrue(callable(run_fixed_external_research),'executable consumer must exist')
    def run_case(self,*,db=None,b=None,p=None,s=None,reader_class=Reader,**options):
        captures=[];readers=[]
        def factory(plan):
            r=reader_class(plan);readers.append(r);return r
        def capture(envelope):
            captures.append(envelope)
            return {'captureCommitted':True,'rawHash':envelope['rawHash']}
        result=run_fixed_external_research(db or registry(),b or binding(),p or primary(),s or site(),
            capture=capture,reader_factory=factory,suppressed=options.pop('suppressed',False),**options)
        return result,readers,captures

    def test_incomplete_primary_really_calls_registered_independent_reader_and_keeps_unknowns(self):
        p=primary();before=deepcopy(p);r,readers,captures=self.run_case(p=p)
        self.assertEqual(p,before)
        self.assertEqual(r['outcome'],'FIXED_SOURCE_CANDIDATE_RESEARCH')
        self.assertEqual(r['primaryCoverage'],'INCOMPLETE');self.assertFalse(r['aiFallbackAllowed'])
        self.assertEqual(readers[0].calls,['identities',('contacts',['fixture-id'])])
        self.assertEqual(len(captures),2);self.assertEqual(r['readerCalls'],2)
        self.assertEqual(len(r['candidates']),1);c=r['candidates'][0]
        self.assertEqual(c['publicationStatus'],'CANDIDATE_NOT_VERIFIED')
        self.assertEqual(c['verificationMethod'],'EXTERNAL_MULTISOURCE')
        self.assertEqual(c['currentRenovationTenant'],'UNKNOWN');self.assertEqual(c['buyerAuthority'],'UNKNOWN')
        self.assertEqual(c['suppressionStatus'],'UNASSESSED');self.assertEqual(c['reachability'],'UNKNOWN')
        self.assertEqual(c['provenance']['url'],URL);self.assertEqual(c['sourceAttributions'][0]['dataset'],'fixture-upstream')
        self.assertEqual(c['channels']['phones'],['+1 202 555 0100'])
        self.assertEqual(r['qualifiedContacts'],0);self.assertEqual(r['cloudWrites'],0)

    def test_no_primary_attempt_invalid_binding_no_coordinates_or_suppression_never_reads(self):
        cases=[]
        p=primary();p.update(attempts=[],outcome='NOT_RUN');cases.append({'p':p})
        b=binding();b['parentRecord']['id']=141;cases.append({'b':b})
        s=site();s['latitude']=None;cases.append({'s':s})
        s=site();s['longitude']=-97.7;cases.append({'s':s})
        s=site();s['unit']='3';cases.append({'s':s})
        cases.extend([{'suppressed':True},{'suppressed':None}])
        for case in cases:
            with self.subTest(case=list(case)):
                r,readers,captures=self.run_case(**case)
                self.assertIn(r['outcome'],('NOT_RUN','SUPPRESSED'))
                self.assertEqual(readers,[]);self.assertEqual(captures,[])

    def test_latest_scope_permission_route_and_budget_fail_closed_without_fallback(self):
        mutations=[lambda d:d['sources'][0].update(permission='NOT_ALLOWED'),
            lambda d:d['sources'][0].update(status='PAUSED'),lambda d:d.update(routes=[]),
            lambda d:d['sources'].append({**deepcopy(d['sources'][0]),'id':11,'version':3,'status':'PAUSED'}),
            lambda d:d['sources'][0]['configuration'].pop('candidateResearchScope'),
            lambda d:d['sources'][0]['configuration'].update(candidateResearchScope={'leadKeys':['OTHER']}),
            lambda d:d.update(projectRef='other')]
        for mutate in mutations:
            d=registry();mutate(d)
            with self.subTest(mutate=mutate.__name__):
                r,readers,_=self.run_case(db=d);self.assertEqual(r['outcome'],'NOT_RUN');self.assertEqual(readers,[])
        r,readers,_=self.run_case(max_reader_calls=0);self.assertEqual(r['outcome'],'NOT_RUN');self.assertEqual(readers,[])

    def test_review_does_not_enable_discovered_source_in_default_automatic_mode(self):
        d=registry();d['sources'][0]['status']='DISCOVERED'
        r,readers,_=self.run_case(db=d);self.assertEqual(r['reason'],'SOURCE_NOT_ACTIVE');self.assertEqual(readers,[])
        r,readers,_=self.run_case(db=d,review=True);self.assertEqual(r['readerCalls'],2)

    def test_pdf_or_committed_primary_still_researches_but_no_attempt_does_not(self):
        for state in ('NOT_RUN','UNAVAILABLE','NOT_ALLOWED'):
            p=primary();p['surfaces']['ATTACHMENTS']=state;p['outcome']='UNCHANGED_ARCHIVED';p['archiveCommitted']=True
            r,readers,_=self.run_case(p=p)
            self.assertEqual(r['primaryCoverage'],'INCOMPLETE');self.assertEqual(len(readers),1)
            self.assertFalse(r['aiFallbackAllowed']);self.assertEqual(p['missingFields'],[])

    def test_complete_primary_missing_channel_also_reaches_real_consumer(self):
        p=primary();p.update(surfaceStatus='COMPLETE_VISIBLE_SURFACES',
            surfaces={s:'READ' for s in ('DETAIL','CONTACTS','ATTACHMENTS')},
            missingFields=['email'],needsExternalLookup=True)
        r,readers,_=self.run_case(p=p);self.assertEqual(len(readers),1)
        self.assertEqual(r['primaryCoverage'],'COMPLETE_VISIBLE_SURFACES')

    def test_unknown_or_conflicting_identity_and_unit_never_reads_contact_columns(self):
        class WrongUnit(Reader):
            def load_identities(self):
                rows,meta=super().load_identities();rows[0]['properties']['addresses'][0]['freeform']='100 Example St Unit 3'
                return rows,meta
        for s,reader in (({**site(),'hints':[]},Reader),(site(),WrongUnit)):
            r,readers,_=self.run_case(s=s,reader_class=reader)
            self.assertEqual(readers[0].calls,['identities']);self.assertEqual(r['contactColumnReads'],0)
            self.assertEqual(r['qualifiedContacts'],0)

    def test_ambiguous_same_identity_never_selects_first_candidate(self):
        class Ambiguous(Reader):
            def load_identities(self):
                rows,meta=super().load_identities();return rows+[feature('second')],meta
        r,readers,_=self.run_case(reader_class=Ambiguous)
        self.assertEqual(readers[0].calls,['identities']);self.assertEqual(r['reason'],'AMBIGUOUS_IDENTITY')

    def test_reader_failure_and_release_drift_never_claim_absence_or_ai_or_leak_error(self):
        class Failed(Reader):
            def load_identities(self):raise OSError('private-fixture@example.invalid')
        class ChangedRelease(Reader):
            def load_contacts(self,ids):
                rows,meta=super().load_contacts(ids);meta['version']='2026-12-01.0';return rows,meta
        for reader in (Failed,ChangedRelease):
            r,_,_=self.run_case(reader_class=reader)
            self.assertEqual(r['searchOutcome'],'UNAVAILABLE');self.assertFalse(r['aiFallbackAllowed'])
            self.assertEqual(r['candidates'],[]);self.assertNotIn('private-fixture',json.dumps(r))

    def test_capture_must_confirm_projection_before_candidate_use(self):
        r=run_fixed_external_research(registry(),binding(),primary(),site(),reader_factory=Reader,
            capture=lambda e:{'captureCommitted':False},suppressed=False)
        self.assertEqual(r['searchOutcome'],'UNAVAILABLE');self.assertEqual(r['candidates'],[])

    def test_reader_call_budget_stops_before_contact_query_without_false_exhaustion(self):
        r,readers,_=self.run_case(max_reader_calls=1)
        self.assertEqual(readers[0].calls,['identities']);self.assertEqual(r['searchOutcome'],'NOT_RUN')
        self.assertFalse(r['sourceExhausted']);self.assertFalse(r['aiFallbackAllowed'])

    def test_default_reader_uses_tracked_public_query_source_with_explicit_bounds_and_context(self):
        plan=plan_fixed_external_research(registry(),binding(),primary(),site(),suppressed=False)
        first=Reader(plan).load_identities();second=Reader(plan).load_contacts(['fixture-id'])
        replies=[SimpleNamespace(returncode=0,stdout=json.dumps({'features':rows,'metadata':meta})) for rows,meta in (first,second)]
        with patch('primary_external_research.subprocess.run',side_effect=replies) as child:
            r=run_fixed_external_research(registry(),binding(),primary(),site(),suppressed=False,
                capture=lambda e:{'captureCommitted':True,'rawHash':e['rawHash']})
        self.assertEqual(r['contactColumnReads'],1)
        commands=[json.loads(call.kwargs['input']) for call in child.call_args_list]
        self.assertEqual(commands[0]['bounds'],[-122.38,47.58,-122.27,47.69])
        self.assertEqual(commands[0]['release'],RELEASE);self.assertNotIn('ids',commands[0])
        self.assertEqual(commands[0]['name'],'Fixture Cafe')
        self.assertEqual(commands[1]['ids'],['fixture-id']);self.assertEqual(commands[1]['context']['version'],RELEASE)
        self.assertLessEqual(child.call_args.kwargs['timeout'],75)

    def test_cli_startup_has_no_undeclared_site_package_requirement(self):
        p=subprocess.run([sys.executable,'-S',str(Path(__file__).with_name('primary_external_research.py')),'--help'],capture_output=True,text=True,timeout=15)
        self.assertEqual(p.returncode,0,p.stderr)

    def test_per_record_file_is_retained_instead_of_metadata_first_file(self):
        other=URL.replace('fixture.parquet','second.parquet')
        class OtherFile(Reader):
            def load_identities(self):
                rows,meta=super().load_identities();rows[0]['properties']['_sourceFile']=other
                meta['context']['files'].append(other);return rows,meta
            def load_contacts(self,ids):
                rows,meta=super().load_contacts(ids);rows[0]['properties']['_sourceFile']=other
                return rows,meta
        r,_,_=self.run_case(reader_class=OtherFile)
        self.assertEqual(r['candidates'][0]['provenance']['url'],other)

    def test_foreign_record_file_and_mismatched_primary_command_fail_before_contact_use(self):
        class ForeignFile(Reader):
            def load_identities(self):
                rows,meta=super().load_identities();rows[0]['properties']['_sourceFile']='https://foreign.example/record.parquet'
                return rows,meta
        r,readers,_=self.run_case(reader_class=ForeignFile)
        self.assertEqual(r['searchOutcome'],'UNAVAILABLE');self.assertEqual(r['candidates'],[])
        p=primary();p['archiveCommands']=[{'leadKey':'OTHER','parentRecordId':999}]
        r,readers,_=self.run_case(p=p);self.assertEqual(r['reason'],'PRIMARY_BINDING_INVALID');self.assertEqual(readers,[])

    def test_default_child_calls_only_tracked_query_function_with_pinned_manifest(self):
        import primary_external_research as module
        command={'bounds':[-122.38,47.58,-122.27,47.69],'release':RELEASE,'context':None,'name':'Fixture Cafe'}
        manifest={'features':[{'bbox':[-122.4,47.5,-122.2,47.8],
            'properties':{'ovt_type':'place','rel_path':'release/'+RELEASE+'/theme=places/type=place/fixture.parquet'}}]}
        rows,meta=Reader({}).load_identities();stdout=StringIO()
        with patch('directory_worker.fetch_json',return_value=manifest) as metadata,\
             patch('directory_worker.query_source',return_value=(rows,meta)) as query,\
             patch.object(sys,'stdin',StringIO(json.dumps(command))),redirect_stdout(stdout):
            module._source_child()
        self.assertEqual(metadata.call_args.args[0],'https://stac.overturemaps.org/'+RELEASE+'/manifest.geojson')
        self.assertEqual(query.call_args.args[0],{'bounds':command['bounds'],'context':{'version':RELEASE,'files':[URL]},'name':'Fixture Cafe'})
        self.assertEqual(json.loads(stdout.getvalue())['metadata']['version'],RELEASE)


if __name__=='__main__':unittest.main()
