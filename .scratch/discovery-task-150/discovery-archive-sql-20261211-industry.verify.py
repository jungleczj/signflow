"""Prove fixed-template industry projection without rewriting executed SQL."""
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/discovery-archive-sql-20261211-industry'
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_sql import build_archive_plan,render_discovery_archive_sql

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()

checks=[]
for name,pattern in [('targeted','test_discovery_archive_sql.py'),('contacts','test_*.py')]:
    command=[sys.executable,'-m','unittest','discover','-s','scripts/contacts','-p',pattern]
    result=subprocess.run(command,cwd=root,capture_output=True,text=True,
                          env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    path=Path(str(base)+'.'+name+'.txt');path.write_text(result.stdout+result.stderr)
    checks.append({'check':name,'command':command,'exitCode':result.returncode,'log':str(path.relative_to(root))})
    if result.returncode:raise SystemExit('Test failure; inspect saved log')

packet=root/'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
frozen=packet.with_name('archive-review-20261211.private.sql')
frozen_before=frozen.read_bytes()
assert digest(frozen_before)=='sha256:fee60fa092939b534b6fe65eb664d71b18949b268055a86bb8531d63d17e830a'
text=frozen_before.decode(); encoded=text.split(" j jsonb := '",1)[1].split("'::jsonb;\n",1)[0]
original=json.loads(encoded.replace("''", "'"))
scope=json.loads((root/'.scratch/discovery-task-150/nola-common-archive-scope-20261210.json').read_text())['rows'][0]['scope']
args=dict(packet_bytes=packet.read_bytes(),expected_packet_hash=digest(packet.read_bytes()),preflight=scope,
          actor_key='system:task150-common-archive',idempotency_key='task150:nola-common-scan-archive:20261210:v1')
current=build_archive_plan(**args);sql=render_discovery_archive_sql(**args)
assert current['commandHash']==original['commandHash']
assert len(current['items'])==len(original['items'])==3
industry_counts={};unchanged=[]
for prior,now in zip(original['items'],current['items']):
    assert prior['recordId']==now['recordId']
    assert prior['rawPayload']==now['rawPayload']
    assert {k:v for k,v in now.items() if k!='industryLabel'}==prior
    label=now['industryLabel'];assert label in ('Coffee shop','Retail shop','Salon','Bakery','Barber shop','Restaurant','Arcade')
    industry_counts[label]=industry_counts.get(label,0)+1
    unchanged.append({'rawPayloadHash':digest(canonical(now['rawPayload'])),'commandHashUnchanged':True})
assert frozen.read_bytes()==frozen_before
sources=[]
for name in ('discovery_archive_sql.py','test_discovery_archive_sql.py'):
    p=root/'scripts/contacts'/name;content=p.read_text();compile(content,str(p),'exec')
    assert content.endswith('\n') and all(line.rstrip()==line for line in content.splitlines())
    sources.append({'path':str(p.relative_to(root)),'sha256':digest(p.read_bytes())})
proof={'evidenceLabel':'OBSERVED / local template projection tests; no cloud write',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'checks':checks,'sourceHashes':sources,
       'syntaxAndWhitespaceExitCode':0,'selectedCandidates':3,'fixedIndustryCounts':industry_counts,
       'rawPayloadAndCommandProof':unchanged,'rawPayloadAllUnchanged':True,'commandHashUnchanged':True,
       'frozenSqlHash':digest(frozen_before),'frozenSqlUnchanged':True,'newSqlWritten':False,
       'newRendererSqlHash':digest(sql.encode()),'newRendererSqlBytes':len(sql.encode()),
       'changedProjection':['lead.industry_label INSERT','industry_label immutable compare','industryLabel readback'],
       'unknownIndustryBehavior':'NULL; never copies raw description or sourcedBusinessName',
       'limitations':['No DB execution; root owns exact forward-only update/readback of leads33/34/35.',
                      'Frozen historical SQL remains unchanged; renderer does not mutate existing leads.'],
       'cloudWrites':0,'networkRequests':0,'gitWrites':0,'contactsWritten':0}
Path(str(base)+'.evidence.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'checks':[{'check':x['check'],'exitCode':x['exitCode']} for x in checks],
                  'selectedCandidates':3,'fixedIndustryCounts':industry_counts,
                  'rawPayloadAllUnchanged':True,'commandHashUnchanged':True,'frozenSqlUnchanged':True,'cloudWrites':0}))
