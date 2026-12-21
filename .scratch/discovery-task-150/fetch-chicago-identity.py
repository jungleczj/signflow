"""Fixed official BACP identity path, bounded anonymous GETs.

Business/owner values remain in ignored 0600 evidence. No names in stdout,
external person searches, outreach, cloud writes, or owner-as-tenant guessing.
"""
from pathlib import Path
import datetime as dt
import hashlib
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-chicago-identity'
OUT.mkdir(mode=0o700, exist_ok=True)
MAN = OUT / 'requests.json'
BASE = 'https://data.cityofchicago.org'
CTX = ssl.create_default_context(cafile=certifi.where())
MAX_REQUESTS = 12
robots = urllib.robotparser.RobotFileParser()
robots.parse((ROOT / 'private/discovery-contact-review-20261205/task150-source-probe/robots-data.cityofchicago.org.response').read_text().splitlines())


def fetch(name, url, limit=100):
    entries = json.loads(MAN.read_text()) if MAN.exists() else []
    old = next((entry for entry in entries if entry['name'] == name), None)
    if old:
        if old.get('status') != 200: return None
        raw = (ROOT / old['path']).read_bytes()
        assert old['rawHash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
        return raw
    assert url.startswith(BASE + '/') and len(entries) < MAX_REQUESTS and limit <= 100
    assert robots.can_fetch('SignFlow-public-source-review', url)
    if any(entry.get('status') in (401,403,429) for entry in entries):
        raise RuntimeError('ACCESS_BLOCKED_NO_RETRY')
    time.sleep(1.1)
    entry = {'name':name,'url':url,'observedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'maxRows':limit}
    raw = b''
    try:
        request = urllib.request.Request(url, headers={'User-Agent':'SignFlow-public-source-review/1.0','Accept':'application/json'})
        with urllib.request.urlopen(request, context=CTX, timeout=25) as response:
            entry['status']=response.status;entry['finalUrl']=response.url;raw=response.read(5_000_001)
    except urllib.error.HTTPError as error:
        entry['status']=error.code;raw=error.read(500001)
    except Exception as error: entry['errorType']=type(error).__name__
    if raw:
        path=OUT/(name+'.response')
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as file: file.write(raw)
        entry.update({'path':str(path.relative_to(ROOT)),'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest(),'bytes':len(raw)})
    entries.append(entry)
    if not MAN.exists(): os.close(os.open(MAN,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600))
    MAN.write_text(json.dumps(entries,indent=2))
    print(json.dumps({'name':name,'status':entry.get('status'),'bytes':len(raw),'errorType':entry.get('errorType')}),flush=True)
    return raw if entry.get('status')==200 else None


def soda(name,dataset,params):
    return fetch(name,BASE+'/resource/'+dataset+'.json?'+urllib.parse.urlencode(params),int(params.get('$limit',100)))


if __name__=='__main__':
    fetch('business-licenses-metadata',BASE+'/api/views/r5kz-chrr.json')
    fetch('business-owners-metadata',BASE+'/api/views/ezma-pppn.json')
