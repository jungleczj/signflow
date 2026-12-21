"""Research-only read of registered official reports. No source activation."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path('scripts/contacts').resolve()))
from run_primary_contacts import PublicOriginalTransport
from primary_application_fields import Document

root=Path('private/discovery-contact-review-20261205/wilmington-normal-20261211')
# Local transport budget only; this does not change a DB source/primary recipe.
transport=PublicOriginalTransport(root,{
 'id':19,'key':'us-de-wilmington-permit-search','version':1,
 'configuration':{'primaryContactRecipe':{'requestLimit':8}}},
 {'url':'https://cityofwilmingtondecitizens.munisselfservice.com/citizens/default.aspx'})
response=transport('https://cityofwilmingtondecitizens.munisselfservice.com/citizens/default.aspx',timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
report={'evidenceLabel':'OBSERVED / ordinary registered-origin read',
 'sourceId':19,'sourceVersion':1,'requests':transport.requests,'bytes':transport.total,
 'outcome':response.get('outcome'),'httpStatus':response.get('status'),
 'transportFailures':transport.failures,'cloudWrites':0,'sourceActivated':False,'contactValuesPublished':False}
if response.get('status')==200:
 nodes=list(Document(response['body']).root.walk())
 report['links']=[{'href':n.attrs.get('href'),'label':n.text()[:160]}
  for n in nodes if n.tag=='a' and n.attrs.get('href') and not n.attrs['href'].startswith(('mailto:','tel:'))]
 report['scripts']=[n.attrs.get('src') for n in nodes if n.tag=='script' and n.attrs.get('src')]
 report['forms']=[n.attrs for n in nodes if n.tag=='form']
 report['outcome']='REPORT_MENU_READ'
Path('.scratch/discovery-task-150/wilmington-normal-20261211.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
raise SystemExit(0 if response.get('status')==200 else 2)
