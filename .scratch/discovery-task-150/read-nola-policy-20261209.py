from pathlib import Path
import sys,json,subprocess,shutil
sys.path.insert(0,'scripts/contacts')
from run_discovery import PublicReadTransport
base=Path('private/discovery-contact-review-20261205/task150-nola-policy-20261209')
url='https://nola.gov/nola/media/CAO/Policy/No-AA135-Data-Policy.pdf'
t=PublicReadTransport(base,request_limit=2)
out={'cloudWrites':0,'requestLimit':2}
try:
 t.prepare(url);r=t.read(url);t.capture({**r,'url':url,'kind':'OFFICIAL_OPEN_DATA_POLICY'})
 out.update(status=r['status'],requests=t.requests)
 if r['status']==200 and r['body'].startswith(b'%PDF-'):
  raw=base/t.manifest[-1]['rawFile'];target=base/'policy.pdf';target.write_bytes(r['body'])
  tool=shutil.which('pdftotext')
  if tool:
   text=subprocess.run([tool,str(target),'-'],capture_output=True,check=True).stdout.decode()
   out.update(pdf=True,openLicenseBasis='no restrictions on copying' in text.lower(),commercialUse='commercial purpose' in text.lower(),bulkOrApi='application program interfaces' in text.lower(),rawHash=t.manifest[-1]['rawHash'])
except Exception as e:out.update(outcome='STOPPED',reason=type(e).__name__,requests=t.requests)
Path('.scratch/discovery-task-150/nola-policy-20261209.json').write_text(json.dumps(out,indent=2));print(json.dumps(out))
