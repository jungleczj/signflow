"""Prepare and verify only the two literal title-block fields on existing original 329."""

import argparse
import json
import os
from pathlib import Path
from runpy import run_path
from subprocess import run
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts/contacts'))
from discovery_archive_packet import _hash, _json_bytes, _private_file
from discovery_archive_sql import PROJECT_REF, SCOPE, _render_plan

ACTOR = 'system:task150:nola-pdf-follow-v1'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private', type=Path, required=True)
    parser.add_argument('--run-date', choices=('1221','1222'), default='1222')
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()

    def read(name,key):
        return json.loads(_private_file(args.private, f'nola-pdf-follow-{args.run_date}-{name}.private.json').read_bytes())['rows'][0][key]

    prior = read('before','result')
    attachment, = prior['originals']
    assert prior['parentHashStillMatches'] and prior['evidence']==4 and len(prior['contacts'])==2
    assert all(c['literalValueMatches'] for c in prior['contacts'])
    assert (attachment['id'],attachment['sourceId'],attachment['version'])==(329,384,1)
    assert attachment['matchesStoredHash'] and attachment['roleFields']==2 and attachment['catalogStatus']=='VERIFIED'
    capture = args.private/'nola-attachment-1221'
    manifest = json.loads(_private_file(capture,'manifest.json').read_bytes())
    storage = json.loads(_private_file(args.private,'nola-attachment-1221-storage-receipt.private.json').read_bytes())
    pdf = _private_file(capture,manifest[-1]['rawFile'])
    extraction = json.loads(_private_file(capture,'full-review.private.json').read_bytes())
    assert storage['projectRef']==PROJECT_REF and storage['hash']==attachment['rawHash']==manifest[-1]['rawHash']
    assert storage['private'] and storage['downloadHashVerified'] and storage['anonymousDownloadBlocked']
    assert storage['hash']==extraction['rawHash']==_hash(pdf.read_bytes()) and storage['bytes']==attachment['bytes']==pdf.stat().st_size
    assert extraction['attachmentUrl']==manifest[-1]['url'] and extraction['observedAt']==manifest[-1]['observedAt']
    assert extraction['applicationRecordId']=='1125686' and extraction['confidenceCalculated'] is False
    replay = run_path(str(HERE/'nola-attachment-20261221.follow.py'))
    page = run(['pdftotext','-f','1','-l','1','-layout',str(pdf),'-'],capture_output=True,check=True,timeout=30).stdout.decode()
    original = replay['title_block'](page)
    fields = [dict(roleLabel='AIA TITLE BLOCK',sourcePhoneLabel=f'({label})',method='PRIMARY_APPLICATION_RECORD',
            contactValue=value,selector=f'pdf:page=1#line={line}:col={column}')
        for label,(line,column,value) in sorted(original.items())]
    assert fields == extraction['fields']
    for field in fields:
        field['candidateKey'] = 'nola-pdf-appearance:' + _hash(_json_bytes([34,storage['hash'],field['selector']]))[7:]
    intent = 'nola-pdf-title-block-v1:' + _hash(_json_bytes([34,329,storage['hash']]))[7:]
    payload = {k:extraction[k] for k in ('rawHash','applicationRecordId','attachmentUrl','observedAt')}
    payload.update(items=[34],fields=fields,organization=SCOPE,actor=ACTOR,intent=intent)
    sql = _render_plan(payload,(HERE/'nola-attachment-20261221.follow.sql').read_text()).replace(
        'set local lock_timeout=', 'set local role service_role;\nset local lock_timeout=',1).encode()
    sql_path = args.private/f'nola-pdf-follow-{args.run_date}.reviewed.sql'
    report = dict(originalId=329,sourceId=384,leadId=34,projectRef=PROJECT_REF,organization=SCOPE,actor=ACTOR,
                  idempotencyKey=intent,sqlHash=_hash(sql),rawHash=payload['rawHash'],fieldCount=2,confidenceCalculated=False)
    if args.verify:
        assert _private_file(args.private,sql_path.name).read_bytes()==sql
        first, repeat = (read(name,'receipt') for name in ('apply','repeat'))
        keys = ('contactDelta','evidenceDelta','searchDelta','originalDelta')
        assert [first[k] for k in keys]==[2,4,1,0] and all(repeat[k]==0 for k in keys)
        assert all(first[k]==repeat[k]==report[k] for k in ('originalId','leadId','sourceId','confidenceCalculated'))
        after, repeat_after = (read(name,'result') for name in ('after','repeat-after'))
        assert after==repeat_after and after['originals']==prior['originals']
        assert after['parentHashStillMatches'] and after['contactRoute']==prior['contactRoute']==1
        assert after['evidence']==8 and len(after['searches'])==2 and len(after['contacts'])==4
        ours = [row for row in after['contacts'] if row['role'].startswith('AIA TITLE BLOCK')]
        assert sorted(row['role'] for row in ours)==['AIA TITLE BLOCK (C)','AIA TITLE BLOCK (T)']
        assert all(row['method']=='PRIMARY_APPLICATION_RECORD' and row['permission']=='REVIEW_REQUIRED'
                   and row['buyerAuthority']==row['reachability']=='UNKNOWN' for row in ours)
        assert len(ours)==len(fields)==2
        for field in fields:
            row, = [row for row in ours if row['candidateKey']==field['candidateKey']]
            assert row['valueHash']==_hash(field['contactValue'].encode())
            assert row['evidenceRationale']==['Literal AIA title block '+field['sourcePhoneLabel']+' at '+field['selector']]*2
        report.update(cloudWrites=True,originalUnchanged=True,contactDelta=2,evidenceDelta=4,searchDelta=1,repeatDelta=0)
    else:
        os.umask(0o077)
        if sql_path.exists():
            assert _private_file(args.private,sql_path.name).read_bytes()==sql
        else:
            with os.fdopen(os.open(sql_path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:
                out.write(sql)
        report['cloudWrites'] = False
    print(json.dumps(report,sort_keys=True))


if __name__ == '__main__':
    main()
