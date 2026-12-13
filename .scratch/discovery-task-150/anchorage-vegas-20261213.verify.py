"""Verify actual new portal reads and the completed NOLA checkpoint increment."""
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from datetime import date
import json,sys,subprocess,re,ast
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant
from dynamicportal_lookup import parse_application_detail,application_detail
from discovery_checkpoint import render_checkpoint_sql
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212';A=ROOT/'.scratch/discovery-task-150'
names=['anchorage-current','vegas-current','vegas-gis-current','anchorage-number-form','vegas-gis-layer',
 'vegas-gis-dates','vegas-official-status','vegas-date-quality','vegas-date-window','anchorage-address-form',
 'anchorage-report-index','anchorage-november-report','anchorage-november-pdf','anchorage-application-lookup','anchorage-application-detail']
packs={};responses=0;redacted=0
for name in names:
 p=D/name;manifest=_json((p/'manifest.json').read_bytes());previous=None
 for item in manifest:
  raw=(p/item['rawFile']).read_bytes();moment=_instant(item['observedAt'])
  assert _hash(raw)==item['rawHash'] and len(raw)==item['bytes']<=8000000
  assert previous is None or previous<=moment;previous=moment
  assert urlsplit(item['url']).hostname in ('www.muni.org','www.lasvegasnevada.gov','mapdata.lasvegasnevada.gov')
  if item.get('originalBytesPersisted') is False:
   redacted+=1;assert item.get('originalResponseHash')!=item['rawHash']
 responses+=len(manifest);packs[name]=manifest
assert packs['vegas-official-status'][-1]['status']==403 and len(packs['vegas-official-status'])==2
assert packs['vegas-current'][-1]['status']==301 and packs['anchorage-november-report'][-1]['status']==406
assert packs['anchorage-november-pdf'][-1]['status']==200
years=packs['vegas-date-window'][-1]
data=_json((D/'vegas-date-window'/years['rawFile']).read_bytes())
assert not data.get('exceededTransferLimit')
published=[x['attributes']['ISSUE_YR'] for x in data['features'] if x['attributes']['ISSUE_YR']]
assert max(published)=='2022'
count=packs['vegas-date-window'][1]
assert parse_qs(urlsplit(count['url']).query)['where']==["ENTERED_DT LIKE '%-26'"]
assert _json((D/'vegas-date-window'/count['rawFile']).read_bytes())['features'][0]['attributes']['records']==0
pdf=packs['anchorage-november-pdf'][-1];path=D/'anchorage-november-pdf'/pdf['rawFile']
assert _hash(path.read_bytes())=='sha256:91f75b0f93115c18a629b4a3df2c8b30cf7ac4e3d23d50f0f3c20363d075622b'
text=subprocess.run(['pdftotext','-layout',str(path),'-'],capture_output=True,text=True,check=True).stdout
assert text==(D/'anchorage-november.private.txt').read_text()
assert 'Issued:     11/01/2026 - 11/30/2026' in text
permit=next(m[1] for line in text.splitlines() if (m:=re.match(r'^\s*(C\d{2}-\d{3,6})\s+(ChangeUse|BldgAlter)\s+',line)))
lookup=packs['anchorage-application-detail'][-2];detail=packs['anchorage-application-detail'][-1]
assert detail['status']==lookup['status']==200 and detail['method']==lookup['method']=='POST'
assert detail['applicationHash']==_hash(permit.encode()) and detail['sourcePDFHash']==pdf['rawHash']
lookup_body=(D/'anchorage-application-detail'/lookup['rawFile']).read_bytes()
application_detail(lookup_body,lookup['url'],permit)
fields=parse_application_detail((D/'anchorage-application-detail'/detail['rawFile']).read_bytes(),detail['url'],permit)
assert fields['applicationDate'] is None and fields['issuedDateText']=='11/12/2026' and fields['status']=='Complete'
assert not fields['originalContacts'] and fields['contactsTab']==fields['attachments']=='NOT_RUN'
def db(name):return _json((D/(name+'.private.json')).read_bytes())['rows'][0]
before=db('nola-incremental-before')['review'];after=db('nola-incremental-after')['review']
first=db('nola-incremental-apply')['receipt'];repeat=db('nola-incremental-repeat')['receipt']
assert first['checkpointDelta']==first['rawDelta']==1 and repeat==dict(first,checkpointDelta=0,rawDelta=0)
assert before['checkpoint']['revision']==3 and after['checkpoint']['revision']==4 and after['checkpoint']['durable_committed']
assert after['checkpoint']['last_full_scan']==before['checkpoint']['last_full_scan']
assert len(after['pages'])==1 and after['pages'][0]['validHash'] is True and after['receipts']==1 and after['contacts']==0
assert after['checkpoint']['completed_through']==first['completedThrough'] and before['leads']==after['leads']==48
read=_json((A/'nola-incremental-20261213.result.json').read_bytes())
assert read['mode']=='DELTA' and read['since']=='2026-12-07' and read['throughExclusive']=='2026-12-14'
assert read['reads'][0]['recordCount']==16 and read['reads'][0]['candidateCount']==0 and read['requests']==2
tests=(A/'anchorage-vegas-20261213.contacts.txt').read_text();assert 'Ran 675 tests' in tests and tests.rstrip().endswith('OK')
assert 'Workspace verification passed.' in (A/'anchorage-vegas-20261213.workspace.txt').read_text()
files=['scripts/contacts/run_discovery.py','scripts/contacts/dynamicportal_lookup.py',
 'scripts/contacts/test_dynamicportal_lookup.py','scripts/contacts/test_public_pdf_read.py']
for f in files:ast.parse((ROOT/f).read_text())
safe=dict(evidence='OBSERVED',portalResponses=responses,redactedFreshForms=redacted,
 anchorage=dict(originalPDF=True,lookupMatched=True,detailMatched=True,issuedDate='2026-11-12',applicationDate=None,
  status='Complete',contactsInMappedDetail=0,contactsTab='NOT_RUN',attachments='NOT_RUN',newLead=False),
 vegas=dict(latestPublishedIssueYear=2022,source2026EnteredRows=0,currentCityOpportunityCount=None,
  enteredYearAliasInvalid=True,currentStatusPageHTTP=403,contactValuesRead=False),
 nola=dict(mode='DELTA',fromDate='2026-12-07',throughExclusive='2026-12-14',requests=2,applications=16,candidates=0,
  previousRevision=3,nextRevision=4,pageWrites=1,receiptWrites=1,repeatedPageWrites=0,repeatedCheckpointWrites=0,
  originalHashVerified=True,lastFullScanUnchanged=True),archiveLeads=48,newContactValues=0,newBusinessLeads=0,
 contactsTests=675,workspace='PASS',sourceActivations=0,tenantAuthWrites=0,productionWebDeployment=False,
 codeHashes={f:_hash((ROOT/f).read_bytes()) for f in files})
out=json.dumps(safe,indent=2)+'\n';(A/'anchorage-vegas-20261213.actual.json').write_text(out);print(out,end='')
