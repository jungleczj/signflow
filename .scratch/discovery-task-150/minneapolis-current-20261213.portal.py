"""Official property app entry; no address or person query."""
from pathlib import Path
import runpy,sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
p=BASE/'property-information-guide';m=_json((p/'manifest.json').read_bytes());i=m[-1];body=(p/i['rawFile']).read_bytes()
url='https://apps.ci.minneapolis.mn.us/AddressPortalApp/'
assert _hash(body)==i['rawHash'] and i['status']==200 and url.encode() in body
os.umask(0o077)
program=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/minneapolis-current-20261213.read.py'))
print(json.dumps(program['read'](('property-address-app',url))))
