"""Incremental runtime: actual scanner URL/capture checks, synthetic HTTP only."""
from copy import deepcopy
from contextlib import redirect_stdout
from datetime import datetime,timezone
from io import BytesIO,StringIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs,urlsplit

import test_discovery_archive_packet as fixture
from incremental_search import Scope

try:
    from run_incremental_discovery import main,plan_incremental_discovery,run_incremental_discovery
except ImportError:
    main=plan_incremental_discovery=run_incremental_discovery=None

PROJECT='cqgahycxekkmjgowwldo'
NOW='2026-12-10T12:00:00Z'


class IncrementalDiscoveryRuntimeTest(unittest.TestCase):
    def setUp(self):
        self.assertTrue(callable(run_incremental_discovery),'incremental runtime must exist')
        self.registry=fixture.registry()
        self.registry.update(projectRef=PROJECT,capturedAt='2026-12-10T11:00:00Z')
        self.registry['regions'][0]['type']='CITY'
        self.snapshot={'projectRef':PROJECT,'capturedAt':'2026-12-10T11:30:00Z','checkpoints':[]}

    def checkpoint(self):
        return {'scope_key':Scope('fixture-source',2,fixture.REGION,'APPLICATIONS').key(),
                'source_id':7,'region_id':3,'stream':'APPLICATIONS','revision':2,
                'completed_through':'2026-12-09T01:00:00Z','last_full_scan':'2026-12-08T01:00:00Z',
                'window_from':'2026-11-09','window_through':'2026-12-09',
                'page_record_ids':[91],'candidate_lead_ids':[101],
                'page_context':[{'recordId':91,'pageIndex':1,'windowFrom':'2026-11-09','windowThrough':'2026-12-09',
                                 'sliceSince':None,'sliceThrough':None,'observedAt':'2026-12-09T01:00:00Z'}],
                'source_configuration_hash':'sha256:'+'0'*64,'actor_key':'system:checkpoint-fixture',
                'idempotency_key':'task150:fixture:checkpoint:v2','command_hash':'sha256:'+'1'*64,
                'organization_scope':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
                'updated_at':'2026-12-09T02:00:00Z','durable_committed':True}

    def plan(self,**patches):
        return plan_incremental_discovery(self.registry,self.snapshot,source_key='fixture-source',
                                          region_key=fixture.REGION,review=True,now=NOW,**patches)

    def offline_run(self,pages=None,*,status=200):
        calls=[];pages=[[]] if pages is None else deepcopy(pages)
        def open_response(opener,request,timeout):
            calls.append(request.full_url)
            is_robots=urlsplit(request.full_url).path=='/robots.txt'
            body=b'User-agent: *\nAllow: /\n' if is_robots else json.dumps(pages.pop(0)).encode()
            value=BytesIO(body);value.status=200 if is_robots else status
            return value
        with TemporaryDirectory() as directory,\
             patch('run_discovery.urllib.request.OpenerDirector.open',new=open_response),\
             patch('run_discovery.socket.getaddrinfo',return_value=[(2,1,6,'',('8.8.8.8',443))]),\
             patch('run_discovery.time.sleep'):
            raw=Path(directory)/'raw'
            before=deepcopy(self.registry)
            result=run_incremental_discovery(self.registry,self.snapshot,source_key='fixture-source',region_key=fixture.REGION,
                                            raw_directory=raw,review=True,now=NOW)
            captures=[]
            for manifest in raw.glob('*/manifest.json'):
                saved={'manifest':json.loads(manifest.read_bytes()),
                       'facts':json.loads(manifest.with_name('candidate-facts.json').read_bytes())
                               if manifest.with_name('candidate-facts.json').exists() else None}
                if result['allPagesComplete']:
                    from discovery_archive_packet import build_packet
                    from datetime import date
                    packet=build_packet(self.registry,capture_directory=manifest.parent,region_key=fixture.REGION,
                        source_key='fixture-source',source_id=7,source_version=2,
                        manifest_hash=fixture.digest(manifest.read_bytes()),since=date.fromisoformat(result['since']),
                        through=date.fromisoformat(result['throughExclusive']),mode='REVIEW')
                    saved['packetRecordCount']=len(packet['records'])
                    saved['packetCandidateCount']=len(packet['candidates'])
                captures.append(saved)
            self.assertEqual(self.registry,before)
        return result,calls,captures

    def test_first_run_has_registered_application_thirty_day_baseline(self):
        p=self.plan()
        self.assertEqual(p['mode'],'BASELINE')
        self.assertEqual(p['since'],'2026-11-11')
        self.assertEqual(p['throughExclusive'],'2026-12-11')
        self.assertIsNone(p['checkpointReference'])
        self.assertEqual(p['applicationField'],'application_submitted')
        self.assertEqual(p['selectedSourceId'],7)
        self.assertEqual(p['selectedSourceVersion'],2)

    def test_durable_recent_checkpoint_produces_seven_day_delta_in_real_request_url(self):
        self.snapshot['checkpoints']=[self.checkpoint()]
        result,calls,captures=self.offline_run()
        self.assertEqual(result['mode'],'DELTA')
        self.assertEqual(result['since'],'2026-12-04')
        self.assertEqual(result['throughExclusive'],'2026-12-11')
        self.assertEqual(len(calls),2)
        where=parse_qs(urlsplit(calls[1]).query)['$where'][0]
        self.assertIn("application_submitted >= '2026-12-04T00:00:00.000'",where)
        self.assertIn("application_submitted < '2026-12-11T00:00:00.000'",where)
        self.assertNotIn('issue_date',where)
        self.assertEqual(captures[0]['manifest'][1]['sourceVersion'],2)
        self.assertEqual(captures[0]['facts'],[])
        self.assertFalse(result['archiveCommitted'])
        self.assertEqual(result['checkpointsAdvanced'],0)
        self.assertEqual(result['requests'],2)

    def test_weekly_reconciliation_uses_thirty_actual_application_days(self):
        cp=self.checkpoint();cp['last_full_scan']='2026-12-02T00:00:00Z';self.snapshot['checkpoints']=[cp]
        p=self.plan();self.assertEqual(p['mode'],'RECONCILE')
        self.assertEqual(p['since'],'2026-11-11')
        result,calls,_=self.offline_run()
        where=parse_qs(urlsplit(calls[1]).query)['$where'][0]
        self.assertIn("application_submitted >= '2026-11-11T00:00:00.000'",where)
        self.assertEqual(result['mode'],'RECONCILE')

    def test_daily_registered_delta_finishes_seven_slices_under_unchanged_budget(self):
        self.snapshot['checkpoints']=[self.checkpoint()]
        self.registry['sources'][0]['configuration']['scanRecipe'].update(dateSliceDays=1,maxPages=60,requestLimit=64)
        result,calls,captures=self.offline_run([[] for _ in range(7)])
        self.assertEqual(result['mode'],'DELTA')
        self.assertEqual(len(calls),8)
        self.assertEqual(result['requests'],8)
        self.assertEqual(result['requestLimit'],64)
        self.assertEqual(result['maximumPages'],60)
        pages=captures[0]['manifest'][1:]
        self.assertEqual([x['page'] for x in pages],list(range(1,8)))
        self.assertEqual(pages[0]['sliceSince'],'2026-12-04')
        self.assertEqual(pages[-1]['sliceThrough'],'2026-12-11')
        self.assertEqual(captures[0]['packetRecordCount'],0)
        self.assertEqual(captures[0]['packetCandidateCount'],0)

    def test_nondurable_or_malformed_checkpoint_never_causes_http(self):
        for key,value in [('durable_committed',False),('durable_committed',None),('revision',True),
                          ('command_hash','bad'),('source_configuration_hash','bad'),
                          ('idempotency_key',''),('actor_key','user:unknown'),
                          ('organization_scope','fake-org'),('page_record_ids',[]),('page_context',[])]:
            with self.subTest(key=key):
                cp=self.checkpoint();cp[key]=value;self.snapshot['checkpoints']=[cp]
                with TemporaryDirectory() as directory,patch('run_discovery.urllib.request.OpenerDirector.open') as http:
                    with self.assertRaises(ValueError):
                        run_incremental_discovery(self.registry,self.snapshot,source_key='fixture-source',region_key=fixture.REGION,
                                                  raw_directory=Path(directory)/'raw',review=True,now=NOW)
                    http.assert_not_called()

    def test_wrong_project_and_future_times_are_rejected_before_requests(self):
        for change in ('project','capture','point','full','updated','scope'):
            before=deepcopy(self.snapshot);cp=self.checkpoint();self.snapshot['checkpoints']=[cp]
            if change=='project':self.snapshot['projectRef']='wrong'
            if change=='capture':self.snapshot['capturedAt']='2026-12-10T13:00:00Z'
            if change=='point':cp['completed_through']='2026-12-10T13:00:00Z'
            if change=='full':cp['last_full_scan']='2026-12-10T13:00:00Z'
            if change=='updated':cp['updated_at']='2026-12-10T13:00:00Z'
            if change=='scope':cp['scope_key']='f'*64
            with self.subTest(change=change),self.assertRaises(ValueError):self.plan()
            self.snapshot=before

    def test_source_permission_status_route_and_rule_gate_precede_network(self):
        for change in ('permission','paused','route','rule','budget'):
            original=deepcopy(self.registry)
            if change=='permission':self.registry['sources'][0]['permission']='NOT_ALLOWED'
            if change=='paused':self.registry['sources'][0]['status']='PAUSED'
            if change=='route':self.registry['routes']=[]
            if change=='rule':self.registry['sources'][0]['configuration']['candidateRule']='unknown'
            if change=='budget':self.registry['sources'][0]['configuration']['scanRecipe']['requestLimit']=True
            with self.subTest(change=change),patch('run_discovery.urllib.request.OpenerDirector.open') as http:
                with self.assertRaises(ValueError):self.offline_run()
                http.assert_not_called()
            self.registry=original

    def test_new_source_version_does_not_consume_an_older_scope_checkpoint(self):
        cp=self.checkpoint();self.snapshot['checkpoints']=[cp]
        source=self.registry['sources'][0]
        new={**deepcopy(source),'id':8,'version':3}
        self.registry['sources'].append(new)
        self.registry['routes'].append({'regionId':3,'sourceId':8,'purpose':'DISCOVER'})
        self.registry['fieldMappings'] +=[{**x,'sourceId':8} for x in self.registry['fieldMappings'][:]]
        p=self.plan()
        self.assertEqual(p['mode'],'BASELINE')
        self.assertEqual(p['selectedSourceId'],8)
        self.assertIsNone(p['checkpointReference'])
        self.assertEqual(p['ignoredOlderVersionCheckpoints'],1)

    def test_only_requested_source_is_read_even_with_other_same_origin_routes(self):
        source=deepcopy(self.registry['sources'][0]);source.update(id=8,key='unselected-source')
        self.registry['sources'].append(source);self.registry['routes'].append({'regionId':3,'sourceId':8,'purpose':'DISCOVER'})
        self.registry['fieldMappings'] +=[{**x,'sourceId':8} for x in self.registry['fieldMappings'][:]]
        result,calls,_=self.offline_run()
        self.assertEqual(len(calls),2)
        self.assertEqual(len(result['reads']),1)
        self.assertEqual(result['reads'][0]['sourceKey'],'fixture-source')

    def test_complete_zero_candidate_scan_keeps_real_empty_facts_and_body_proof(self):
        result,calls,captures=self.offline_run()
        self.assertEqual(result['outcome'],'COMPLETE')
        self.assertEqual(result['reads'][0]['recordCount'],0)
        self.assertEqual(result['reads'][0]['candidateCount'],0)
        self.assertEqual(captures[0]['facts'],[])
        self.assertEqual(captures[0]['packetCandidateCount'],0)
        self.assertEqual(captures[0]['manifest'][1]['rawHash'],fixture.digest(b'[]'))
        self.assertEqual(result['cloudWrites'],0)
        self.assertEqual(result['checkpointsAdvanced'],0)

    def test_denial_or_partial_budget_never_claims_archive_or_watermark_commit(self):
        result,calls,captures=self.offline_run(status=403)
        self.assertEqual(result['outcome'],'STOPPED')
        self.assertEqual(result['reads'][0]['reason'],'SOURCE_HTTP_403')
        self.assertNotIn('recordCount',result['reads'][0])
        self.assertIsNone(captures[0]['facts'])
        self.assertEqual(result['checkpointsAdvanced'],0)
        self.registry['sources'][0]['configuration']['scanRecipe'].update(maxPages=1,requestLimit=2)
        pages=[[{**fixture.row(n),'prmtid':f'{n:03d}'} for n in range(1,101)]]
        result,calls,_=self.offline_run(pages)
        self.assertEqual(result['outcome'],'PARTIAL_BUDGET')
        self.assertFalse(result['reads'][0]['allPagesComplete'])
        self.assertEqual(result['checkpointsAdvanced'],0)

    def test_duplicate_checkpoint_or_config_hash_conflict_is_not_silently_ignored(self):
        cp=self.checkpoint();self.snapshot['checkpoints']=[cp,deepcopy(cp)]
        with self.assertRaises(ValueError):self.plan()
        self.snapshot['checkpoints']=[cp]
        self.registry['sources'][0]['configurationHash']='sha256:'+'f'*64
        with self.assertRaises(ValueError):self.plan()

    def test_full_db_export_wrapper_and_input_immutability(self):
        registry=deepcopy(self.registry);snapshot=deepcopy(self.snapshot)
        p=plan_incremental_discovery({'rows':[{'registry':self.registry}]},
                                    {'rows':[{'snapshot':self.snapshot}]},source_key='fixture-source',
                                    region_key=fixture.REGION,review=True,now=NOW)
        self.assertEqual(p['mode'],'BASELINE')
        self.assertEqual(self.registry,registry);self.assertEqual(self.snapshot,snapshot)

    def test_default_active_mode_does_not_implicitly_enable_verified_sources(self):
        with self.assertRaises(ValueError):
            plan_incremental_discovery(self.registry,self.snapshot,source_key='fixture-source',region_key=fixture.REGION,now=NOW)

    def test_cli_starts_with_standard_library_only(self):
        import subprocess,sys
        p=subprocess.run([sys.executable,'-S',str(Path(__file__).with_name('run_incremental_discovery.py')),'--help'],
                         capture_output=True,text=True,timeout=15)
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertIn('--checkpoint-snapshot',p.stdout)
        self.assertIn('--source-key',p.stdout)

    def test_cli_exit_status_reports_complete_denied_and_incomplete_real_reads(self):
        full_page=[{**fixture.row(n),'prmtid':f'{n:03d}',
                    'descr':'Routine existing shop maintenance.'} for n in range(1,101)]
        for status,pages,outcome,expected_code,complete in (
                (200,[[]],'COMPLETE',0,True),
                (403,[[]],'STOPPED',2,False),
                (200,[full_page],'PARTIAL_BUDGET',2,False)):
            with self.subTest(outcome=outcome),TemporaryDirectory() as directory:
                root=Path(directory);registry=deepcopy(self.registry)
                registry['sources'][0]['configuration']['scanRecipe'].update(maxPages=1,requestLimit=2)
                (root/'registry.json').write_text(json.dumps(registry))
                (root/'checkpoint.json').write_text(json.dumps(self.snapshot))
                pending=deepcopy(pages)
                def open_response(opener,request,timeout):
                    robots=urlsplit(request.full_url).path=='/robots.txt'
                    body=b'User-agent: *\nAllow: /\n' if robots else json.dumps(pending.pop(0)).encode()
                    value=BytesIO(body);value.status=200 if robots else status
                    return value
                argv=['run_incremental_discovery.py','--registry',str(root/'registry.json'),
                      '--checkpoint-snapshot',str(root/'checkpoint.json'),'--source-key','fixture-source',
                      '--region',fixture.REGION,'--raw-directory',str(root/'raw'),
                      '--report',str(root/'report.json'),'--review','--now',NOW]
                with patch.object(sys,'argv',argv),redirect_stdout(StringIO()),\
                     patch('run_discovery.urllib.request.OpenerDirector.open',new=open_response),\
                     patch('run_discovery.socket.getaddrinfo',return_value=[(2,1,6,'',('8.8.8.8',443))]),\
                     patch('run_discovery.time.sleep'),self.assertRaises(SystemExit) as stopped:
                    main()
                report=json.loads((root/'report.json').read_bytes())
                self.assertEqual(report['outcome'],outcome)
                self.assertEqual(report['allPagesComplete'],complete)
                self.assertFalse(report['archiveCommitted'])
                self.assertEqual(report['checkpointsAdvanced'],0)
                self.assertEqual(report['requests'],2)
                manifest=next((root/'raw').glob('*/manifest.json'))
                saved=json.loads(manifest.read_bytes())
                self.assertEqual(saved[1]['status'],status)
                self.assertEqual(json.loads((manifest.parent/saved[1]['rawFile']).read_bytes()),pages[0])
                self.assertEqual(stopped.exception.code,expected_code)


if __name__=='__main__':unittest.main()
