"""Read the unarchived permit's original fields and exact parcel reference."""
from pathlib import Path
from urllib.parse import urlencode
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from austin_pr_archive import capture
from austin_site_review import match_parcel, parcel_source, parcel_url, read_parcels
from discovery_archive_packet import _hash
from review_permit_cohort import TX, checks_for, parse_original, resolve
from run_discovery import PublicReadTransport, ScanError

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry = json.loads((D / 'registered-current-1221.private.json').read_bytes())['rows'][0]['registry']
packet = json.loads((D / 'austin-current-20261221/packet.private.json').read_bytes())
old = json.loads((D / 'primary-batch-scope-1220.private.json').read_bytes())['rows'][0]['scope']['leads']
old_ids = {i['parent']['source_record_id'] for i in old if i['parentSourceKey'] == TX}
candidate, = [i for i in packet['candidates'] if i['recordId'] not in old_ids]
parent = next(i['rawPayload'] for i in packet['records'] if i['recordId'] == candidate['recordId'])
source = resolve(registry, 87, TX)
assert source == packet['source']
_, _, fields, where = checks_for(TX, [parent])[0]
url = source['endpoint'] + '?' + urlencode({'$select':fields, '$where':where, '$limit':2})
os.umask(0o077)
directory = D / 'austin-new-original-1221'
transport = PublicReadTransport(directory, request_limit=2)
transport.prepare(url)
if not transport.robots.can_fetch('SignFlow-public-source-review',url) or transport.robots.request_rate('SignFlow-public-source-review'):
    raise ScanError('AUSTIN_ORIGINAL_POLICY')
if (transport.robots.crawl_delay('SignFlow-public-source-review') or 0) > 1:
    raise ScanError('AUSTIN_ORIGINAL_RATE')
response = transport.read(url)
transport.capture(dict(response,kind='ORIGINAL_FIELDS',url=url,sourceId=source['id'],sourceVersion=source['version'],permissionUrl=source['permissionUrl']))
original, rows = capture(directory, _hash((directory/'manifest.json').read_bytes()), source, 'ORIGINAL_FIELDS', url)
assert isinstance(rows, list) and len(rows)==1
parsed = parse_original(parent, rows)
reference_dir = D / 'austin-new-parcel-1221'
proof_count = read_parcels(registry, 87, rows, reference_dir)
reference = parcel_source(registry,87)
site, groups = capture(reference_dir,_hash((reference_dir/'manifest.json').read_bytes()),reference,'SITE_ONLY',parcel_url(rows))
proof = match_parcel(rows[0], groups)
assert bool(proof)==bool(proof_count)
print(json.dumps(dict(sourceId=source['id'], appliedOn=candidate['appliedOn'], originalHash=original['rawHash'],
    siteHash=site['rawHash'], siteProven=bool(proof), originalSubjects=len(parsed['subjects']),
    originalPhones=len(parsed['contacts']), details=parsed['detailsStatus'], contacts=parsed['contactsStatus'],
    attachments=parsed['attachmentsStatus'], candidates=1, cloudWrites=0, requests=4),sort_keys=True))
