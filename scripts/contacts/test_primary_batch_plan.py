"""Synthetic DB-shaped bindings, never real people or business records."""
import base64,json,hashlib,os,tempfile,unittest
import io
from contextlib import redirect_stdout
from urllib.parse import parse_qs,urlsplit
from pathlib import Path
from copy import deepcopy
from primary_batch_plan import plan_primary_batch,write_private_plan,main
import primary_batch_plan
from primary_archive_sql import STRUCTURED_SOURCES
from primary_source_rows import NYC,SEATTLE,CHICAGO

REF='cqgahycxekkmjgowwldo';ORG='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE';ACTOR='system:task150:primary-batch-fixture'
def digest(b):return 'sha256:'+hashlib.sha256(b).hexdigest()
def structured(key=NYC,sid=1):
 endpoint,policy,recipe=STRUCTURED_SOURCES[key]
 return dict(id=sid,key=key,version=2,kind='APPLICATION',status='VERIFIED',permission='PUBLIC_READ',
  endpoint=endpoint,permissionUrl=policy,configuration={'primaryContactRecipe':deepcopy(recipe)})
def target(source,lead=1):
 rid={NYC:'B00000001-I1',SEATTLE:'7000000-CN',CHICAGO:'100000001'}.get(source['key'],'0001')
 return dict(sourceId=source['id'],sourceVersion=source['version'],leadId=lead,leadKey='US:FIXTURE:LEAD:'+str(lead),
  regionKey='US:NY:CITY:NEW_YORK_CITY',renovationRecordId=100+lead,
  addressNeedle='100 Fictional St',unitNeedle=None,
  parentRecord=dict(id=100+lead,recordId=rid,sourceId=source['id'],sourceVersion=source['version'],sourceKey=source['key'],
   rawHash='sha256:'+'a'*64,address='100 Fictional St',unit=None,appliedOn='2010-01-01'))
def registry(sources):
 regions=[dict(id=1,key='US:NY:CITY:NEW_YORK_CITY'),dict(id=2,key='US:TX:CITY:AUSTIN'),dict(id=3,key='US:ND:CITY:FARGO')]
 return dict(projectRef=REF,sources=sources,regions=regions,
  routes=[dict(regionId=r['id'],sourceId=s['id'],purpose='CONTACT') for r in regions for s in sources])
def plan(r,targets,**kw):return plan_primary_batch(r,targets,project_ref=REF,organization=ORG,actor=ACTOR,**kw)

