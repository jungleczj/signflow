"""Replay the exact public attachment and preserve two explicitly labelled engineering phones."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash, _instant, _private_file
from primary_backfill import normalize
from run_discovery import ScanError

HISTORY = ROOT/'private/discovery-contact-review-20261205'
OLD = HISTORY/'task150-nola-primary-three-20261210'
PHONE = re.compile(r'(?<![\d/])(?:\+?1[ .-]?)?\(?[2-9][0-9]{2}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}(?!\d)')
ROLE_LABELS = ('CIVIL/STRUCTURAL','MEP ENGINEER')


def check(value, reason):
    if not value:
        raise ScanError('NOLA_PDF_PROOF_' + reason)


def field_blocks(page):
    lines = page.splitlines()
    matches = {}
    for label in ROLE_LABELS:
        anchors = [(index,m.start()) for index,line in enumerate(lines)
                   for m in re.finditer(r'(?<!\S)'+re.escape(label)+r'\s*$',line)]
        check(len(anchors)==1, 'ROLE_HEADER_CARDINALITY')
        matches[label] = anchors[0]
    civil,mep = (matches[label] for label in ROLE_LABELS)
    check(civil[0]<mep[0] and civil[1]==mep[1] and mep[0]-civil[0]<=25, 'ROLE_COLUMN')
    end_matches = [index for index,line in enumerate(lines)
                   if index>mep[0] and line[mep[1]:].lstrip().startswith('Electrical Design')]
    check(bool(end_matches) and 0<end_matches[0]-mep[0]<=15, 'ROLE_BLOCK_END')
    for label,(start,col),end in ((ROLE_LABELS[0],civil,mep[0]),(ROLE_LABELS[1],mep,end_matches[0])):
        values = [(index+1, match.start()+col+1,match.group())
                  for index in range(start+1,end)
                  for match in PHONE.finditer(lines[index][col:])]
        check(len(values)==1, 'ROLE_PHONE_CARDINALITY')
        line,column,value = values[0]
        yield dict(sourceRoleLabel=label,role='ENGINEER',channel='PHONE',contactValue=value,
                   page=1,headerLine=start+1,fieldSelector=f'pdf:page=1#line={line}:col={column}',
                   verificationMethod='PRIMARY_APPLICATION_RECORD', buyerAuthority='UNKNOWN', reachability='UNKNOWN')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture',type=Path,required=True)
    parser.add_argument('--manifest-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    args = parser.parse_args()
    raw = _private_file(args.capture,'manifest.json').read_bytes()
    check(_hash(raw)==args.manifest_hash,'MANIFEST_HASH')
    robot,attachment = json.loads(raw)
    check(robot['kind']=='ROBOTS' and robot['status'] in (200,404) and attachment['kind']=='ATTACHMENT'
          and attachment['status']==200 and attachment['bodyComplete']
          and _instant(robot['observedAt'])<=_instant(attachment['observedAt']), 'CAPTURE_STATE')
    original_items = json.loads(_private_file(OLD,'captures.private.json').read_bytes())
    prior, = [item for item in original_items if item['kind']=='ATTACHMENT']
    check(prior['url']==attachment['url'], 'PUBLISHED_LINK')
    prior_proof = json.loads(_private_file(OLD,'result.private.json').read_bytes())
    target, = [item for item in prior_proof['targets'] if item['attachmentsStatus']=='NOT_RUN_INCOMPLETE_DOCUMENT']
    check(target['recordId']=='1125686' and target['detailsStatus']=='READ' and target['unit'] is None, 'PARENT_SCOPE')
    path = _private_file(args.capture,attachment['rawFile'])
    pdf = path.read_bytes()
    prefix = _private_file(OLD,prior['bodyFile']).read_bytes()
    check(pdf.startswith(prefix) and _hash(prefix)==prior['storedBodyHash']
          and _hash(pdf)==attachment['rawHash'] and len(pdf)==attachment['bytes'], 'CONTENT_HASH')
    text = subprocess.run(['pdftotext','-layout',str(path),'-'],capture_output=True,check=True,timeout=30).stdout
    pages = text.decode().split('\f')
    check(pages[-1]=='' and len(pages)==37 and all(page.strip() for page in pages[:-1]), 'DOCUMENT_TEXT')
    address = normalize(target['address'].split(',')[0])
    check(address and re.search(r'(?<!\w)'+re.escape(address)+r'(?!\w)',normalize(pages[0])), 'COVER_SITE')
    partial_number = normalize(target['permitNumber'])
    number_found = bool(partial_number) and partial_number in normalize(pages[0])
    rows = list(field_blocks(pages[0]))
    check(len({re.sub(r'\D','',r['contactValue']) for r in rows})==len(rows)==2, 'DISTINCT_ROLE_PHONE')
    out = dict(sourceId=335, sourceVersion=1, applicationRecordId=target['recordId'],
               attachmentUrl=attachment['url'], observedAt=attachment['observedAt'],
               rawHash=attachment['rawHash'],manifestHash=args.manifest_hash, documentBytes=len(pdf),
               contacts=rows, confidenceCalculated=False, sourcePermissionNeedsArchiveReview=True,
               sameAddressOnCover=True, applicationNumberMentionOnCover=number_found,
               binding=target['binding'], attachmentSurface='COVER_REVIEWED_OTHER_PAGES_NEED_ROLE_REVIEW')
    output = json.dumps(out,sort_keys=True).encode()
    os.umask(0o077)
    if args.output.exists():
        check(args.output.read_bytes()==output and args.output.stat().st_mode & 0o077==0, 'REPLAY_EQUALITY')
    else:
        with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(output)
    print(json.dumps(dict(sourceId=335,sourceVersion=1,pages=len(pages)-1,matchedCoverAddress=True,
        applicationNumberMentionOnCover=number_found,originalPhoneFields=len(rows),
        roles=[x['sourceRoleLabel'] for x in rows], rawHash=out['rawHash'], manifestHash=out['manifestHash'],
        confidenceCalculated=False, pageSelectors=[x['fieldSelector'] for x in rows],
        wholeDocumentRoleReviewComplete=False, archiveCommitted=False, cloudWrites=0),sort_keys=True))


if __name__=='__main__':
    main()
