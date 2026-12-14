"""Replay actual same-application/map/full-site binding without printing values."""
from pathlib import Path
from collections import Counter
from datetime import date
import json,sys,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash
from primary_application_fields import Document
from primary_backfill import normalize
from little_rock_application_fields import review_cohort
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def capture(folder):
 p=D/folder;items=json.loads((p/'manifest.json').read_bytes())
 for i in items:
  raw=(p/i['rawFile']).read_bytes();assert _hash(raw)==i['rawHash'] and len(raw)==i['bytes']
 return p,items
p,items=capture('little-rock-window');pages=[i for i in items if i.get('kind')=='WINDOW_APPLICATION_PAGE']
rows=[f['attributes'] for i in pages for f in json.loads((p/i['rawFile']).read_bytes())['features']]
assert len(rows)==1137 and len(pages)==3
reviews=review_cohort(rows,date(2026,11,15),date(2026,12,15))
assert len(reviews)==329 and Counter(i['status'] for i in reviews)==dict(EXCLUDED=321,NEEDS_REVIEW=8)
selected=next(i for i in json.loads((p/'shop-term-candidates.private.json').read_bytes()) if i['page']==2 and i['index']==161)
row=json.loads((p/pages[1]['rawFile']).read_bytes())['features'][161]['attributes'];assert row==selected['attributes']
detail,items=capture('little-rock-application-detail');result=items[-1];assert result['status']==200
root=Document((detail/result['rawFile']).read_bytes()).root
prefix='ctl00_ctl00_ContentPlaceHolder1_middlecolumn_ApplicationDetailControl1_TabContainer1_ApplicationDetailTab_'
def field(label):
 nodes=[n for n in root.walk() if n.tag=='span' and n.attrs.get('id')==prefix+label]
 assert len(nodes)==1
 return nodes[0].text()
assert field('LabelApplicationNumber')==row['PermitNumber']
assert normalize(field('LabelSiteLocation'))==normalize(' '.join(row[k] for k in ('PropertyAddress','PropertyCity','PropertyState','PropertyZip')))
assert re.search(r'restroom',field('LabelDescriptionOfWork'),re.I)
assert field('LabelMilestone')=='REVIEW'
roles,items=capture('little-rock-original-roles');r=items[-1];assert r['status']==200
facts=[i['attributes'] for i in json.loads((roles/r['rawFile']).read_bytes())['features']]
assert len(facts)==6 and len({i['PermitNumber'] for i in facts})==3
assert all(all(i.get(k) for k in ('Contractor','ContractorTrade','LICENSENUMBER')) for i in facts)
print(json.dumps(dict(evidence='OBSERVED',rows=1137,uniquePermits=329,states=dict(Counter(i['status'] for i in reviews)),
 applicationDateField='AppDate',dateSemantics='SOURCE_NOMINAL_DAY_NOT_ISSUED_OR_UPDATED',
 actualDetailRequests=4,exactApplicationBound=True,fullPublishedSiteBound=True,detailStatus='REVIEW',
 mappedDedicatedRoleRows=6,mappedRole='CONTRACTOR',buyerAuthority='UNKNOWN',
 detailsHaveNoMappedApplicationDate=True,contactFieldsInMappedDetail='NONE',contactsTab='NO_VISIBLE_LINKS',
 attachmentReadStatus='NOT_RUN',sameStoreSignCheck='NOT_RUN',signageNeed='UNKNOWN',
 newQualifiedLeads=0,newPhoneEmailChannels=0,cloudWrites=0,detailHash=result['rawHash']),sort_keys=True))
