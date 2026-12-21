"""Read literal contact labels and sign-retention notes on a known original application drawing."""

import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
from runpy import run_path
from subprocess import run
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'scripts/contacts'))
from discovery_archive_packet import _hash, _private_file

original = run_path(str(HERE / 'nola-attachment-20261221.verify.py'))
check, phone = original['check'], original['PHONE']
email = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')


def number(value):
    return re.sub(r'\D', '', value)[-10:]


def title_block(page):
    lines = page.splitlines()
    anchors = [(i, hit.start()) for i, line in enumerate(lines)
               for hit in re.finditer(r'(?<!\S)CIVIL/STRUCTURAL\s*$', line)]
    check(len(anchors) == 1, 'TITLE_BLOCK_COLUMN')
    civil, column = anchors[0]
    window = range(max(civil - 10, 0), civil)
    check(sum(bool(re.search(r'\bAIA\b', lines[i][column:])) for i in window) >= 2, 'TITLE_BLOCK_AIA_LABELS')
    found = {}
    for i in window:
        segment = lines[i][column:]
        for hit in phone.finditer(segment):
            # Match the literal labels in this drawing's title block.
            marker = re.fullmatch(r'\s*\(([TC])\)\s*', segment[:hit.start()])
            if marker:
                key = marker[1]
                check(key not in found, 'TITLE_BLOCK_CONTACT_CARDINALITY')
                found[key] = (i + 1, column + hit.start() + 1, hit.group())
    check(set(found) == {'T','C'} and number(found['T'][2]) != number(found['C'][2]), 'TITLE_BLOCK_LABELED_PHONES')
    return found


def document_scope(pages):
    check(len(pages) == 36 and all(page.strip() for page in pages), 'WHOLE_DOCUMENT_TEXT')
    number_matches = [match.group() for page in pages for match in phone.finditer(page)]
    email_matches = [match.group() for page in pages for match in email.finditer(page)]
    retained = []
    for page_number,page in enumerate(pages,1):
        for line_number,line in enumerate(page.splitlines(),1):
            for block in re.split(r'\s{4,}', line):
                existing_stays = re.search(r'\bexisting\b.{0,32}\bsign(?:s|age)?\s+to\s+remain\b',block,re.I)
                existing_reinstall = re.search(r'\breinstall\s+existing\b.{0,30}\bsign(?:s|age)?\b',block,re.I)
                if existing_stays or existing_reinstall:
                    retained.append(dict(page=page_number,line=line_number,
                        scope='REINSTALL_EXISTING_SIGN' if existing_reinstall else 'RETAIN_EXISTING_SIGN'))
    return dict(pages=len(pages), numberAppearances=len(number_matches), distinctNumberTokens=len(set(map(number,number_matches))),
                emailAppearances=len(email_matches), distinctEmailTokens=len(set(v.casefold() for v in email_matches)),
                signNotes=retained, storefrontSignagePermitRequirement='UNKNOWN', buyerAuthority='UNKNOWN')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path, required=True)
    parser.add_argument('--manifest-hash', required=True)
    parser.add_argument('--cover-hash', required=True)
    args = parser.parse_args()
    raw_manifest = _private_file(args.capture,'manifest.json').read_bytes()
    raw_cover = _private_file(args.capture,'cover-roles.private.json').read_bytes()
    check(_hash(raw_manifest)==args.manifest_hash and _hash(raw_cover)==args.cover_hash, 'FOLLOWUP_INPUT_HASH')
    robot,response = json.loads(raw_manifest)
    cover = json.loads(raw_cover)
    path = _private_file(args.capture,response['rawFile'])
    check(response['kind']=='ATTACHMENT' and response['status']==200 and response['bodyComplete']
        and cover['rawHash']==response['rawHash']==_hash(path.read_bytes()) and cover['manifestHash']==args.manifest_hash
        and cover['sameAddressOnCover'], 'FOLLOWUP_ORIGINAL')
    pages = run(['pdftotext','-layout',str(path),'-'],capture_output=True,check=True,timeout=35).stdout.decode().split('\f')
    check(pages[-1]=='', 'FOLLOWUP_PDF_END')
    scope = document_scope(pages[:-1])
    check(list(original['field_blocks'](pages[0]))==cover['contacts'], 'FOLLOWUP_EXISTING_ROLES')
    contacts = title_block(pages[0])
    known = {number(item['contactValue']) for item in cover['contacts']}
    check(not ({number(values[2]) for values in contacts.values()} & known), 'FOLLOWUP_CONTACT_DUPLICATE')
    fields = [dict(roleLabel='AIA TITLE BLOCK', sourcePhoneLabel=f'({label})', method='PRIMARY_APPLICATION_RECORD',
            contactValue=value, selector=f'pdf:page=1#line={line}:col={column}')
        for label, (line, column, value) in sorted(contacts.items())]
    data = dict(rawHash=cover['rawHash'], applicationRecordId=cover['applicationRecordId'],
        attachmentUrl=cover['attachmentUrl'], observedAt=cover['observedAt'],
        fields=fields,
        confidenceCalculated=False, reachability='UNKNOWN', **scope)
    output = json.dumps(data,sort_keys=True).encode()
    destination = args.capture / 'full-review.private.json'
    os.umask(0o077)
    if destination.exists():
        check(_private_file(args.capture,destination.name).read_bytes()==output, 'FOLLOWUP_REPLAY')
    else:
        with os.fdopen(os.open(destination,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(output)
    print(json.dumps(dict(scope, rawHash=cover['rawHash'], explicitTitleBlockPhoneLabels=sorted(contacts),
        matchedExistingEngineeringFields=len(known), candidateRoleLabels=['AIA TITLE BLOCK'],
        separateOriginalContactAssessment='IN_PROGRESS', confidenceCalculated=False,
        distinctNumberTokensUnclassified=scope['distinctNumberTokens']-len(known)-2,
        cloudWrites=0),sort_keys=True))


if __name__=='__main__':
    main()
