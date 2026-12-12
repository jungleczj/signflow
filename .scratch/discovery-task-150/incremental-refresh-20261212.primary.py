"""Rebuild an exact reviewed original from the DOB NOW public capture. No IO outside private staging."""
import base64,json,sys
from hashlib import sha256
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from structured_primary_archive import build_archive_manifest
from primary_archive_sql import render_primary_archive_sql
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def read(file):return json.loads((d/file).read_bytes())
def store(file,text):
    p=d/file
    if p.exists():assert p.read_text()==text
    else:
        with p.open('x') as f:f.write(text)
        p.chmod(0o600)
reg=read('registry.private.json')['rows'][0]['registry']
l=next(i for i in read('new-readback.private.json')['rows'][0]['result']['leads'] if i['id']==50)
s=next(i for i in reg['sources'] if i['id']==l['source_id'])
scope=next(i for i in read('post-archive.private.json')['rows'][0]['scopes'] if i['source']['id']==s['id'])
assert l['proven'] and l['parent_id']==178 and s['id']==345 and s['version']==4
assert s['configurationHash']==scope['source']['configurationHash'] and scope['source']['latest']
m=read('50-manifest.private.json')
res=read('50-run/result.private.json')
assert res['outcome']=='READY_TO_ARCHIVE' and res['originalContactCount']==0 and res['originalSubjectCount']==3
cmd,=res['archiveCommands']
robot,=[read(p) for p in (d/'50-run').glob('capture-*.json') if read(p).get('kind')=='ROBOTS']
permissions=[{'kind':'ROBOTS','recordId':'task150:refresh:20261212:robots50','httpStatus':robot['status'],
    'url':robot['url'],'observedAt':robot['observedAt'],'rawHash':robot['rawHash'],
    'bodyBase64':base64.b64encode((d/'50-run'/robot['rawFile']).read_bytes()).decode()}]
def project(table,keys,order):
    return sorted([{k:v[k] for k in keys} for v in reg[table] if v['sourceId']==345
        and (table!='routes' or v['purpose'] in ('DISCOVER','SIGN_EXCLUSION'))],key=lambda v:v[order])
pre={'projectRef':reg['projectRef'],'source':{**scope['source'],'endpoint':s['endpoint'],'permissionStatus':s['permission'],
    'primaryRecipe':s['configuration']['primaryContactRecipe']},
    'lead':dict(id=l['id'], key=l['lead_key'],parentRecordId=l['parent_id'],parentRecordHash=l['raw_hash'],
        parentSourceRecordId=l['source_record_id'],address=l['address'],unit=l['unit'],regionId=l['region_id'],regionKey=l['region_key']),
    'discoveryCopy':dict(regionId=l['region_id'],routes=project('routes',('regionId','purpose','priority','coverageScope'),'purpose'),
        fieldMappings=project('fieldMappings',('sourceField','canonicalField','dataType','semantics'),'sourceField'))}
item=build_archive_manifest(m,res,original_body=(d/'50-run'/cmd['captureReceipt']['rawFile']).read_bytes(),
    preflight=pre,permission_records=permissions,intent_key='task150:refresh:20261212:lead50')
sql=render_primary_archive_sql(item).replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;")
assert item['sourceMode']=='REUSE_CURRENT_VERSION' and not item['tuples']
assert item['actorKey']=='system:task150-refresh-20261212' and 'insert into private.discovery_source_catalog' not in sql
store('50-primary.private.json',json.dumps(item,sort_keys=True))
store('50-primary.private.sql',sql)
print(json.dumps({'source':345,'parent':178,'subjects':3,'channels':0,'sqlHash':sha256(sql.encode()).hexdigest()}))
