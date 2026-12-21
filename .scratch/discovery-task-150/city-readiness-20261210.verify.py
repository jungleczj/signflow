from pathlib import Path
import json,hashlib,datetime,subprocess
root=Path(__file__).resolve().parents[2];base=root/'.scratch/discovery-task-150';prefix=base/'city-readiness-20261210'
snapshot=base/'source-config-current-20261210.json';queue=json.loads(Path(str(prefix)+'.current.queue.json').read_text());result=json.loads(Path(str(prefix)+'.nola-result.json').read_text())
rawdir=root/'private/discovery-contact-review-20261205/task150-city-readiness-20261210';manifests=list(rawdir.glob('*/manifest.json'));assert len(manifests)==1
raws=json.loads(manifests[0].read_text());verification=[]
for item in raws:
    raw=(manifests[0].parent/item['rawFile']).read_bytes();digest='sha256:'+hashlib.sha256(raw).hexdigest();assert item['rawHash']==digest
    verification.append({'kind':item.get('kind','RECORD_PAGE'),'status':item['status'],'rawHash':digest,'bytes':len(raw),'observedAt':item['observedAt']})
assert len(raws)==2 and all(x['status']==200 for x in raws)
checks=[]
for name in ['city_readiness.py','test_city_readiness.py']:
    p=root/'scripts/contacts'/name;content=p.read_text();compile(content,str(p),'exec')
    assert content.endswith('\n') and all(line.rstrip()==line for line in content.splitlines()),name
    command=['git','diff','--no-index','--check','/dev/null',str(p)]
    r=subprocess.run(command,cwd=root,capture_output=True,text=True)
    assert r.returncode in (0,1) and not (r.stdout+r.stderr),r.stdout+r.stderr
    checks.append({'path':str(p.relative_to(root)),'whitespaceAssertionExitCode':0,'gitNoIndexCheckExitCode':r.returncode,'gitNoIndexExitOneMeansNewFileDiff':True,'output':r.stdout+r.stderr})
record={'evidenceLabel':'OBSERVED / code + one real queue execution, nationwide still incomplete','verifiedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sourceSnapshot':str(snapshot.relative_to(root)),'snapshotSha256':hashlib.sha256(snapshot.read_bytes()).hexdigest(),'registryCapturedAt':queue['registryCapturedAt'],'registryHash':queue['registryHash'],'regionTypeCounts':queue['regionTypeCounts'],'queueJobs':len(queue['jobs']),'queueActionCounts':queue['actionCounts'],'executableJobs':queue['executableJobs'],'allRegionsRunnable':False,'liveRead':result['reads'][0],'requests':2,'rawReadback':verification,'accessEvidenceIsSeparateFromDatabaseSnapshot':True,'targetedTests':{'command':'PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/contacts -p test_city_readiness.py','passed':11,'exitCode':0,'log':'.scratch/discovery-task-150/city-readiness-20261210.green.txt'},'contactsSuite':{'command':"PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/contacts -p 'test_*.py'",'passed':276,'exitCode':0,'log':'.scratch/discovery-task-150/city-readiness-20261210.full-tests-after.txt','priorConcurrentFailureLog':'.scratch/discovery-task-150/city-readiness-20261210.full-tests.txt'},'syntaxCompileExitCode':0,'newFileWhitespaceChecks':checks,'sourceHashes':[{'path':'scripts/contacts/'+name,'sha256':hashlib.sha256((root/'scripts/contacts'/name).read_bytes()).hexdigest()} for name in ['city_readiness.py','test_city_readiness.py']],'cloudWrites':0,'gitWrites':0,'sourcesActivated':0,'leadContactValuesInPublicOutput':False}
Path(str(prefix)+'.evidence.json').write_text(json.dumps(record,indent=2)+'\n')
print(json.dumps({k:record[k] for k in ['registryCapturedAt','regionTypeCounts','queueJobs','queueActionCounts','executableJobs','liveRead','requests','allRegionsRunnable']}))
