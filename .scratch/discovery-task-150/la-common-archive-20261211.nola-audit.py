"""Independent saved NOLA industry execution review; no DB/network/Git."""
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150'
sql_path=base/'nola-industry-forward-20261211.sql';sql_bytes=sql_path.read_bytes();sql=sql_bytes.decode()
encoded=sql.split("declare j jsonb := '",1)[1].split("'::jsonb;\n",1)[0]
manifest=json.loads(encoded.replace("''", "'"))
first_path=base/'nola-industry-forward-20261211.first.json'
repeat_path=base/'nola-industry-forward-20261211.repeat.json'
first=json.loads(first_path.read_text())['rows'][0]['receipt']
repeat=json.loads(repeat_path.read_text())['rows'][0]['receipt']
reviewed_path=base/'nola-common-archive-reviewed-preflight-20261211.json'
reviewed=json.loads(reviewed_path.read_text())
packet_path=root/'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
packet=json.loads(packet_path.read_bytes());candidates={x['recordId']:x for x in packet['candidates']}
assert manifest['projectRef']==reviewed['projectRef']=='cqgahycxekkmjgowwldo'
assert manifest['organization']==reviewed['organization']=='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
assert manifest['actorKey']==reviewed['actor']=='system:task150-common-archive'
assert manifest['sourceId']==reviewed['source']['id']==335 and manifest['regionId']==reviewed['region']['id']==37
assert [(x['leadId'],x['recordId']) for x in manifest['items']]==[(33,126),(34,127),(35,128)]
assert len(set(x['sourceRecordId'] for x in manifest['items']))==3
assert first['changed']==3 and repeat['changed']==0
assert first['idempotencyKey']==repeat['idempotencyKey']==manifest['idempotencyKey']
assert first['items']==repeat['items']
assert sql.startswith('begin isolation level serializable;') and sql.endswith('commit;\n')
assert 'pg_advisory_xact_lock' in sql
updates=re.findall(r'update private\.discovery_leads set\s+(.*?)\s+where\s+(.*?);',sql,re.S)
assert len(updates)==1
assert updates[0][0].strip()=="industry_label=x->>'industryLabel'"
assert updates[0][1].strip()=='id=l.id and industry_label is null and field_record_id=r.id'
assert "to_jsonb(l)-'industry_label'<>before_row-'industry_label'" in sql
assert "r.source_id<>335" in sql and 'l.region_id<>37' in sql
assert 'l.renovation_record_id<>r.id' in sql and 'l.field_record_id<>r.id' in sql
assert "r.raw_hash<>x->>'rawHash'" in sql and "decode(r.raw_payload->>'body','base64')" in sql
assert "r.raw_payload#>>'{archiveReview,idempotencyKey}'<>'task150:nola-common-scan-archive:20261210:v1'" in sql
assert not re.search(r'\b(?:insert\s+into|delete\s+from|truncate|alter\s+table|drop\s+)\b',sql,re.I)
assert len(re.findall(r'\bupdate\s+private\.',sql,re.I))==1
checks=[]
for item,receipt in zip(manifest['items'],first['items']):
    candidate=candidates[item['sourceRecordId']]
    assert candidate['facts']['industryLabel']==item['industryLabel']==receipt['industryLabel']
    assert candidate['appliedOn']==receipt['appliedOn']
    assert candidate['provenance']['rawHash']==item['rawHash']==receipt['rawHash']
    assert receipt['leadId']==item['leadId'] and receipt['recordId']==item['recordId']
    assert receipt['otherFieldsUnchanged'] is True
    checks.append({'leadId':item['leadId'],'recordId':item['recordId'],'industryLabel':item['industryLabel'],
                   'sourceHashMatches':True,'applicationDayMatches':True,'otherFieldsUnchanged':True})
assert sql_path.read_bytes()==sql_bytes
inputs=[sql_path,first_path,repeat_path,reviewed_path,packet_path]
proof={'evidenceLabel':'OBSERVED / independent read-only saved SQL/scope/receipt/source-packet audit',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'result':'PASS_EXACT_THREE_ROW_EXECUTION_EVIDENCE',
       'firstChanged':3,'repeatChanged':0,'sameReadbackItems':True,'onlyUpdatedColumn':'industry_label',
       'insertDeleteSchemaContactTenantAuthSourceWrites':0,'rows':checks,
       'sourceId':335,'regionId':37,'projectRef':manifest['projectRef'],
       'inputs':[{'path':str(p.relative_to(root)),'sha256':'sha256:'+sha256(p.read_bytes()).hexdigest()} for p in inputs],
       'sqlUnchangedDuringAudit':True,
       'limits':['Execution location is taken from root saved preflight/execution evidence; this subtask made no DB call.',
                 'Frozen exact-three SQL uses <> for some nullable guards; actual first changed=3 and non-null correct readback prove this execution, not a general reusable null-safe repair contract.',
                 'No claim of contact qualification, current sign search or procurement authority.'],
       'cloudWrites':0,'networkRequests':0,'gitWrites':0}
output=base/'la-common-archive-20261211.nola-audit.json'
output.write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'result':proof['result'],'firstChanged':3,'repeatChanged':0,'sqlUnchangedDuringAudit':True,'cloudWrites':0}))
