"""Read-only, no-network original-surface audit. Never output contact values."""
from pathlib import Path
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import urlsplit
import json,re,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_application_fields import Document,extract_application_fields,fargo_detail_link
from primary_backfill import normalize
from html_report_scan import parse_report
from fargo_primary_binding import verify_fargo_primary_binding
import base64

P=ROOT/'private/discovery-contact-review-20261205'
A=ROOT/'.scratch/discovery-task-150'
def digest(b):return 'sha256:'+sha256(b).hexdigest()
def raw(directory,item):
 assert re.fullmatch('[a-f0-9]{64}[.]response',item['rawFile'])
 b=(directory/item['rawFile']).read_bytes()
 assert digest(b)==item['rawHash'] and item['status']==200
 return b
def manifest(directory,pin):
 b=(directory/'manifest.json').read_bytes();assert digest(b)==pin
 return json.loads(b)

registry_path=P/'incremental-refresh-20261212/registry-after-catalog.private.json'
registry=json.loads(registry_path.read_bytes())['rows'][0]['registry']
source=max((s for s in registry['sources'] if s['key']=='us-nd-fargo-commercial-plan-reviews'),key=lambda s:s['version'])
assert (source['id'],source['version'],source['permission'],source['status'])==(338,4,'PUBLIC_READ','VERIFIED')
assert source['configuration']['primaryContactRecipe']['detailLink']=='EXACT_REPORT_PROJECT_ANCHOR'
directory=P/'task150-fargo-v3-first-20261208/c477a681161dd5911229b9df'
m=manifest(directory,'sha256:8ffa9d49545f022c653d4218382ef28f71a01d349892e4d82ea4ea8ef52dca58')
report=next(r for r in m if r.get('page')==1)
b=raw(directory,report)
rows=parse_report(b,source['configuration']['scanRecipe']['select'])
row=next(r for r in rows if r['Project']=='2612-0165-NEWC')
url=fargo_detail_link(b,row['Project'])
directory=P/'task150-fargo-sign-and-detail-20261208'
m=manifest(directory,'sha256:faa316e9ac898055883e06e6f29b52210ba53ba81b9e41d354274d14e2c266b4')
detail=next(r for r in m if r['url']==url)
body=raw(directory,detail)
assert digest(body)=='sha256:ead17e70e4a0ad2e4f8b9be546a99b8e6fc91e0942e1e8cca6780ddb41424482'
document=Document(body).root
visible=normalize(document.text())
assert normalize(row['Project']) not in visible and normalize(row['Address']) in visible
parsed=extract_application_fields(body,page_url=url,kind='FARGO_PERMIT')
assert len(parsed['subjects'])==1 and parsed['subjects'][0]['role']=='CONTRACTOR'
assert parsed['subjects'][0]['phone'] and parsed['subjects'][0]['email']
assert not parsed['attachments'] and 'Existing Documents' not in document.text()
assert not any('DocRedirect' in n.attrs.get('onclick','') for n in document.walk())
assert b'function callPrint(elem)' in body and b'elem.cloneNode(true)' in body
class StateNames(HTMLParser):
 def __init__(self):super().__init__();self.names=[]
 def handle_starttag(self,t,a):
  p=dict(a)
  if t=='input' and p.get('type','').lower()=='hidden' and p.get('name','').startswith('__') and p.get('value'):
   self.names.append(p['name'])
