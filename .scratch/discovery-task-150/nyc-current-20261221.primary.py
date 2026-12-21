"""Prepare NYC's exact original request from the freshly archived application's bytes."""
import argparse
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _hash
from primary_batch_plan import plan_primary_batch, write_private_plan

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry_raw = (D / 'registered-current-1221.private.json').read_bytes()
scope_raw = (D / 'nyc-current-1221-parent.private.json').read_bytes()
registry = json.loads(registry_raw)['rows'][0]['registry']
scope = json.loads(scope_raw)['rows'][0]['scope']
assert registry['projectRef'] == scope['projectRef']
assert scope['count'] == 1
item, = scope['leads']
lead, parent = item['lead'], item['parent']
assert lead['actor_key'] == 'system:task150:nyc-current:20261221'
assert lead['renovation_record_id'] == parent['id'] and parent['source_id'] == 345
assert item['parentSourceVersion'] == 4 and item['regionKey'] == 'US:NY:CITY:NEW_YORK_CITY'
assert parent['address'] == lead['address'] and parent['unit'] == lead['unit']
binding = dict(sourceId=345,sourceVersion=4,leadId=lead['id'],leadKey=lead['lead_key'],
    regionKey=item['regionKey'],renovationRecordId=parent['id'],
    parentRecord=dict(id=parent['id'],recordId=parent['source_record_id'],sourceId=parent['source_id'],
        sourceKey=item['parentSourceKey'],sourceVersion=item['parentSourceVersion'],rawHash=parent['raw_hash'],
        address=parent['address'],unit=parent['unit']),
    addressNeedle=lead['address'],unitNeedle=lead['unit'])
plan = plan_primary_batch(registry,[binding],project_ref=scope['projectRef'],organization=scope['organization'],
                          actor='system:task150:nyc-current-original:20261221')
entry, = plan['entries']
assert entry['action'] == 'READY_MANIFEST'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output',type=Path,required=True)
args = parser.parse_args()
os.umask(0o077)
summary = write_private_plan(plan,args.output)
summary.update(sourceId=345,sourceVersion=4,leadId=lead['id'],parentRecordId=parent['id'],
               registryHash=_hash(registry_raw),scopeHash=_hash(scope_raw),
               originalSiteProof='EXACT_ARCHIVED_PARENT_ADDRESS',cloudWrites=0)
print(json.dumps(summary,sort_keys=True))
