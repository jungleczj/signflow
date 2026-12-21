"""Confirm exact shared archive changes and byte-verified private storage."""
import argparse
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_private_file


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private',required=True,type=Path)
    args=parser.parse_args()
    def load(name):
        return json.loads(_private_file(args.private,name).read_bytes())
    def read(label,key):
        record,=load(f'nola-pdf-1221-{label}.private.json')['rows']
        return record[key]
    before,after,repeat_after=[read(label,'result') for label in ('before','after','repeat-after')]
    write,replay=[read(label,'receipt') for label in ('apply','repeat')]
    keys=('sourceDelta','routeDelta','originalDelta','contactDelta','evidenceDelta','searchDelta')
    assert [write[key] for key in keys]==[1,1,1,2,4,1]
    assert all(replay[key]==0 for key in keys) and all(
        write[key]==replay[key] for key in ('sourceId','leadId','originalId','verificationMethod','confidenceCalculated'))
    assert after==repeat_after
    assert before['parentHashStillMatches'] and after['parentHashStillMatches']
    assert not before['originals'] and not before['contacts'] and not before['searches']
    original,=after['originals']
    assert original['roleFields']==2 and original['confidenceCalculated'] is False
    assert original['matchesStoredHash'] and original['catalogStatus']=='VERIFIED'
    assert original['id']==write['originalId'] and original['sourceId']==write['sourceId']
    assert after['contactRoute']==1 and after['evidence']==4
    assert after['searches']==[dict(sourceId=write['sourceId'],outcome='FOUND',resultCount=2)]
    assert sorted(row['role'] for row in after['contacts'])==['CIVIL/STRUCTURAL','MEP ENGINEER']
    assert all(row['channel']=='PHONE' and row['method']=='PRIMARY_APPLICATION_RECORD'
        and row['permission']=='REVIEW_REQUIRED' and row['buyerAuthority']=='UNKNOWN' and row['reachability']=='UNKNOWN'
        and row['suppression']=='UNASSESSED' and row['literalValueMatches'] for row in after['contacts'])
    storage=load('nola-attachment-1221-storage-receipt.private.json')
    assert storage['hash']==original['rawHash'] and storage['bytes']==original['bytes']
    assert storage['private'] and storage['anonymousDownloadBlocked'] and storage['downloadHashVerified']
    assert storage['bucketCreated'] and storage['objectUploaded'] and storage['publicRouteStatus'] in (400,401,403,404)
    payload_path=args.private/'nola-attachment-1221-v2.reviewed.sql'
    print(json.dumps(dict(sourceId=write['sourceId'],originalId=write['originalId'],leadId=write['leadId'],
        applied={k:write[k] for k in keys},replayed={k:replay[k] for k in keys},privateBucket=storage['bucket'],
        originalBytes=storage['bytes'],originalHash=storage['hash'],anonymousDownloadBlocked=True,
        repeatReadbackEqual=True,parentUnchanged=True,sourceRoles=[r['role'] for r in after['contacts']],
        scoredContacts=0,publicBusinessPermissionPending=2,queryHash=_hash(payload_path.read_bytes())),
        sort_keys=True))


if __name__=='__main__':
    main()
