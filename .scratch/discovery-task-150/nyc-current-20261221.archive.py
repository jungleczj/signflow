"""Prepare a bounded NYC original-fields archive from the actual run and DB preflight."""
import base64
from datetime import datetime,timedelta,timezone
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_instant
from primary_archive_sql import render_primary_archive_sql
from structured_primary_archive import build_archive_manifest

D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
run_manifest=json.loads((D/'nyc-current-primary-plan-1221/manifest-0001.private.json').read_bytes())
directory=D/'nyc-current-primary-actual-1221'
result=json.loads((directory/'result.private.json').read_bytes())
preflight_bytes=(D/'nyc-current-primary-1221-preflight.private.json').read_bytes()
preflight=json.loads(preflight_bytes)['rows'][0]['scope']
assert timedelta(0)<=datetime.now(timezone.utc)-_instant(preflight['checkedAt'])<timedelta(hours=4)
lead,=preflight.pop('leads')
preflight['lead']=lead
assert lead['id']==83 and result['originalSubjectCount']==3 and result['originalContactCount']==0
assert preflight['existingReceipts']==0
command,=result['archiveCommands']
original=(directory/command['captureReceipt']['rawFile']).read_bytes()
capture=[json.loads(p.read_bytes()) for p in directory.glob('capture-*.json')]
robot,=[item for item in capture if item.get('kind')=='ROBOTS']
body=(directory/robot['rawFile']).read_bytes()
assert _hash(body)==robot['rawHash']
permissions=[dict(kind='ROBOTS',recordId='task150:nyc-current-original:20261221:robots:83',
    url=robot['url'],httpStatus=robot['status'],rawHash=robot['rawHash'],observedAt=robot['observedAt'],
    bodyBase64=base64.b64encode(body).decode())]
plan=build_archive_manifest(run_manifest,result,original_body=original,preflight=preflight,
    permission_records=permissions,intent_key='task150:nyc-current-original:20261221:lead83')
assert plan['sourceMode']=='REUSE_CURRENT_VERSION' and plan['source']['id']==345 and not plan['tuples']
assert len(plan['records'])==2
sql=render_primary_archive_sql(plan).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
for suffix,value in [('plan.private.json',json.dumps(plan,sort_keys=True).encode()),('reviewed.sql',sql.encode())]:
    target=D/('nyc-current-primary-1221.'+suffix)
    if target.exists():
        assert target.read_bytes()==value and target.stat().st_mode & 0o077==0
    else:
        with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(value)
print(json.dumps(dict(leadId=83,parentRecordId=lead['parentRecordId'],sourceId=345,sourceVersion=4,
    actor=plan['actorKey'],organization=plan['organization'],intent=plan['intentKey'],roles=3,channels=0,
    originalHash=command['rawHash'],sqlHash=_hash(sql.encode()),preflightHash=_hash(preflight_bytes),
    originalDelta=2,searchDelta=1,sourceDelta=0,cloudWrites=0),sort_keys=True))
