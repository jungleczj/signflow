"""Repeatable primary application backfill before external enrichment.

The worker consumes byte-exact captured official documents with source-owned
identity/surface checks. It emits direct archive commands and pending work, not
database success. Only a real committed receipt permits an unchanged skip.
External lookup work names only missing channels after the primary review is
complete; it does not authorize AI fallback or replace original contact facts.
"""
from datetime import datetime, timezone
from hashlib import sha256
import argparse
import json
import os
from pathlib import Path
import re
from primary_application_fields import extract_application_fields, Document, RULE


def normalize(value):
    return ' '.join(re.sub(r'[^a-z0-9]', ' ', value.lower()).split())


def process_primary_document(job, body, *, receipt=None):
    if (not isinstance(job, dict) or type(job.get('leadId')) is not int or job['leadId'] < 1
            or type(job.get('sourceVersion')) is not int or job['sourceVersion'] < 1
            or any(not isinstance(job.get(k), str) or not job[k].strip() for k in
                   ('regionKey','sourceKey','applicationRecordId','recordNeedle','addressNeedle'))):
        raise ValueError('PRIMARY_JOB_INVALID')
    surfaces = job.get('surfaces')
    if (not isinstance(surfaces, dict) or set(surfaces) != {'DETAIL','CONTACTS','ATTACHMENTS'}
            or any(v not in ('READ','NO_VISIBLE_LINKS','NOT_RUN','UNAVAILABLE','NOT_ALLOWED') for v in surfaces.values())):
        raise ValueError('PRIMARY_SURFACES_INVALID')
    try:
        observed = datetime.fromisoformat(job['observedAt'].replace('Z', '+00:00'))
        if observed.tzinfo is None or observed.utcoffset().total_seconds() != 0 or observed > datetime.now(timezone.utc):
            raise ValueError()
    except (KeyError, TypeError, AttributeError, ValueError):
        raise ValueError('PRIMARY_OBSERVATION_UTC_REQUIRED') from None
    if not isinstance(body, bytes) or job.get('rawHash') != 'sha256:' + sha256(body).hexdigest():
        raise ValueError('PRIMARY_RAW_HASH_MISMATCH')
    extracted = extract_application_fields(body, page_url=job.get('url', ''), kind=job.get('kind'))
    document = Document(body).root
    visible = document.text()
    record_binding=None
    if job.get('fargoBindingContext') is not None:
        from fargo_primary_binding import verify_fargo_primary_binding
        context=job['fargoBindingContext']
        if not isinstance(context,dict) or any(not isinstance(context.get(k),dict) for k in ('source','binding','report')):
            raise ValueError('PRIMARY_FARGO_CONTEXT_INVALID')
        source=context['source'];binding=context['binding'];parent=binding.get('parentRecord',{})
        expected={'leadId':binding.get('leadId'),'regionKey':binding.get('regionKey'),'sourceKey':source.get('key'),
            'sourceVersion':source.get('version'),'applicationRecordId':parent.get('recordId'),
            'recordNeedle':binding.get('recordNeedle'),'addressNeedle':binding.get('addressNeedle'),
            'url':binding.get('url'),'kind':'FARGO_PERMIT'}
        if any(job.get(k)!=v for k,v in expected.items()):raise ValueError('PRIMARY_FARGO_JOB_BINDING_MISMATCH')
        record_binding=verify_fargo_primary_binding(source,binding,context['report'],body,job['url'],job['rawHash'])
    if record_binding is None and normalize(job['recordNeedle']) not in normalize(visible):
        raise ValueError('PRIMARY_RECORD_BINDING_MISMATCH')
    if normalize(job['addressNeedle']) not in normalize(visible):
        raise ValueError('PRIMARY_ADDRESS_BINDING_MISMATCH')
    fingerprint_inputs={k:job[k] for k in
        ('leadId','regionKey','sourceKey','sourceVersion','applicationRecordId','rawHash','url','surfaces','kind')}
    if record_binding is not None:
        fingerprint_inputs['recordBindingFingerprint']=record_binding['fingerprint']
        fingerprint_inputs['originalSubjectsHash']='sha256:'+sha256(json.dumps(extracted['subjects'],
            sort_keys=True,separators=(',',':')).encode()).hexdigest()
    fingerprint = 'sha256:' + sha256(json.dumps(fingerprint_inputs,
        sort_keys=True,separators=(',', ':')).encode() + RULE.encode()).hexdigest()
    pending = extracted['attachments']
    complete = all(v in ('READ','NO_VISIBLE_LINKS') for v in surfaces.values()) and not pending
    # An unread/restricted surface is unknown, not evidence of a missing field.
    missing = [k for k in ('phone','email') if not any(s.get(k) for s in extracted['subjects'])] if complete else []
    review = {'surfaceStatus':'COMPLETE_VISIBLE_SURFACES' if complete else 'INCOMPLETE','surfaces':surfaces,
              'pendingAttachments':pending,'needsExternalLookup':bool(missing),'missingFields':missing}
    if isinstance(receipt, dict) and receipt.get('archiveCommitted') is True and receipt.get('fingerprint') == fingerprint:
        # An archive receipt skips duplicate commands, not pending enrichment.
        return {'outcome':'UNCHANGED_ARCHIVED','leadId':job['leadId'],'fingerprint':fingerprint,'archiveCommitted':True,**review}
    contacts = []
    for i, subject in enumerate(extracted['subjects']):
        for channel, field in (('PHONE','phone'),('EMAIL','email')):
            if subject.get(field):
                contacts.append({'leadId':job['leadId'],'subjectIndex':i,'role':subject['role'],
                    'name':subject.get('name'),'channel':channel,'contactValue':subject[field],
                    'verificationMethod':'PRIMARY_APPLICATION_RECORD','buyerAuthority':'UNKNOWN','reachability':'UNKNOWN',
                    'sourceKey':job['sourceKey'],'sourceVersion':job['sourceVersion'],'applicationRecordId':job['applicationRecordId'],
                    'url':job['url'],'observedAt':job['observedAt'],'rawHash':job['rawHash'],
                    'fieldSelector':subject['fieldSelectors'][field]})
    return {'ruleVersion':RULE,'outcome':'READY_TO_ARCHIVE' if complete or contacts else 'PRIMARY_REVIEW_PENDING',
            'leadId':job['leadId'],'fingerprint':fingerprint,'archiveCommitted':False,
            'subjects':extracted['subjects'],'contacts':contacts,**review,
            **({'recordBinding':record_binding} if record_binding is not None else {})}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    jobs = manifest.get('jobs'); receipts = manifest.get('committedReceipts', {})
    if not isinstance(jobs, list) or not 1 <= len(jobs) <= 200:
        raise ValueError('PRIMARY_BATCH_LIMIT')
    root = args.manifest.resolve().parent; results = []
    for job in jobs:
        path = (root / job['rawFile']).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError('PRIMARY_RAW_PATH_INVALID')
        results.append(process_primary_document(job, path.read_bytes(), receipt=receipts.get(str(job['leadId']))))
    fd = os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as handle:
        json.dump({'results':results,'cloudWrites':0},handle)
    print(json.dumps({'jobs':len(results),'directContactRows':sum(len(r.get('contacts',[])) for r in results),
                      'externalLookupRequired':sum(r.get('needsExternalLookup',False) for r in results),
                      'unchangedCommitted':sum(r['outcome']=='UNCHANGED_ARCHIVED' for r in results),'cloudWrites':0}))


if __name__ == '__main__':
    main()