state=StateNames();state.feed(body.decode());assert len(state.names)==3
nyc=json.loads((A/'primary-source-fields-20261209.json').read_text())['sources']['NYC']
assert nyc['fieldCount']==95 and nyc['attachmentOrContactLinkFields']==[]
tests=(A/'primary-gap-20261213.tests.txt').read_text()
assert 'Ran 36 tests' in tests and tests.rstrip().endswith('OK')
snapshot_path=P/'incremental-refresh-20261212/fargo-primary-binding-before.private.json'
snapshot_bytes=snapshot_path.read_bytes()
assert digest(snapshot_bytes)=='sha256:db18d03534bbaaac991f0fecc1d50482a2eabd6a40521a7d2306deb7985533cb'
snapshot=json.loads(snapshot_bytes)['rows'][0]['fargo']
assert snapshot['projectRef']=='cqgahycxekkmjgowwldo' and snapshot['organization']=='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
s=max((s for s in snapshot['sources'] if s['source_key']==source['key']),key=lambda s:s['source_version'])
assert (s['id'],s['source_version'],s['status'],s['permission_status'])==(338,4,'VERIFIED','PUBLIC_READ')
assert s['configuration']==source['configuration'] and s['api_endpoint']==source['endpoint']
parent=snapshot['parent'];lead=snapshot['lead'];detail=snapshot['documents'][0]
assert parent['id']==lead['renovation_record_id']==117 and len(snapshot['documents'])==1
report_body=base64.b64decode(parent['raw_payload']['body'],validate=True)
detail_body=base64.b64decode(detail['raw_payload']['body'],validate=True)
assert digest(report_body)==parent['raw_hash'] and digest(detail_body)==detail['raw_hash']
binding=dict(sourceId=338,sourceVersion=4,regionKey='US:ND:CITY:FARGO',renovationRecordId=parent['id'],
 parentRecord=dict(id=parent['id'],recordId=parent['source_record_id'],rawHash=parent['raw_hash'],sourceId=338,sourceVersion=4),
 recordNeedle=parent['source_record_id'],addressNeedle=lead['address'],unitNeedle=lead['unit'])
report_proof=dict(archiveRecordId=parent['id'],sourceId=338,sourceVersion=4,status=200,body=report_body,
 rawHash=parent['raw_hash'],observedAt=parent['observed_at'],url=parent['source_url'])
proof=verify_fargo_primary_binding(source,binding,report_proof,detail_body,detail['source_url'],detail['raw_hash'])
assert proof['recordBindingVerified'] and not proof['visibleRecordNeedleRequired']
newtests=(A/'primary-gap-20261213.green.txt').read_text()
assert 'Ran 9 tests' in newtests and newtests.rstrip().endswith('OK')
safe=dict(evidence='OBSERVED_OFFLINE',scope='EXISTING_ORIGINAL_SURFACES_NOT_NEW_CONTACT_DISCOVERY',
 registrySnapshotHash=digest(registry_path.read_bytes()),
 fargo=dict(sourceId=338,sourceVersion=4,savedReportObservedAt=report['observedAt'],
  exactPublishedDetailLinked=True,exactOriginalAddressBound=True,visibleProjectNumberFound=False,
  currentGenericVisibleNeedleGate='REJECTS_REAL_ORIGINAL',originalRole='CONTRACTOR',
  originalSubjectCount=1,existingPhoneFields=1,existingEmailFields=1,
  visibleAttachmentLinks=0,visibleDocumentControls=0,printControl='CLONES_EXISTING_DOM',
  nonemptyOpaqueStateFieldCount=3,opaqueValuesPrinted=False,
  rawHash=digest(body),newContacts=0),
 nyc=dict(savedMetadataFields=95,publishedExactDetailOrAttachmentLinkFields=0,
  detail='NOT_RUN',contacts='NOT_RUN',attachments='NOT_RUN'),
 sourceParentProof=dict(databaseSnapshotHash=digest(snapshot_bytes),parentRecordId=117,
  databaseStoredBytesVerified=True,structuralProofAccepted=True,proofFingerprint=proof['fingerprint'],
  databaseWrites=0,runnerIntegration='ROOT_OWNED_NOT_VERIFIED_HERE'),
 nextAction='INTEGRATE_FARGO_ONLY_REPORT_ANCHOR_PROOF_IN_DOCUMENT_RUNNER_AND_BACKFILL',
 transportRequests=0,cloudWrites=0,newLeadCount=0,newContactCount=0,tests=36,newBindingTests=9)
text=json.dumps(safe,indent=2)+'\n'
(A/'primary-gap-20261213.json').write_text(text)
print(text,end='')