class PrimaryBatchPlanTest(unittest.TestCase):
 def test_missing_parent_site_can_only_use_byte_verified_original_proof(self):
  import base64
  from primary_parent_site import derive_parent_site
  s=structured();t=target(s);t['parentRecord']['address']=None
  raw=json.dumps([dict(job_filing_number=t['parentRecord']['recordId'],house_no='100',street_name='Fictional St',borough='Brooklyn')]).encode()
  s['url']=s['endpoint'];r=registry([s])
  parent=dict(id=t['renovationRecordId'],source_id=s['id'],source_record_id=t['parentRecord']['recordId'],
   source_url=s['endpoint'],observed_at='2026-12-01T00:00:00Z',permission_status='PUBLIC_READ',permission_url=s['permissionUrl'],
   raw_hash='sha256:'+hashlib.sha256(raw).hexdigest(),address=None,unit=None,raw_payload=dict(format='http-response-bytes-base64-v1',body=base64.b64encode(raw).decode()))
  t['parentRecord']['rawHash']=parent['raw_hash']
  t['originalSiteProof']=dict(parent=parent,proof=derive_parent_site(r,parent))
  p=plan(r,[t]);e=p['entries'][0]
  self.assertEqual(e['action'],'READY_MANIFEST')
  self.assertIsNone(e['manifest']['binding']['parentRecord']['address'])
  self.assertEqual(e['manifest']['binding']['addressNeedle'],'100 Fictional St')
  self.assertEqual(e['manifest']['binding']['originalSiteProof'],t['originalSiteProof'])
  for change in (lambda x:x['originalSiteProof']['parent'].update(id=999),
   lambda x:x['originalSiteProof']['proof'].update(address='200 Fictional St'),
   lambda x:x.update(addressNeedle='200 Fictional St'),
   lambda x:x.update(unitNeedle='2')):
   bad=deepcopy(t);change(bad)
   with self.assertRaises(ValueError):plan(r,[bad])
 def test_three_structured_recipes_use_existing_exact_requests_no_date_cutoff(self):
  sources=[structured(k,i+1) for i,k in enumerate((NYC,SEATTLE,CHICAGO))]
  r=plan(registry(sources),[target(s,i+1) for i,s in enumerate(sources)])
  self.assertEqual(r['counts'],{'READY_MANIFEST':3})
  for item in r['entries']:
   b=item['manifest']['binding'];self.assertIn('$where',parse_qs(urlsplit(b['url']).query))
   self.assertEqual(b['actorKey'],ACTOR);self.assertEqual(b['parentRecord']['appliedOn'],'2010-01-01')
   self.assertNotIn('surfaces',b);self.assertFalse(item['originalSurfacesComplete'])
  self.assertEqual(r['networkRequests'],0);self.assertEqual(r['cloudWrites'],0)
 def test_missing_recipe_and_denied_source_are_pending_not_no_contacts(self):
  a=structured();a['configuration']={};b=structured(SEATTLE,2);b['status']='PAUSED'
  r=plan(registry([a,b]),[target(a),target(b,2)])
  self.assertEqual([e['action'] for e in r['entries']],['REVIEW_PRIMARY_RECIPE','WAIT_SOURCE_ACCESS'])
  self.assertTrue(all('manifest' not in e for e in r['entries']))
  self.assertFalse(r['allReady']);self.assertTrue(all(e['contactCount'] is None for e in r['entries']))
 def test_missing_parent_address_is_pending_without_blocking_other_ready_target(self):
  s=structured();a=target(s,1);a['addressNeedle']=None;a['parentRecord']['address']=None
  b=target(s,2);r=plan(registry([s]),[b,a])
  self.assertEqual(r['counts'],{'READY_MANIFEST':1,'REVIEW_PARENT_SITE':1})
  self.assertEqual(r['entries'][0]['action'],'REVIEW_PARENT_SITE')
  self.assertIsNone(r['entries'][0]['contactCount']);self.assertNotIn('manifest',r['entries'][0])
  self.assertEqual(r['entries'][1]['action'],'READY_MANIFEST')
 def test_missing_parent_address_may_not_borrow_derived_site(self):
  for null_key in ('parent','target'):
   s=structured();t=target(s)
   if null_key=='parent':t['parentRecord']['address']=None
   else:t['addressNeedle']=None
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_PARENT_SITE'):plan(registry([s]),[t])
 def test_region_and_exact_latest_source_route_required(self):
  s=structured();t=target(s);r=registry([s]);r['routes']=[]
  self.assertEqual(plan(r,[t])['entries'][0]['action'],'REVIEW_REGION_ROUTE')
  t['regionKey']='US:TX:CITY:NOT_REGISTERED'
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_REGION'):plan(r,[t])
  t=target(s);r=registry([s]);r['routes']=[dict(sourceId=1,regionId=2,purpose='CONTACT')]
  self.assertEqual(plan(r,[t])['entries'][0]['action'],'REVIEW_REGION_ROUTE')
  r['routes']=[dict(sourceId=1,regionId=1,purpose='DIRECTORY')]
  self.assertEqual(plan(r,[t])['entries'][0]['action'],'REVIEW_REGION_ROUTE')
 def test_source_old_version_route_does_not_authorize_current_source(self):
  s=structured();old=deepcopy(s);old.update(id=2,version=1)
  r=registry([s,old]);r['routes']=[dict(sourceId=2,regionId=1,purpose='CONTACT')]
  self.assertEqual(plan(r,[target(s)])['entries'][0]['action'],'REVIEW_REGION_ROUTE')
 def test_source_drift_and_parent_mismatch_reject(self):
  s=structured();t=target(s)
  for change in [lambda r,ts:r['sources'].append(dict(s,id=2,version=3)),
   lambda r,ts:ts[0].update(renovationRecordId=999),
   lambda r,ts:ts[0]['parentRecord'].update(sourceKey=SEATTLE),
   lambda r,ts:ts[0]['parentRecord'].update(sourceVersion=99),
   lambda r,ts:ts[0].update(addressNeedle='200 Other St'),
   lambda r,ts:ts[0].update(unitNeedle='Suite 200')]:
   r=registry([deepcopy(s)]);ts=[deepcopy(t)];change(r,ts)
   with self.subTest(change=str(change)):
    with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(r,ts)
 def test_historical_parent_version_preserved_and_current_recipe_selected(self):
  s=structured();old=deepcopy(s);old.update(id=20,version=1)
  t=target(s);t['parentRecord'].update(sourceId=20,sourceVersion=1)
  p=plan(registry([s,old]),[t])['entries'][0]['manifest']
  self.assertEqual(p['binding']['sourceId'],1);self.assertEqual(p['binding']['parentRecord']['sourceId'],20)
 def test_deterministic_dedup_and_conflicts(self):
  s=structured();a=target(s,2);b=target(s,1)
  one=plan(registry([s]),[a,b,deepcopy(b)]);two=plan(registry([s]),[b,a])
  self.assertEqual(one['entries'],two['entries']);self.assertEqual(one['duplicatesSkipped'],1)
  changed=deepcopy(b);changed['url']='https://other.example.org/guess'
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(registry([s]),[b,changed])
 def test_scope_actor_and_personal_override_reject(self):
  s=structured();r=registry([s]);t=target(s)
  cases=[dict(project_ref='wrong',organization=ORG,actor=ACTOR),
   dict(project_ref=REF,organization='some-tenant',actor=ACTOR),dict(project_ref=REF,organization=ORG,actor='person@example.org')]
  for args in cases:
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan_primary_batch(r,[t],**args)
  t['actorKey']='system:other'
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(r,[t])
 def test_recipe_drift_and_guessed_url_rejected_by_existing_exact_contract(self):
  s=structured();t=target(s);s['configuration']['primaryContactRecipe']['idField']='different_id'
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(registry([s]),[t])
  s=structured();t=target(s);t['url']='https://data.cityofnewyork.us/resource/wrong.json'
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(registry([s]),[t])
 def test_duplicate_registry_ids_or_versions_do_not_choose_arbitrary_source(self):
  s=structured()
  for other in [dict(s,key=SEATTLE),dict(s,id=2)]:
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(registry([s,other]),[target(s)])
 def tdlr(self):
  original=structured(sid=1);t=target(original)
  original['key']='TX-AUSTIN-PLAN-REVIEW';original['configuration']={}
  t['parentRecord'].update(sourceKey=original['key'],recordId='12345678')
  t['regionKey']='US:TX:CITY:AUSTIN'
  s=dict(id=9,key='contact:tdlr-tenant',version=2,kind='CONTACT',status='VERIFIED',permission='PUBLIC_READ',
   permissionUrl='https://www.tdlr.texas.gov/',endpoint=None,
   configuration={'primaryContactRecipe':dict(kind='TDLR_TABS',contacts='EXPLICIT_ROLE_SECTIONS',noConfidenceCalculation=True)})
  body=b'<dt>Project Number:</dt><dd>TABS2027009999</dd><dt>Location Address:</dt><dd>100 Fictional St</dd>'
  d=dict(sourceId=9,sourceVersion=2,recordId='TABS2027009999',url='https://www.tdlr.texas.gov/TABS/Projects/TABS2027009999',
   rawHash=digest(body),bodyBase64=base64.b64encode(body).decode(),observedAt='2020-01-01T00:00:00Z',status=200,permission='PUBLIC_READ')
  t.update(sourceId=9,sourceVersion=2,publishedDocument=d)
  return registry([original,s]),t
 def test_tdlr_needs_real_exact_published_document(self):
  r,t=self.tdlr();ready=plan(r,[t])['entries'][0]
  self.assertEqual(ready['action'],'READY_MANIFEST')
  self.assertEqual(ready['manifest']['binding']['recordNeedle'],'TABS2027009999')
  self.assertEqual(ready['manifest']['binding']['parentRecord']['recordId'],'12345678')
  t.pop('publishedDocument');p=plan(r,[t])['entries'][0]
  self.assertEqual(p['action'],'REVIEW_PUBLISHED_DOCUMENT');self.assertNotIn('manifest',p)
 def test_repeated_role_labels_do_not_conflict_with_document_identity(self):
  r,t=self.tdlr();doc=t['publishedDocument'];body=base64.b64decode(doc['bodyBase64'])
  body+=b'<section><dl><dt>Name:</dt><dd>Fixture Tenant</dd><dt>Phone:</dt><dd>2125550140</dd></dl></section>'
  body+=b'<section><dl><dt>Name:</dt><dd>Different Fixture Owner</dd><dt>Phone:</dt><dd>2125550141</dd></dl></section>'
  doc.update(rawHash=digest(body),bodyBase64=base64.b64encode(body).decode())
  self.assertEqual(plan(r,[t])['entries'][0]['action'],'READY_MANIFEST')
  self.assertEqual(primary_batch_plan.document_identity(body),
   {'project number':'TABS2027009999','location address':'100 Fictional St'})
 def test_identity_field_conflicts_still_fail_closed(self):
  for label,value in [('Project Number','TABS2027008888'),('Location Address','200 Other St')]:
   r,t=self.tdlr();doc=t['publishedDocument'];body=base64.b64decode(doc['bodyBase64'])
   body+=('<dt>'+label+':</dt><dd>'+value+'</dd>').encode()
   doc.update(rawHash=digest(body),bodyBase64=base64.b64encode(body).decode())
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_DOCUMENT_IDENTITY_CONFLICT'):primary_batch_plan.document_identity(body)
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(r,[t])
 def test_tdlr_wrong_hash_url_or_parent_site_cannot_qualify(self):
  for change in [lambda t:t['publishedDocument'].update(rawHash='sha256:'+'0'*64),
   lambda t:t['publishedDocument'].update(url='https://www.tdlr.texas.gov/TABS/Projects/TABS2027008888'),
   lambda t:t['publishedDocument'].update(bodyBase64=base64.b64encode(b'<p>100 Other St</p>').decode()),
   lambda t:t['publishedDocument'].update(sourceId=1),
   lambda t:t['publishedDocument'].update(complete=False),
   lambda t:t['publishedDocument'].update(truncated=True)]:
   r,t=self.tdlr();change(t)
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(r,[t])
 def test_fargo_without_report_and_unknown_recipe_do_not_generate_guesses(self):
  s=structured();s['key']='us-nd-fargo-commercial-plan-reviews';s['configuration']['primaryContactRecipe']={'kind':'FARGO_PERMIT'}
  t=target(s);r=plan(registry([s]),[t]);self.assertEqual(r['entries'][0]['action'],'REVIEW_REPORT_PROOF')
  s['configuration']['primaryContactRecipe']={'kind':'NOLA_PERMIT'}
  r=plan(registry([s]),[t]);self.assertEqual(r['entries'][0]['action'],'REVIEW_PRIMARY_ADAPTER')
 def test_real_shape_fargo_proof_reused_without_network_or_visible_number(self):
  from fargo_primary_binding import HEADERS,ENDPOINT,PERMISSION_URL
  body=('<table><tr>'+''.join('<th>'+h+'</th>' for h in HEADERS)+'</tr><tr>'
   '<td><a href="PrmtView.aspx?ref=FAKE1">2612-9999-NEWC</a></td><td>100 Fictional St</td>'
   +''.join('<td>'+x+'</td>' for x in ['12/01/2026','New Building','New bakery','','','','',''])+'</tr></table>').encode()
  source=dict(id=8,key='us-nd-fargo-commercial-plan-reviews',version=4,kind='APPLICATION',status='VERIFIED',permission='PUBLIC_READ',
   endpoint=ENDPOINT,permissionUrl=PERMISSION_URL,configuration=dict(primaryContactRecipe=dict(kind='FARGO_PERMIT',detailLink='EXACT_REPORT_PROJECT_ANCHOR'),
    scanRecipe=dict(platform='HTML_TABLE',select=HEADERS,tableIndex=0)))
  t=target(source);t.update(regionKey='US:ND:CITY:FARGO')
  t['parentRecord'].update(recordId='2612-9999-NEWC',rawHash=digest(body))
  report=dict(archiveRecordId=t['parentRecord']['id'],sourceId=8,sourceVersion=4,status=200,url=ENDPOINT,
   rawHash=digest(body),observedAt='2020-01-01T00:00:00Z',bodyBase64=base64.b64encode(body).decode())
  t['fargoReport']=report;r=plan(registry([source]),[t]);e=r['entries'][0]
  self.assertEqual(e['action'],'READY_MANIFEST')
  self.assertEqual(e['manifest']['binding']['url'],'https://permits.fargond.gov/PrmtView.aspx?ref=FAKE1')
  self.assertEqual(e['manifest']['binding']['fargoReport'],report)
  t['fargoReport']['rawHash']='sha256:'+'0'*64
  with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_'):plan(registry([source]),[t])
 def test_private_exclusive_writer_and_cli_print_only_counts(self):
  s=structured();r=plan(registry([s]),[target(s)])
  with tempfile.TemporaryDirectory() as td:
   out=Path(td)/'private-plan';summary=write_private_plan(r,out)
   self.assertEqual(out.stat().st_mode&0o777,0o700)
   files=list(out.iterdir());self.assertTrue(files)
   self.assertTrue(all(p.stat().st_mode&0o777==0o600 for p in files))
   self.assertEqual(summary['counts'],{'READY_MANIFEST':1});self.assertNotIn('entries',summary)
   with self.assertRaises(FileExistsError):write_private_plan(r,out)
   self.assertEqual(len(list(out.glob('manifest-*.private.json'))),1)
   inputfile=Path(td)/'input.private.json';inputfile.write_text(json.dumps(dict(projectRef=REF,organization=ORG,actor=ACTOR,
    registry=registry([s]),targets=[target(s)])));inputfile.chmod(0o600)
   cliout=io.StringIO()
   with redirect_stdout(cliout):main(['--input',str(inputfile),'--output-directory',str(Path(td)/'cli-plan')])
   summary=json.loads(cliout.getvalue());self.assertEqual(summary['counts'],{'READY_MANIFEST':1})
   self.assertNotIn('Fictional',cliout.getvalue());self.assertNotIn('leadKey',cliout.getvalue())
   inputfile.chmod(0o644)
   with self.assertRaisesRegex(ValueError,'PRIMARY_BATCH_PRIVATE_INPUT_PERMISSIONS'):
    main(['--input',str(inputfile),'--output-directory',str(Path(td)/'denied')])
   self.assertFalse((Path(td)/'denied').exists())
