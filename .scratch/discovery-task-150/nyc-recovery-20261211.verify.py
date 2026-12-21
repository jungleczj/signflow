"""Offline evidence for one NYC recovery run; never performs HTTP or DB calls."""
from datetime import date,datetime,timezone
from hashlib import sha256
import json
from pathlib import Path
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/nyc-recovery-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_packet import build_packet,write_packet

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()

snapshot=root/'.scratch/discovery-task-150/source-config-final-20261210.json'
registry=json.loads(snapshot.read_text())['rows'][0]['registry']
result_path=Path(str(base)+'.result.json');result=json.loads(result_path.read_text())
assert len(result['reads'])==1
run=result['reads'][0]
assert run['sourceKey']=='us-ny-nyc-dob-now-job-application-filings' and run['sourceVersion']==3
assert run['regionKey']=='US:NY:CITY:NEW_YORK_CITY'
private=root/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211'
manifest_paths=list(private.glob('*/manifest.json'));assert len(manifest_paths)==1
manifest_path=manifest_paths[0];manifest=json.loads(manifest_path.read_text())
assert len(manifest)==run['requests']==2
captures=[]
for item in manifest:
    raw=(manifest_path.parent/item['rawFile']).read_bytes()
    assert digest(raw)==item['rawHash'] and len(raw)==item['bytes']
    captures.append({k:item[k] for k in ('status','observedAt','rawHash','bytes')}|{'kind':item.get('kind','APPLICATION_PAGE')})
assert all(x['status']==200 for x in captures)
assert run['outcome']=='COMPLETE' and run['allPagesComplete'] and run['recordCount']==95 and run['candidateCount']==3
assert len(json.loads((manifest_path.parent/manifest[-1]['rawFile']).read_bytes()))==95
assert result['cloudWrites']==result['sourcesActivated']==result['checkpointsAdvanced']==0
packet=build_packet(registry,capture_directory=manifest_path.parent,region_key=run['regionKey'],
                    source_key=run['sourceKey'],source_id=331,source_version=3,manifest_hash=digest(manifest_path.read_bytes()),
                    since=date(2026,11,12),through=date(2026,12,12),mode='REVIEW')
assert packet['input']['candidateFactsOrigin']=='SAVED_CAPTURE_FACTS'
assert len(packet['records'])==95 and len(packet['candidates'])==3
output=private/'packet.private.json'
if output.exists():assert output.read_bytes()==canonical(packet)+b'\n','Never overwrite a differing private packet'
else:write_packet(packet,output)
assert output.stat().st_mode&0o777==0o600
by_record={r['recordId']:r for r in packet['records']}
coverage={k:0 for k in ('applicationDay','sourceRecordId','verbatimSiteComponents','permitNumber','safeScope','plannedUse','explicitIndustryLabel','mappedCoordinatePair')}
for item in packet['candidates']:
    record=by_record[item['recordId']];facts=item['facts'];mapped=record['mappedFields']
    assert all(item[k]==v for k,v in {'identityStatus':'UNKNOWN','signCheckStatus':'NOT_CHECKED',
        'signageNeed':'UNKNOWN','buyerAuthority':'UNKNOWN','supplierSelection':'UNKNOWN','contactSearchStatus':'NOT_RUN'}.items())
    for k,present in [('applicationDay',bool(item['appliedOn'])),('sourceRecordId',bool(item['recordId'])),
                      ('verbatimSiteComponents',bool(item['address'])),('permitNumber',bool(mapped.get('permit_number'))),
                      ('safeScope',bool(facts.get('publicScope'))),('plannedUse',bool(facts.get('plannedUse'))),
                      ('explicitIndustryLabel',bool(facts.get('industryLabel'))),
                      ('mappedCoordinatePair',mapped.get('latitude') is not None and mapped.get('longitude') is not None)]:
        coverage[k]+=int(present)
start=datetime.fromisoformat(captures[0]['observedAt']);end=datetime.fromisoformat(captures[-1]['observedAt'])
proof={'evidenceLabel':'OBSERVED / one new-day authorized public recovery read plus offline exact-byte replay',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'sourceId':331,'sourceVersion':3,
       'sourceKey':run['sourceKey'],'regionId':65,'regionKey':run['regionKey'],'mode':'REVIEW',
       'window':{'since':'2026-11-12','throughExclusive':'2026-12-12'},'dateField':'filing_date',
       'dateSemantics':'SOURCE_INITIAL_FILING_DAY','qualifier':'nyc-initial-storefront-v2',
       'snapshot':str(snapshot.relative_to(root)),'snapshotHash':digest(snapshot.read_bytes()),
       'configurationNote':'Final DB snapshot331/v3 has no daily slicing/maxPages/requestLimit; unchanged original broad keyset recipe used with runtime defaults5/12. No local-v4 relabeling.',
       'requestCount':2,'responseBytes':sum(x['bytes'] for x in captures),
       'firstObservedAt':captures[0]['observedAt'],'lastObservedAt':captures[-1]['observedAt'],
       'capturedResponseSpanSeconds':(end-start).total_seconds(),'captures':captures,
       'outcome':'COMPLETE','recordCount':95,'candidateCount':3,'capturedApplicationPages':1,
       'terminalPageRecordCount':95,'allPagesComplete':True,'rowLimit':100,
       'candidateApplicationDayRange':{'first':min(x['appliedOn'] for x in packet['candidates']),
                                       'last':max(x['appliedOn'] for x in packet['candidates'])},
       'fieldCoverage':coverage,'manifest':str(manifest_path.relative_to(root)),
       'manifestHash':digest(manifest_path.read_bytes()),'candidateFactsOrigin':'SAVED_CAPTURE_FACTS',
       'candidateFactsHash':packet['input']['candidateFactsHash'],'privatePacket':str(output.relative_to(root)),
       'packetHash':digest(output.read_bytes()),'packetBytes':output.stat().st_size,'privatePacketMode':'0600',
       'result':str(result_path.relative_to(root)),'resultHash':digest(result_path.read_bytes()),
       'sources':[{'path':str((root/'scripts/contacts'/name).relative_to(root)),
                   'sha256':digest((root/'scripts/contacts'/name).read_bytes())} for name in ('run_discovery.py','fixed_source_scan.py','discovery_archive_packet.py')],
       'limitations':['Complete only for this registered source recipe/window, not all NYC jobs or nationwide coverage.',
                      'Source status remains VERIFIED/review; no source activation, DB archive or checkpoint.',
                      'Current NYC reviewer has no explicit industryLabel, current mappings no canonical coordinates; do not infer extra fields from descriptions.',
                      'No detail/contact/attachment/sign-scope requests; NOT_RUN/NOT_CHECKED/UNKNOWN preserved.',
                      'Prior503 remains historical availability evidence; this run proves current normal response, not infrastructure cause.'],
       'networkRunExitCode':0,'offlineVerificationExitCode':0,'retryCount':0,'contactsRequests':0,
       'cloudWrites':0,'gitWrites':0,'sourcesActivated':0,'checkpointsAdvanced':0,'contactValuesInPublicOutput':False}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({k:proof[k] for k in ('outcome','requestCount','responseBytes','capturedResponseSpanSeconds','recordCount',
                  'candidateCount','allPagesComplete','packetHash','packetBytes','cloudWrites')}))
