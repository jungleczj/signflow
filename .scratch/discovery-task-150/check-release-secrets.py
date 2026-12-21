"""Inspect reachable Git text and explicit release files; never print values.

This is a bounded credential-pattern check, not a claim that all PII or all
possible secrets can be detected. Reports only category/object/path counts.
"""
from pathlib import Path
import base64,json,re,subprocess

ROOT=Path(__file__).resolve().parents[2]
patterns={
 'OPENAI_SECRET':re.compile(rb'\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}'),
 'SUPABASE_SECRET':re.compile(rb'\bsb_secret_[A-Za-z0-9_-]{24,}'),
 'GOOGLE_API_KEY':re.compile(rb'\bAIza[0-9A-Za-z_-]{35}\b'),
 'PRIVATE_KEY':re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),
}
jwt=re.compile(rb'\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}')
def inspect(raw):
 if b'\0' in raw:return []
 kinds=[]
 for kind,pattern in patterns.items():
  for match in pattern.finditer(raw):
   value=match.group(0).lower()
   if not any(word in value for word in (b'fixture',b'example',b'dummy',b'fake')):
    kinds.append(kind);break
 for match in jwt.finditer(raw):
  try:
   part=match.group(0).split(b'.')[1];claim=json.loads(base64.urlsafe_b64decode(part+b'='*((-len(part))%4)))
  except Exception:continue
  if claim.get('ref')=='cqgahycxekkmjgowwldo' and claim.get('role') in ('anon','service_role'):
   kinds.append('PRODUCTION_PROJECT_JWT');break
 return kinds

lines=subprocess.check_output(['git','rev-list','--objects','HEAD'],cwd=ROOT,text=True).splitlines()
locations={line.split(' ',1)[0]:line.split(' ',1)[1] if ' ' in line else '' for line in lines}
metadata=subprocess.run(['git','cat-file','--batch-check=%(objectname) %(objecttype) %(objectsize)'],cwd=ROOT,input='\n'.join(locations)+'\n',stdout=subprocess.PIPE,text=True,check=True).stdout
reader=subprocess.Popen(['git','cat-file','--batch'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
findings=[];checked=0
try:
 for line in metadata.splitlines():
  oid,kind,size=line.split();size=int(size)
  if kind!='blob' or size>8_000_000:continue
  reader.stdin.write((oid+'\n').encode());reader.stdin.flush()
  header=reader.stdout.readline().split();raw=reader.stdout.read(int(header[2]));assert reader.stdout.read(1)==b'\n'
  checked+=1
  for category in inspect(raw):findings.append({'category':category,'object':oid,'path':locations[oid]})
finally:
 reader.stdin.close();reader.wait()
manifest=json.loads((ROOT/'.scratch/discovery-task-150/release-audit-manifest.json').read_text())
for path in manifest['files']:
 for category in inspect((ROOT/path).read_bytes()):findings.append({'category':category,'path':path,'scope':'CURRENT_RELEASE'})
report={'reachableBlobsChecked':checked,'currentReleaseFilesChecked':len(manifest['files']),
 'findingCount':len(findings),'findings':findings,'valuesLogged':False,'allPiiDetectionClaimed':False}
(ROOT/'.scratch/discovery-task-150/release-secret-pattern-result.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='findings'}))
raise SystemExit(1 if findings else 0)
