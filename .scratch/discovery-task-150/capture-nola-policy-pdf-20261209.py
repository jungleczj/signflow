import json,urllib.request,urllib.error,urllib.robotparser,ssl,sys,hashlib,os,subprocess,shutil
from pathlib import Path
from datetime import datetime,timezone
import certifi
sys.path.insert(0,'scripts/contacts')
from run_discovery import NoRedirect
base=Path('private/discovery-contact-review-20261205/task150-nola-policy-20261209')
old=json.loads((base/'manifest.json').read_text());assert old[0]['status']==200 and old[1]['status']==406
body=(base/old[1]['rawFile']).read_text();assert 'does not accept the MIME type' in body
url='https://nola.gov/nola/media/CAO/Policy/No-AA135-Data-Policy.pdf'
rp=urllib.robotparser.RobotFileParser();rp.parse((base/old[0]['rawFile']).read_text().splitlines());assert rp.can_fetch('SignFlow-public-source-review',url)
opener=urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())),NoRedirect())
request=urllib.request.Request(url,headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'application/pdf'})
out={'requestCount':1,'priorPackageRequestCount':11,'packageBudget':14,'requestAdjustment':'Correct Accept MIME only after actual406 explicitly states MIME not accepted; same URL/UA/origin, no access denial','observedAt':datetime.now(timezone.utc).isoformat(),'url':url,'cloudWrites':0}
try:
 with opener.open(request,timeout=25) as r: status=r.status;b=r.read(1000001)
except urllib.error.HTTPError as e:status=e.code;b=e.read(100001)
out.update(status=status,bytes=len(b),rawHash='sha256:'+hashlib.sha256(b).hexdigest());assert len(b)<=1000000
path=base/'policy-mime-correct.response'
with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(b)
if status==200 and b.startswith(b'%PDF-'):
 tool=shutil.which('pdftotext')
 if tool:
  text=subprocess.run([tool,str(path),'-'],capture_output=True,check=True).stdout.decode().lower()
  out.update(pdf=True,openLicenseBasis='no restrictions on copying' in text,commercialUse='commercial purpose' in text,bulkOrApi='application program interfaces' in text)
(base/'policy-mime-correct-manifest.json').write_text(json.dumps(out,indent=2))
Path('.scratch/discovery-task-150/nola-policy-mime-correct-20261209.json').write_text(json.dumps(out,indent=2));print(json.dumps(out))
