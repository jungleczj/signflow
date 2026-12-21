"""Offline LA332/v2 replay; safe proof only, no row/contact values printed."""
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/la-common-archive-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_packet import build_packet,write_packet
from discovery_archive_sql import INDUSTRY_LABELS

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()

snapshot=root/'.scratch/discovery-task-150/source-config-final-20261210.json'
registry=json.loads(snapshot.read_text())['rows'][0]['registry']
capture=root/'private/discovery-contact-review-20261205/task150-unified-runtime-repeat-20261207/0e5fb132484580754014be99'
manifest_path=capture/'manifest.json';manifest=json.loads(manifest_path.read_text());last=manifest[-1]
assert len(manifest)==4 and all(x.get('sourceVersion')==2 for x in manifest[1:])
assert all(x.get('sourceKey')=='us-ca-los-angeles-submitted-building' and x.get('regionKey')=='US:CA:CITY:LOS_ANGELES' for x in manifest[1:])
packet=build_packet(registry,capture_directory=capture,source_id=332,source_version=2,
                    source_key='us-ca-los-angeles-submitted-building',region_key='US:CA:CITY:LOS_ANGELES',
                    manifest_hash=digest(manifest_path.read_bytes()),since=date.fromisoformat(last['since']),
                    through=date.fromisoformat(last['through']),mode='REVIEW')
assert packet['scan']['allPagesComplete'] and len(packet['records'])==260 and len(packet['candidates'])==17
assert packet['input']['candidateFactsOrigin']=='SAVED_CAPTURE_FACTS'
private_dir=root/'private/discovery-contact-review-20261205/task150-common-archive-la-20261211'
private_dir.mkdir(mode=0o700,parents=True,exist_ok=True)
output=private_dir/'packet.private.json'
if output.exists():
    assert output.read_bytes()==canonical(packet)+b'\n','Never overwrite a differing private packet'
    receipt={'packetHash':digest(output.read_bytes()),'recordCount':260,'candidateCount':17,'allPagesComplete':True}
else:
    receipt=write_packet(packet,output)
assert output.stat().st_mode&0o777==0o600

