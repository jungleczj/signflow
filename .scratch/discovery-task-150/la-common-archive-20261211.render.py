"""Render the reviewed LA eligible subset after root supplies current preflight."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/la-common-archive-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_sql import build_archive_plan,render_discovery_archive_sql

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
def private_write(path,raw):
    if path.exists():assert path.read_bytes()==raw,'Existing private artifact differs; never overwrite'
    else:
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(raw)
    assert path.stat().st_mode&0o777==0o600

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--preflight',type=Path,required=True)
args=parser.parse_args()
scope=json.loads(args.preflight.read_text())
if 'rows' in scope:scope=scope['rows'][0]['scope']
assert scope.get('discoverRouteExists') is True,'Current DISCOVER route required'
private_dir=root/'private/discovery-contact-review-20261205/task150-common-archive-la-20261211'
packet_path=private_dir/'packet.private.json';packet=json.loads(packet_path.read_bytes())
selection_path=private_dir/'selection.private.json';selection=json.loads(selection_path.read_bytes())
assert selection['packetHash']==digest(packet_path.read_bytes())
expected=[x['recordId'] for x in packet['candidates'] if '2026-11-12'<=x['appliedOn']<'2026-12-12']
assert selection['selectedRecordIds']==expected and len(expected)==14 and len(expected)<=20
inputs=dict(packet_bytes=packet_path.read_bytes(),expected_packet_hash=selection['packetHash'],preflight=scope,
            actor_key='system:task150-common-archive',idempotency_key='task150:la-common-scan-archive:20261211:v1',
            selected_record_ids=selection['selectedRecordIds'])
plan=build_archive_plan(**inputs)
plan_path=private_dir/'archive-plan.private.json';private_write(plan_path,canonical(plan)+b'\n')
assert len(plan['items'])+len(plan['deferred'])==14
assert all('2026-11-12'<=x['appliedOn']<'2026-12-12' for x in plan['items'])
assert all(x['industryLabel'] and x['scopeDescription'] and x['plannedUse'] for x in plan['items'])
assert all(x['identityStatus']=='UNKNOWN' and x['signCheckStatus']=='NOT_CHECKED'
           and x['buyerAuthority']=='UNKNOWN' and x['supplierSelection']=='UNKNOWN'
           and x['contactSearchStatus']=='NOT_RUN' and x['latitude'] is None and x['postalCode'] is None for x in plan['items'])
sql=None;sql_path=private_dir/'archive-review-20261211.private.sql'
if plan['items']:
    sql=render_discovery_archive_sql(**inputs);assert sql==render_discovery_archive_sql(**inputs)
    private_write(sql_path,sql.encode())
proof={'evidenceLabel':'OBSERVED / private local rendering after root current DB preflight; no SQL execution',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'sourceId':332,'sourceVersion':2,'regionId':11,
       'preflight':str(args.preflight.relative_to(root)) if args.preflight.is_absolute() else str(args.preflight),
       'preflightHash':digest(args.preflight.read_bytes()),'preflightCheckedAt':scope['checkedAt'],
       'sourceStatus':scope['source']['status'],'permission':scope['source']['permission'],
       'permissionUrl':scope['source']['permissionUrl'],'latest':scope['source']['latest'],
       'packetHash':selection['packetHash'],'selectionHash':digest(selection_path.read_bytes()),
       'captureWindow':{'since':packet['input']['since'],'throughExclusive':packet['input']['throughExclusive']},
       'currentWindow':selection['currentWindow'],'unscannedTail':selection['unscannedTail'],
       'savedCandidateCount':17,'oldOutsideWindow':selection['oldOutsideWindow'],
       'currentWindowEligible':14,'newItems':len(plan['items']),'deferredExisting':len(plan['deferred']),
       'privatePlan':str(plan_path.relative_to(root)),'planHash':digest(plan_path.read_bytes()),
       'privateSql':str(sql_path.relative_to(root)) if sql else None,'sqlHash':digest(sql.encode()) if sql else None,
       'sqlBytes':len(sql.encode()) if sql else 0,'sqlMode':'0600' if sql else None,
       'allPublicBusinessNamesNull':all(x['businessName'] is None for x in plan['items']),
       'allIndustrySafeTemplatesPresent':all(x['industryLabel'] for x in plan['items']),
       'coordinatesProjected':0,'postalCodesProjected':0,'cloudWrites':0,'networkRequests':0,'gitWrites':0,
       'limitations':['Only historical captured bytes; current 12-08..12-12 tail was NOT_RUN.',
                      'No current-window completeness, original contact absence, sign permit absence or supplier claim.',
                      'Existing logical source-record leads are deferred; no overwrite or reparenting.',
                      'Root must review/execute/read back; runtime zero-delta proof is pending.']}
Path(str(base)+'.sql.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({k:proof[k] for k in ('currentWindowEligible','oldOutsideWindow','newItems','deferredExisting','sqlBytes','sqlHash','privateSql','cloudWrites')}))
