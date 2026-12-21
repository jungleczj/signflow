"""Validate generated private DML values against saved raw bytes, no SQL exec."""
import ast
import base64
import csv
from hashlib import sha256
import json
from pathlib import Path
import re
import runpy

ROOT=Path(__file__).resolve().parents[2]
PREFIX=Path(__file__).with_name('kansas-source-catalog-20261210')
plan=json.loads(PREFIX.with_suffix('.json').read_text())
sqlpath=ROOT/plan['sqlPath'];sql=sqlpath.read_text()
assert plan['status']=='PREPARED_NOT_EXECUTED'
assert plan['sqlSha256']=='sha256:'+sha256(sql.encode()).hexdigest()
assert sql.count('begin;')>0 and sql.rstrip().endswith('commit;')
assert not re.search(r'\b(?:update|delete|alter|drop|truncate|grant|revoke|create|reset)\b',
    '\n'.join(line for line in sql.splitlines() if not line.startswith('--')),re.I)
inserts=[]
for line in sql.splitlines():
    match=re.match(r'insert into private\.discovery_([a-z_]+)\(([^)]+)\) values \(',line)
    if not match:continue
    cols=match[2].split(',')
    # source_id is a trusted SELECT with quoted key, so tokenize SQL literals
    # rather than splitting on commas that may belong to JSON/subqueries.
    values=line[match.end():].rsplit(') on conflict',1)[0]
    tokens=[];current=[];quoted=False;depth=0;index=0
    while index<len(values):
        char=values[index]
        if char=="'":
            if quoted and index+1<len(values) and values[index+1]=="'":
                current.extend([char,char]);index+=2;continue
            quoted=not quoted
        elif not quoted and char=='(':depth+=1
        elif not quoted and char==')':depth-=1
        if char==',' and not quoted and depth==0:tokens.append(''.join(current));current=[]
        else:current.append(char)
        index+=1
    tokens.append(''.join(current));assert len(tokens)==len(cols)
    inserts.append((match[1],dict(zip(cols,tokens))))
def value(text):
    if text=='null':return None
    if text=='true':return True
    if text=='false':return False
    if text.endswith('::jsonb'):return json.loads(text[:-7][1:-1].replace("''","'"))
    if text.startswith("'"):return text[1:-1].replace("''","'")
    return int(text)
counts={table:sum(t==table for t,_ in inserts) for table in plan['counts']}
assert counts==plan['counts']
assert set(t for t,_ in inserts)==set(plan['counts'])
source=next(row for table,row in inserts if table=='source_catalog')
assert value(source['status'])=='DISCOVERED' and value(source['permission_status'])=='REVIEW_REQUIRED'
assert value(source['early_lead_ready']) is False and value(source['channel_key']) is None
config=value(source['configuration'])
assert config['autoRefresh'] is False and config['disclaimerRequired'] is True and config['permissionReviewPending'] is True
assert config['latestAppliedDate']=='2025-05-09' and 'scanRecipe' not in config
assert config['newContactPlatform'] is False
for table,row in inserts:
    assert value(row['actor_key'])==plan['actor']
    if table=='region_source_routes':assert value(row['region_id'])==plan['regionId'] and value(row['purpose'])=='DISCOVER'
    if table!='records':continue
    payload=value(row['raw_payload']);body=base64.b64decode(payload['body'],validate=True)
    digest='sha256:'+sha256(body).hexdigest()
    expected=next(r for r in plan['rawRecords'] if r['source_record_id']==value(row['source_record_id']))
    assert digest==value(row['raw_hash'])==expected['raw_hash']
    assert value(row['observed_at'])==expected['observed_at']
    assert value(row['permission_status'])=='PUBLIC_READ' and payload['captureOnly'] is True
    assert payload['sourcePermissionReviewRequired'] is True and payload['httpStatus']==200
    assert payload['sourcePermissionStatus']=='REVIEW_REQUIRED' and payload['datasetActivationAuthorized'] is False
    assert len(body)==payload['bytes']
assert sqlpath.stat().st_mode & 0o777==0o600 and sqlpath.parent.stat().st_mode & 0o777==0o700
ast.parse(PREFIX.with_suffix('.prepare.py').read_text())
readback=(ROOT/plan['readbackPath']).read_text()
assert readback.lstrip().startswith('-- Read-only') and "raw_payload->>'body'" in readback
assert 'raw_payload->>\'body\' as' not in readback.lower()
result={'status':'PASS','validation':'OFFLINE_GENERATED_SQL_VALUE_HASH_AND_SCOPE_CHECK_NO_SERVER_EXECUTION',
    'insertCounts':counts,'allFourOriginalBodiesHashValid':True,'captureOnlySeparatedFromSourcePermission':True,
    'noMutationOrActivationStatements':True,'privateDirectoryMode':'0700','privateSqlMode':'0600',
    'sqlSha256':plan['sqlSha256'],'sqlBytes':plan['sqlBytes'],'networkRequests':0,'cloudWrites':0,'gitOperations':0}
PREFIX.with_suffix('.validation.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
