"""Verify bounded archive receipts and recompute original field coverage from saved bytes."""
import base64
from collections import Counter
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from discovery_archive_packet import _hash
from la_application_review import inspect_row
from source_dispatch import discovery_plan

D = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'
EVIDENCE = ROOT / '.scratch/discovery-task-150'
REF = 'cqgahycxekkmjgowwldo'


def one(label, key):
    row, = json.loads((D / f'{label}.private.json').read_bytes())['rows']
    return row[key]


def evidence(name):
    return json.loads((EVIDENCE / name).read_bytes())


def verify_los_angeles():
    prefix = 'la-current-1221'
    before = one(f'{prefix}-before', 'review')
    after = one(f'{prefix}-after', 'review')
    repeat = one(f'{prefix}-repeat-after', 'review')
    first = one(f'{prefix}-apply', 'receipt')
    replay = one(f'{prefix}-repeat', 'receipt')
    plan = json.loads((D / f'{prefix}.plan.private.json').read_bytes())
    assert before['projectRef'] == after['projectRef'] == REF
    assert after == repeat and before['oldLeadHash'] == after['oldLeadHash']
    assert not before['rows'] and len(after['rows']) == 6
    assert frozenset(first['items'][0]) == frozenset(replay['items'][0])
    for receipt, increment in ((first, 6), (replay, 0)):
        assert receipt['itemCount'] == 6 and receipt['sourceId'] == 332 and receipt['regionId'] == 11
        assert receipt['leadDelta'] == receipt['recordDelta'] == increment
        assert receipt['contactsWritten'] == receipt['checkpointsAdvanced'] == 0
        assert receipt['idempotencyKey'] == plan['idempotencyKey']
    assert first['items'] == replay['items']
    assert after['counts'] == dict(before['counts'], leads=before['counts']['leads']+6, raw=before['counts']['raw']+6)
    assert Counter((row['rawHash'],row['appliedOn']) for row in after['rows']) == Counter(
        (item['rawHash'], item['appliedOn']) for item in plan['items'])
    for row in after['rows']:
        assert (row['bodyHashValid'],row['identityStatus'],row['signCheckStatus'],row['supplierSelection'],
                row['contactSurfaces']) == (True,'UNKNOWN','NOT_CHECKED','UNKNOWN','NOT_RUN')
    outcomes = []
    for item in plan['items']:
        payload = item['rawPayload']
        assert item['unit'] is None
        scope = dict(permission_status=plan['source']['permission'],bytes_valid=True,region_id=11,source_id=332,
            raw_hash=item['rawHash'],record_key=_hash(item['recordId'].encode()),format=payload['format'],
            canonical_hash=payload['rowCanonicalHash'],location_key=_hash(item['address'].encode()),
            unit_key=None,applied_on=item['appliedOn'])
        outcome = inspect_row(scope,base64.b64decode(payload['body'],validate=True))
        assert not outcome['sourceExhausted'] and not outcome['externalEligible'] and not outcome['confidenceCalculated']
        assert (outcome['detail'],outcome['contacts'],outcome['attachments']) == ('NOT_RUN',)*3
        outcomes.append(outcome['outcome'])
    public = one(f'{prefix}-public','result')
    assert public['newItems'] == public['newWithSource'] == public['expected'] == 6
    assert public['contactCount'] == 0 and not public['truncated']
    return dict(before=before['counts'], after=after['counts'], candidateDelta=6, originalsDelta=6,
                repeatDelta=0, existingLeadHashUnchanged=True, apiFieldsOnly=dict(Counter(outcomes)),
                originalSurfaces='NOT_RUN',public=public)


