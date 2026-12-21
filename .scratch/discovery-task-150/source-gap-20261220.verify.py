"""Replay real public entry controls, no HTTP or personal original values."""
from pathlib import Path
from urllib.parse import urljoin
from urllib.robotparser import RobotFileParser
from datetime import datetime,timezone
import json,sys,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash
from primary_application_fields import Document
PRIVATE=ROOT/'private/discovery-contact-review-20261205'
P=PRIVATE/'source-gap-20261220-huntington';M=P/'manifest.json'
PIN='sha256:ab583fb7e941cb9924ee1b983bc3aa1c658791d94561d160e759a62ab17855b8'
manifest=json.loads(M.read_bytes());assert len(manifest)==2
assert P.stat().st_mode&0o077==0
previous=None
for item in manifest:
 path=P/item['rawFile'];assert path.is_file() and not path.is_symlink() and path.stat().st_mode&0o077==0
 body=path.read_bytes();assert _hash(body)==item['rawHash'] and len(body)==item['bytes']
 moment=datetime.fromisoformat(item['observedAt']);assert moment.tzinfo and moment.utcoffset().total_seconds()==0 and moment<=datetime.now(timezone.utc)
 assert previous is None or moment>=previous;previous=moment
robot,page=manifest;assert robot['kind']=='ROBOTS' and robot['status']==404
assert robot['url']=='https://cityofhuntingtonwv.nwerp.tylerapp.com/robots.txt'
assert page['kind']=='REGISTERED_PUBLIC_ENTRY' and page['status']==200 and page['rawHash']==PIN
assert page['url']=='https://cityofhuntingtonwv.nwerp.tylerapp.com/nwprod/eSuite.Permits/'
rules=RobotFileParser();rules.parse(['User-agent: *','Disallow:']);assert rules.can_fetch('SignFlow-public-source-review',page['url'])
raw=(P/page['rawFile']).read_bytes();root=Document(raw).root;nodes=list(root.walk())
selects=[n for n in nodes if n.tag=='select' and n.attrs.get('id')=='ctl00_ctl00_Content_DefaultContent_ddlPermitType']
assert len(selects)==1
options=[n.text() for n in selects[0].walk() if n.tag=='option' and n.text()]
assert len(options)==14 and options[0]=='Certificate of Occupancy' and all(v.startswith('Residential ') for v in options[1:])
fields=[n for n in nodes if n.tag=='input' and n.attrs.get('type')!='hidden']
assert sum(n.attrs.get('type')=='password' for n in fields)==1
assert {n.attrs.get('id') for n in fields if n.attrs.get('type')=='text'}=={
 'ctl00_ctl00_Content_DefaultContent_contractorLogin_UserName',
 'ctl00_ctl00_Content_DefaultContent_txtPermitNumber'}
assert any(n.attrs.get('id')=='ctl00_ctl00_Content_DefaultContent_btnSearch' for n in fields)
# Exact selector/type drift must fail; never expand to a different public surface.
def permitted_shape(b):
 doc=Document(b).root
 sels=[n for n in doc.walk() if n.tag=='select' and n.attrs.get('id')=='ctl00_ctl00_Content_DefaultContent_ddlPermitType']
 return len(sels)==1 and [n.text() for n in sels[0].walk() if n.tag=='option' and n.text()]==options
assert permitted_shape(raw)
assert not permitted_shape(raw.replace(b'Certificate of Occupancy',b'Commercial Renovation'))
assert not permitted_shape(raw.replace(b'ctl00_ctl00_Content_DefaultContent_ddlPermitType',b'OTHER_CONTROL'))
entry=json.loads((ROOT/'.scratch/discovery-task-150/source-gap-20261220.entry.json').read_bytes())
missoula=json.loads((ROOT/'.scratch/discovery-task-150/source-gap-20261220.missoula.json').read_bytes())
assert entry['requests']==2 and entry['rawHash']==PIN and entry['recordCount'] is None and entry['contactCount'] is None
assert missoula['outcome']=='UNAVAILABLE_NOT_ZERO' and missoula['errorClass']=='URLError' and missoula['requests']==1 and missoula['http']==[]
print(json.dumps(dict(evidence='OBSERVED',scope='REGISTERED_PUBLIC_SOURCE_REVIEW_NO_RECORD_SEARCH',
 huntington=dict(sourceId=109,sourceVersion=1,requests=2,robotsStatus=404,entryStatus=200,entryHash=PIN,
  publicPermitTypeOptions=14,residentialOptions=13,certificateOfOccupancyOptions=1,
  commercialRenovationTypeObserved=False,dateRangeControlObserved=False,applicantDetailsRead=False,
  contactTab='NOT_RUN',attachments='NOT_RUN',permission='REVIEW_REQUIRED',
  stage='COMMERCIAL_APPLICATION_SEARCH_NOT_ESTABLISHED',recordCount=None,contactCount=None),
 missoula=dict(sourceId=60,sourceVersion=1,requestAttempts=1,httpResponses=0,reason='ROBOTS_TRANSPORT_UNAVAILABLE',
  actualURLRead=None,detailStatus='NOT_RUN',contactStatus='NOT_RUN',attachments='NOT_RUN',recordCount=None,contactCount=None),
 newSources=0,newLeads=0,newContactChannels=0,cloudWrites=0,rawValuesPrinted=False,
 noLoginOrPost=True,robotsOrHTTPDenialsRetried=False,offlineReplayPassed=True),sort_keys=True))
