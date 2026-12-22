"""Independently replay known title-block claims without emitting contact values."""

from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path
from subprocess import run

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/incremental-refresh-20261212'


def digest(body):
    return 'sha256:' + sha256(body).hexdigest()


def main():
    capture = PRIVATE / 'nola-attachment-1221'
    manifest_bytes = (capture / 'manifest.json').read_bytes()
    manifest = json.loads(manifest_bytes)
    cover = json.loads((capture / 'cover-roles.private.json').read_bytes())
    additional = json.loads((capture / 'full-review.private.json').read_bytes())
    response = manifest[-1]
    pdf = capture / response['rawFile']
    assert pdf.stat().st_mode & 0o077 == 0 and capture.stat().st_mode & 0o077 == 0
    assert digest(pdf.read_bytes()) == response['rawHash'] == cover['rawHash'] == additional['rawHash']
    assert digest(manifest_bytes) == cover['manifestHash']
    assert response['status'] == 200 and response['bodyComplete']
    assert cover['sameAddressOnCover'] is True
    assert cover['applicationRecordId'] == additional['applicationRecordId']
    assert cover['attachmentUrl'] == additional['attachmentUrl'] == response['url']
    text = run(['pdftotext', '-f', '1', '-l', '1', '-layout', str(pdf), '-'],
               check=True, capture_output=True, timeout=30).stdout.decode()
    reader = run_path(str(HERE / 'nola-attachment-20261221.follow.py'))
    phones = reader['title_block'](text)
    expected = [dict(roleLabel='AIA TITLE BLOCK', sourcePhoneLabel=f'({label})',
                     method='PRIMARY_APPLICATION_RECORD', contactValue=value,
                     selector=f'pdf:page=1#line={line}:col={column}')
                for label, (line, column, value) in sorted(phones.items())]
    assert additional['fields'] == expected
    assert additional['confidenceCalculated'] is False
    assert additional['reachability'] == additional['buyerAuthority'] == 'UNKNOWN'
    original_claims = {row['fieldSelector'] for row in cover['contacts']}
    new_claims = {row['selector'] for row in additional['fields']}
    assert len(original_claims) == len(new_claims) == 2 and not original_claims & new_claims
    print(json.dumps(dict(rawHash=response['rawHash'], originalClaimCount=len(original_claims),
                          additionalClaimCount=len(new_claims), sourceLabels=sorted(phones),
                          literalValuesAndSelectorsReplayed=True, rawPdfVerified=True,
                          roleUpgradedToBuyer=False, networkRequests=0, cloudWrites=0), sort_keys=True))


if __name__ == '__main__':
    main()