def verify_new_york():
    prefix = 'nyc-current-1221'
    before = one(f'{prefix}-before', 'review')
    after = one(f'{prefix}-after', 'review')
    repeat = one(f'{prefix}-repeat-after', 'review')
    first = one(f'{prefix}-apply', 'receipt')
    replay = one(f'{prefix}-repeat', 'receipt')
    plan = json.loads((D / f'{prefix}.plan.private.json').read_bytes())
    assert before['projectRef'] == after['projectRef'] == repeat['projectRef'] == REF
    assert after == repeat and before['oldLeadHash'] == after['oldLeadHash'] and not before['rows']
    assert after['counts'] == dict(before['counts'],leads=before['counts']['leads']+1,raw=before['counts']['raw']+1)
    row, = after['rows']
    item, = plan['items']
    assert (row['bodyHashValid'],row['sourceId'],row['rawHash'],row['appliedOn']) == (True,345,item['rawHash'],item['appliedOn'])
    assert (row['identityStatus'],row['signCheckStatus'],row['supplierSelection'],row['contactSurfaces']) == (
        'UNKNOWN','NOT_CHECKED','UNKNOWN','NOT_RUN')
    for receipt, increment in ((first, 1), (replay, 0)):
        assert receipt['itemCount'] == 1 and receipt['sourceId'] == 345 and receipt['regionId'] == 65
        assert receipt['leadDelta'] == receipt['recordDelta'] == increment
        assert receipt['contactsWritten'] == receipt['checkpointsAdvanced'] == 0
        assert receipt['idempotencyKey'] == plan['idempotencyKey']
    assert first['items'] == replay['items']
    public = one(f'{prefix}-public','result')
    assert public['newItems'] == public['newWithSource'] == public['expected'] == 1
    assert public['contactCount'] == 0 and not public['truncated']
    return dict(before=before['counts'],after=after['counts'],candidateDelta=1,originalsDelta=1,
                repeatDelta=0,existingLeadHashUnchanged=True,public=public)


def verify_austin():
    prefix = 'austin-new-1221'
    before = one(f'{prefix}-before','result')
    after = one(f'{prefix}-after','result')
    repeat = one(f'{prefix}-repeat-after','result')
    assert before['projectRef'] == after['projectRef'] == repeat['projectRef'] == REF
    assert not before['rows'] and len(after['rows']) == 1 and repeat['rows'] == after['rows']
    assert after['sourceParentHashes'] == before['sourceParentHashes'] == repeat['sourceParentHashes']
    assert after['source'] == before['source'] == repeat['source']
    assert repeat['counts'] == after['counts'] == dict(before['counts'],raw=before['counts']['raw']+1)
    row, = after['rows']
    review = evidence('austin-new-original-20261221.plan.json')
    assert row['rawHash'] == review['originalHash'] and row['actor'] == review['actor']
    capture_time = review['captureTime'].replace('Z','+00:00')
    assert row['observedAt'] == capture_time and row['bodyHashValid'] is True
    assert row['recordHash'] not in after['sourceParentHashes']
    assert (row['roles'],row['phones'],row['confidenceCalculated'],row['site']) == (2,2,False,'SITE_NOT_PROVEN')
    assert (row['details'],row['contacts'],row['attachments']) == ('NOT_RUN',)*3
    for suffix, count in (('apply',1),('repeat',0)):
        assert one(f'{prefix}-{suffix}','receipt') == dict(originalDelta=count,boundLeads=0,
            candidateDelta=0, evidenceDelta=0, phones=0, roles=2, searchDelta=0)
    return dict(before=before['counts'],after=after['counts'],originalsDelta=1,duplicateDelta=0,
                boundLeads=0,originalRoles=2,originalPhoneFields=2,verifiedWhatsAppSameNumber=0,
                exactBuildingUnconfirmed=True,extractionHash=row['extractionHash'])


def registry_counts():
    registry = one('registered-current-1221','registry')
    result = {}
    for mode in ('REVIEW','ACTIVE'):
        plan = discovery_plan(registry,mode=mode)
        assert plan['regionCount'] == 101
        counts = Counter(region['outcome'] for region in plan['regions'])
        types = Counter(region['regionType'] for region in plan['regions'])
        result[mode] = dict(regionTypes=dict(types),outcomes=dict(counts),readyTargets=plan['readyTargets'])
    return result


print(json.dumps(dict(losAngeles=verify_los_angeles(), austin=verify_austin(), newYork=verify_new_york(),
    registry=registry_counts(), nola=evidence('nola-reconcile-20261221.review.json')), sort_keys=True))
