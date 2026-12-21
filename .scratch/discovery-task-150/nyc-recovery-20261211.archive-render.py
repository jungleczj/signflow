"""Local NYC max-three insert plan after root's current read-only preflight."""
from datetime import datetime,timezone
from hashlib import sha256
import argparse,json,os
from pathlib import Path
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/nyc-recovery-20261211'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_sql import build_archive_plan,render_discovery_archive_sql

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
def private_write(path,raw):
    if path.exists():assert path.read_bytes()==raw,'Never overwrite a differing private review artifact'
    else:
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(raw)
    assert path.stat().st_mode&0o777==0o600

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--preflight',type=Path,required=True)
args=parser.parse_args()
scope=json.loads(args.preflight.read_text())
if 'rows' in scope:scope=scope['rows'][0]['scope']
assert scope['discoverRouteExists'] is True
private=root/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211'
packet_path=private/'packet.private.json';packet=json.loads(packet_path.read_bytes())
assert digest(packet_path.read_bytes())=='sha256:614c9e48721a63d5ad31e632e264464391d897cbe82860d0f12579df868ec725'
current_path=root/'.scratch/discovery-task-150/source-config-20261211.json'
registry=json.loads(current_path.read_text())['rows'][0]['registry']
current=max((x for x in registry['sources'] if x['key']==packet['source']['key']),key=lambda x:x['version'])
assert current==packet['source'] and current['id']==331 and current['version']==3
mappings=[x for x in registry['fieldMappings'] if x['sourceId']==331]
assert sorted(mappings,key=lambda x:x['sourceField'])==sorted(packet['fieldMappings'],key=lambda x:x['sourceField'])
selected=[x['recordId'] for x in packet['candidates']]
assert len(selected)==len(set(selected))==3
assert all('2026-11-12'<=x['appliedOn']<'2026-12-12' for x in packet['candidates'])
inputs=dict(packet_bytes=packet_path.read_bytes(),expected_packet_hash=digest(packet_path.read_bytes()),preflight=scope,
            actor_key='system:task150-common-archive',idempotency_key='task150:nyc-common-scan-archive:20261211:v1',
            selected_record_ids=selected)
plan=build_archive_plan(**inputs)
assert len(plan['items'])<=3
assert {x['recordId'] for x in plan['items']}|{x['recordId'] for x in plan['deferred']}==set(selected)
assert all(x['industryLabel'] is None and x['businessName'] is None and x['entityName'] is None for x in plan['items'])
assert all(x['identityStatus']=='UNKNOWN' and x['signCheckStatus']=='NOT_CHECKED' and x['signageNeed']=='UNKNOWN'
           and x['buyerAuthority']=='UNKNOWN' and x['supplierSelection']=='UNKNOWN' and x['contactSearchStatus']=='NOT_RUN'
           for x in plan['items'])
assert all(x['plannedUse'] and x['scopeDescription'] and x['permitNumber'] and x['address'] for x in plan['items'])
plan_path=private/'archive-plan.private.json';private_write(plan_path,canonical(plan)+b'\n')
sql=None;sql_path=private/'archive-review-20261211.private.sql'
if plan['items']:
    sql=render_discovery_archive_sql(**inputs);assert sql==render_discovery_archive_sql(**inputs)
    private_write(sql_path,sql.encode())
proof={'evidenceLabel':'OBSERVED / private local insert-only rendering; no archive execution',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'sourceId':331,'sourceVersion':3,'regionId':65,
       'sourceKey':packet['source']['key'],'regionKey':packet['region']['key'],
       'currentSnapshot':str(current_path.relative_to(root)),'currentSnapshotHash':digest(current_path.read_bytes()),
       'preflight':str(args.preflight.relative_to(root)) if args.preflight.is_absolute() else str(args.preflight),
       'preflightHash':digest(args.preflight.read_bytes()),'preflightCheckedAt':scope['checkedAt'],
       'preflightCounts':scope['counts'],'sourceStatus':scope['source']['status'],'permission':scope['source']['permission'],
       'permissionUrl':scope['source']['permissionUrl'],'latest':scope['source']['latest'],
       'window':{'since':'2026-11-12','throughExclusive':'2026-12-12'},'currentWindowEligible':3,
       'maximumNewCandidates':3,'newItems':len(plan['items']),'deferredExisting':len(plan['deferred']),
       'privatePacket':str(packet_path.relative_to(root)),'packetHash':digest(packet_path.read_bytes()),
       'privatePlan':str(plan_path.relative_to(root)),'planHash':digest(plan_path.read_bytes()),
       'privateSql':str(sql_path.relative_to(root)) if sql else None,'sqlHash':digest(sql.encode()) if sql else None,
       'sqlBytes':len(sql.encode()) if sql else 0,'sqlMode':'0600' if sql else None,
       'industryNullNewItems':sum(x['industryLabel'] is None for x in plan['items']),
       'scoreLimitation':'Industry remains NULL/UNSCORED input; no description-derived industry or score manufactured.',
       'allIdentityBuyerSupplierUnknown':True,'allSignNotChecked':True,'allContactSurfacesNotRun':True,
       'cloudWrites':0,'networkRequests':0,'gitWrites':0,'contactsWritten':0,'sourceWrites':0,'checkpointsAdvanced':0,
       'limitations':['Existing logical source records only defer; no override, reparenting or raw/source change.',
                      'Industry classification needs separate evidence; current reviewer has no explicit label.',
                      'Root must review and execute then read back/replay; this proof does not claim DB insertion or runtime zero delta.',
                      'No extra detail/contact/sign queries after recovery read.']}
Path(str(base)+'.archive-evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({k:proof[k] for k in ('newItems','deferredExisting','industryNullNewItems','sqlBytes','sqlHash','privateSql','cloudWrites')}))
