"""Build the original-PDF archive command only from exact private captures and current preflight."""
import argparse
import json
import os
from pathlib import Path
import sys
from runpy import run_path
from subprocess import run
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash, _instant, _json_bytes, _private_file
from discovery_archive_sql import _render_plan
from primary_backfill import normalize

HERE = Path(__file__).resolve().parent
PROJECT = 'cqgahycxekkmjgowwldo'
ACTOR = 'system:task150:nola-original-pdf-v1'
ORGANIZATION = 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
PORTAL_KEY = 'contact:nola-onestop-original-attachments'
PERMISSION = 'https://nola.gov/search-permits/'
ROLE_BLOCKS = run_path(str(HERE/'nola-attachment-20261221.verify.py'))['field_blocks']


def check(ok, label):
    if not ok:
        raise ValueError('NOLA_PDF_ARCHIVE_' + label)


def plan(root):
    read = lambda name: json.loads(_private_file(root,name).read_bytes())
    scope = read('nola-attachment-1221-preflight.private.json')['rows'][0]['scope']
    source = scope['currentSource']
    parent, = scope['parents']
    check(scope['projectRef']==PROJECT and source['id']==parent['parent_source_id']==335
          and source['version']==parent['source_version']==1 and source['discoveryRoute']
          and source['permission']=='PUBLIC_READ' and parent['original_bytes_match']
          and source['hash']==parent['configuration_hash'] and not scope['portalSources']
          and not scope['existingOriginals'] and scope['existingContacts']==0,'CURRENT_PREFLIGHT')
    directory = root/'nola-attachment-1221'
    manifest = _private_file(directory,'manifest.json').read_bytes()
    _, response = json.loads(manifest)
    extraction = json.loads(_private_file(directory,'cover-roles.private.json').read_bytes())
    raw = _private_file(directory,response['rawFile']).read_bytes()
    check(response['bodyComplete'] and response['status']==200 and response['kind']=='ATTACHMENT'
          and _hash(raw)==response['rawHash']==extraction['rawHash']
          and _hash(manifest)==extraction['manifestHash'] and 0<len(raw)<=32_000_000
          and extraction['confidenceCalculated'] is False,'ORIGINAL_BYTES')
    proof_dir = root/'nola-attachment-1221-binding-current'
    binding = json.loads(_private_file(proof_dir,'binding.private.json').read_bytes())
    binding_manifest = _private_file(proof_dir,'manifest.json').read_bytes()
    _, detail, script = json.loads(binding_manifest)
    check(_hash(binding_manifest)==binding['manifestHash'] and detail['status']==200
          and detail['kind']=='DETAIL_REDACTED' and detail['originalBytesPersisted'] is False
          and _hash(_private_file(proof_dir,detail['rawFile']).read_bytes())==binding['detailRedactedHash']==detail['rawHash']
          and script['kind']=='PUBLIC_SCRIPT' and script['status']==200
          and _hash(_private_file(proof_dir,script['rawFile']).read_bytes())==binding['scriptHash']==script['rawHash']
          and detail['originalResponseHash']==binding['detailOriginalHash'] and detail['url']==binding['detailUrl']
          and binding['sourceRecordAndSiteMatch'] and binding['attachmentUrl']==response['url']==extraction['attachmentUrl']
          and binding['applicationRecordId']==parent['source_record_id']==extraction['applicationRecordId']
          and _instant(parent['observed_at'])<=_instant(response['observedAt'])<=_instant(binding['observedAt']),
          'PUBLISHED_ATTACHMENT_BINDING')
    storage = read('nola-attachment-1221-storage-receipt.private.json')
    check(storage['projectRef']==PROJECT and storage['bucket']=='discovery-originals'
          and storage['hash']==response['rawHash'] and storage['bytes']==len(raw)
          and storage['private'] and storage['anonymousDownloadBlocked'] and storage['downloadHashVerified']
          and storage['objectPath']=='sha256/'+response['rawHash'][7:]+'.pdf',
          'PRIVATE_STORAGE_RECEIPT')
    old = root.parent/'task150-nola-primary-three-20261210'
    targets = json.loads(_private_file(old,'inputs.private.json').read_bytes())['targets']
    target, = [r for r in targets if r['recordId']==parent['source_record_id']]
    check((target['address'],target['unit'],target['permitNumber'])
            ==(parent['address'],parent['unit'],parent['permitnumber']), 'CURRENT_PARENT_BINDING')
    page = run(['pdftotext','-f','1','-l','1','-layout','-','-'],input=raw,
               capture_output=True,check=True,timeout=30).stdout.decode()
    check(normalize(parent['address'].split(',')[0]) in normalize(page), 'ORIGINAL_SITE')
    contacts = list(ROLE_BLOCKS(page))
    check(contacts==extraction['contacts'] and len(contacts)==2, 'EXTRACTION_REPLAY')
    for row in contacts:
        row['candidateKey'] = 'nola-pdf-appearance:' + _hash(_json_bytes(
            [parent['id'],response['rawHash'],row['fieldSelector']]))[7:]
    intent = 'nola-original-pdf-v1:' + _hash(_json_bytes([parent['parent_id'],response['rawHash']]))[7:]
    urls = [urlsplit(u).netloc for u in (response['url'],binding['detailUrl'])]
    check(urls==['onestopapp.nola.gov']*2,'ORIGIN')
    return dict(items=[parent['id']],organization=ORGANIZATION,actor=ACTOR,intent=intent,
        parentSource={k:source[k] for k in ('id','version','hash')},portalKey=PORTAL_KEY,permissionUrl=PERMISSION,
        portalConfiguration=dict(rule='nola-original-attachment-v1',independenceKey='city-of-new-orleans:onestop',
            publisher='City of New Orleans',primarySurface='PUBLIC_APPLICATION_ATTACHMENT',
            directOriginalFields=True,automaticDiscovery=False,publicRedistributionAuthorized=False,
            firstObservedManifestHash=extraction['manifestHash']),
        lead=dict(id=parent['id'],key=parent['lead_key'],address=parent['address'],unit=parent['unit'],
            appliedOn=parent['applied_on'],parentId=parent['parent_id'],applicationId=parent['source_record_id'],
            parentHash=parent['raw_hash'],permit=parent['permitnumber']),
        observedAt=response['observedAt'],url=response['url'],rawHash=response['rawHash'],
        payload=dict(format='ORIGINAL_PDF_PRIVATE_OBJECT_V1',httpStatus=200,method='GET',
            organization=ORGANIZATION,actor=ACTOR,idempotencyKey=intent,manifestHash=extraction['manifestHash'],
            storage=dict(bucket=storage['bucket'],path=storage['objectPath'],bytes=storage['bytes'],sha256=storage['hash']),
            linkBinding=binding,primaryExtraction=dict(ruleVersion='nola-original-attachment-v1',
                leadKey=parent['lead_key'],applicationRecordId=parent['source_record_id'],
                fieldOrigin='ORIGINAL_PDF_PAGE',page=1,contacts=contacts,confidenceCalculated=False,
                scope='COVER_ENGINEERING_FIELDS_ONLY',purchaseAuthority='UNKNOWN',
                reachability='UNKNOWN',wholeDocumentReviewComplete=False)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args = parser.parse_args()
    payload = plan(args.private)
    sql = _render_plan(payload,(HERE/'nola-attachment-20261221.archive.sql').read_text()).replace(
        'set local lock_timeout=', 'set local role service_role;\nset local lock_timeout=',1).encode()
    check(args.output.resolve().is_relative_to(args.private.resolve()), 'PRIVATE_SQL_REQUIRED')
    os.umask(0o077)
    if args.output.exists():
        check(args.output.read_bytes()==sql and args.output.stat().st_mode & 0o077==0,'PLAN_REPLAY')
    else:
        with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(sql)
    print(json.dumps(dict(projectRef=PROJECT,actor=ACTOR,organization=ORGANIZATION,leadId=payload['lead']['id'],
        parentId=payload['lead']['parentId'],sourceId=335,sqlHash=_hash(sql),idempotencyKey=payload['intent'],
        contactRowsPrepared=2,confidenceCalculated=False,cloudWrites=0),sort_keys=True))


if __name__=='__main__':
    main()
