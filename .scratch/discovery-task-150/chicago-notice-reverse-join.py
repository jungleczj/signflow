"""Current BACP notices -> exact address construction query.

Payment day is never called permit filing day. Owner names are not extracted
or emitted. This prepares/runs two bounded official SODA reads, no cloud writes.
"""
from pathlib import Path
from html.parser import HTMLParser
import datetime as dt
import hashlib
import importlib.util
import json
import os
import re

ROOT=Path(__file__).resolve().parents[2]
SRC=ROOT/'private/discovery-contact-review-20261205/task150-public-form-review/chicago-bacp/liquor-applications.response'
OUT=ROOT/'private/discovery-contact-review-20261205/task150-chicago-identity'


class Rows(HTMLParser):
    def __init__(self):super().__init__();self.cells=[];self.rows=[];self.text=None;self.links=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='tr':self.cells=[];self.links=[]
        if tag in ('td','th'):self.text=''
        if tag=='a' and a.get('href'):self.links.append(a['href'])
    def handle_data(self,value):
        if self.text is not None:self.text+=value
    def handle_endtag(self,tag):
        if tag in ('td','th') and self.text is not None:self.cells.append(re.sub(r'\s+',' ',self.text).strip());self.text=None
        if tag=='tr' and self.cells:self.rows.append((self.cells,self.links))


parser=Rows();parser.feed(SRC.read_text())
assert parser.rows[0][0][:3]==['Legal Name','Doing Business As','Address']
notices=[];clauses=[]
for cells,links in parser.rows[1:]:
    if len(cells)!=6:continue
    try:payment=dt.datetime.strptime(cells[4],'%m/%d/%Y').date()
    except ValueError:continue
    address=cells[2]
    # Unit stays in original evidence. A query address is only building scope.
    match=re.match(r'^(\d+)\s+([NSEW])\s+(.+?)(?:,|$)',address,re.I)
    if not match:continue
    number,direction,street=match.groups();street=re.sub(r'\s+',' ',street).upper().strip()
    street=re.sub(r'\b(STREET|AVENUE|BOULEVARD|ROAD|DRIVE|COURT|PLACE)\b',lambda x:{'STREET':'ST','AVENUE':'AVE','BOULEVARD':'BLVD','ROAD':'RD','DRIVE':'DR','COURT':'CT','PLACE':'PL'}[x[1]],street)
    if not re.fullmatch(r'[A-Z0-9 .-]{2,65}',street):continue
    clause="(street_number="+number+" AND street_direction='"+direction.upper()+"' AND street_name='"+street.replace("'","''")+"')"
    clauses.append(clause)
    notices.append({'legalName':cells[0],'tradeName':cells[1],'address':address,'streetNumber':number,'direction':direction.upper(),'street':street,'applicationType':cells[3],'paymentDay':payment.isoformat(),'ownershipLinks':links})
assert notices and len(notices)<=100
private=OUT/'parsed-notices.local.json'
payload=json.dumps({'source':'https://webapps1.chicago.gov/bacplicenseapplications/liquor','sourceHash':'sha256:'+hashlib.sha256(SRC.read_bytes()).hexdigest(),'dateSemantics':'PAYMENT_DAY_NOT_INITIAL_FILING','notices':notices},indent=2)
if private.exists():assert private.read_text()==payload
else:
    with os.fdopen(os.open(private,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as file:file.write(payload)
print(json.dumps({'noticesParsed':len(notices),'uniqueAddresses':len(set(clauses)),'paymentRange':[min(r['paymentDay'] for r in notices),max(r['paymentDay'] for r in notices)],'dateSemantics':'PAYMENT_DAY','ownerNamesEmitted':0}),flush=True)
spec=importlib.util.spec_from_file_location('chicago_fetch',ROOT/'.scratch/discovery-task-150/fetch-chicago-identity.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
where="application_start_date >= '2026-11-07T00:00:00' AND application_start_date < '2026-12-07T00:00:00' AND permit_type='PERMIT - RENOVATION/ALTERATION' AND ("+' OR '.join(sorted(set(clauses)))+')'
module.soda('notices-renovation-count','ydr8-5enu',{'$select':'count(*) as records','$where':where,'$limit':'1'})
module.soda('notices-renovation-rows','ydr8-5enu',{'$select':'permit_,permit_type,permit_status,application_start_date,issue_date,street_number,street_direction,street_name,work_description,latitude,longitude','$where':where,'$order':'application_start_date DESC','$limit':'100'})