checks=[]
for name,pattern in [('packet-tests','test_discovery_archive_packet.py'),('renderer-tests','test_discovery_archive_sql.py')]:
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    result=subprocess.run(command,cwd=root,capture_output=True,text=True,
                          env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    log=Path(str(base)+'.'+name+'.txt');log.write_text(result.stdout+result.stderr)
    checks.append({'check':name,'command':command,'exitCode':result.returncode,'log':str(log.relative_to(root))})
    if result.returncode:raise SystemExit('Saved targeted check failed')

candidates=packet['candidates'];by_record={r['recordId']:r for r in packet['records']}
current_since,current_through='2026-11-12','2026-12-12'
eligible=[x for x in candidates if current_since<=x['appliedOn']<current_through]
old_outside=[x for x in candidates if x['appliedOn']<current_since]
selection={'packetHash':digest(output.read_bytes()),'currentWindow':{'since':current_since,'throughExclusive':current_through},
           'selectedRecordIds':[x['recordId'] for x in eligible],'oldOutsideWindow':len(old_outside),
           'unscannedTail':{'since':'2026-12-08','throughExclusive':current_through}}
selection_path=private_dir/'selection.private.json';selection_bytes=canonical(selection)+b'\n'
if selection_path.exists():assert selection_path.read_bytes()==selection_bytes,'Never overwrite a differing private selection'
else:
    with os.fdopen(os.open(selection_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(selection_bytes)
coverage={key:0 for key in ('applicationDay','sourceRecordId','verbatimSite','permitNumber','safeScope','plannedUse','industryLabel','mappedCoordinatePair','projectedPostalCode')}
industry_counts={}
for item in candidates:
    record=by_record[item['recordId']];facts=item['facts'];mapped=record['mappedFields']
    assert item['identityStatus']=='UNKNOWN' and item['signCheckStatus']=='NOT_CHECKED'
    assert item['signageNeed']=='UNKNOWN' and item['contactSearchStatus']=='NOT_RUN'
    assert item['buyerAuthority']=='UNKNOWN' and item['supplierSelection']=='UNKNOWN'
    for key,present in [('applicationDay',bool(item['appliedOn'])),('sourceRecordId',bool(item['recordId'])),
                        ('verbatimSite',bool(item['address'])),('permitNumber',bool(mapped.get('permit_number'))),
                        ('safeScope',bool(facts.get('publicScope'))),('plannedUse',bool(facts.get('plannedUse'))),
                        ('industryLabel',facts.get('industryLabel') in INDUSTRY_LABELS),
                        ('mappedCoordinatePair',mapped.get('latitude') is not None and mapped.get('longitude') is not None)]:
        coverage[key]+=int(present)
    label=facts.get('industryLabel')
    if label in INDUSTRY_LABELS:industry_counts[label]=industry_counts.get(label,0)+1
assert coverage['safeScope']==17 and coverage['industryLabel']==17 and coverage['verbatimSite']==17
proof={'evidenceLabel':'OBSERVED / offline exact-version LA capture replay, PRIVATE pending candidates',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'sourceId':332,'sourceKey':packet['source']['key'],
       'sourceVersion':2,'status':packet['source']['status'],'permission':packet['source']['permission'],
       'permissionUrl':packet['source'].get('permissionUrl'),'regionId':11,'regionKey':packet['region']['key'],
       'sourceSnapshot':str(snapshot.relative_to(root)),'sourceSnapshotHash':digest(snapshot.read_bytes()),
       'capture':str(capture.relative_to(root)),'manifestHash':digest(manifest_path.read_bytes()),
       'window':{'since':packet['input']['since'],'throughExclusive':packet['input']['throughExclusive']},
       'observedAtFirst':manifest[1]['observedAt'],'observedAtLast':manifest[-1]['observedAt'],
       'sourceDateSemantics':'SOURCE_SUBMITTED_APPLICATION_DAY','dateField':'submitted_date',
       'qualifier':packet['source']['configuration']['candidateRule'],
       'sourceDelayed':packet['source']['configuration'].get('sourceDelayed'),
       'sourceUpdatedThrough':packet['source']['configuration'].get('sourceUpdatedThrough'),
       'recordCount':260,'candidateCount':17,'currentWindowEligible':len(eligible),'oldOutsideWindow':len(old_outside),
       'currentWindow':selection['currentWindow'],'unscannedTail':selection['unscannedTail'],
       'privateSelection':str(selection_path.relative_to(root)),'selectionHash':digest(selection_bytes),'capturedPages':3,'allPagesComplete':True,
       'terminalPageRows':len(json.loads((capture/manifest[-1]['rawFile']).read_bytes())),
       'candidateFactsOrigin':packet['input']['candidateFactsOrigin'],'candidateFactsHash':packet['input']['candidateFactsHash'],
       'candidateApplicationDayRange':{'first':min(x['appliedOn'] for x in candidates),'last':max(x['appliedOn'] for x in candidates)},
       'privatePacket':str(output.relative_to(root)),'packetHash':digest(output.read_bytes()),'packetBytes':output.stat().st_size,
       'fieldCoverage':coverage,'fixedIndustryCounts':industry_counts,'checks':checks,
       'sources':[{'path':str((root/'scripts/contacts'/name).relative_to(root)),
                   'hash':digest((root/'scripts/contacts'/name).read_bytes())} for name in ('discovery_archive_packet.py','discovery_archive_sql.py')],
       'preflightSql':'.scratch/discovery-task-150/la-common-archive-20261211.preflight.sql',
       'limitations':['Historical capture window only, not a current-window scan.',
                      'Source configuration says delayed and updated through 2026-11-28; observation/issue/refresh does not refresh application age.',
                      'Source primary detail/Contacts/attachments remain NOT_RUN; no contact absence assertion.',
                      'Raw lat/lon/zip are not in current canonical mappings; renderer projects no coordinates/postal rather than guessing.',
                      'Existing leads await root current DB preflight; no SQL archive rendered or executed by this proof.',
                      'Sign matching and exact tenant/vendor selection remain unperformed/UNKNOWN.'],
       'cloudWrites':0,'networkRequests':0,'gitWrites':0,'contactsWritten':0,'checkpointsAdvanced':0,
       'privateRecordOrContactValuesInPublicOutput':False}
Path(str(base)+'.packet.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'packetHash':proof['packetHash'],'packetBytes':proof['packetBytes'],'recordCount':260,
                  'candidateCount':17,'window':proof['window'],'fieldCoverage':coverage,
                  'privatePacket':str(output.relative_to(root)),'cloudWrites':0}))
