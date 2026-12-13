"""Follow the official property-information guide linked by source54."""
from pathlib import Path
import runpy,json,sys,os
from urllib.parse import urljoin
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
url='https://www.minneapolismn.gov/resident-services/property-housing/property-information-search/'
m=_json((BASE/'property-guide/manifest.json').read_bytes());item=m[-1]
body=(BASE/'property-guide'/item['rawFile']).read_bytes()
assert _hash(body)==item['rawHash'] and item['status']==200
os.umask(0o077)
program=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/minneapolis-current-20261213.read.py'))
parser=program['Links']();parser.feed(body.decode())
assert any(tag=='a' and urljoin(item['url'],path)==url for tag,path in parser.items)
print(json.dumps(program['read'](('property-information-guide',url))))
