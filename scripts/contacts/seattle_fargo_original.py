"""Bind existing Seattle and Fargo permit records to the original-read worker.

Input and all returned bindings contain private data. This module performs no
network access, database reads/writes, contact scoring, or contact publication.
"""
import base64
import re

from fargo_primary_binding import KEY as FARGO
from primary_batch_plan import plan_primary_batch
from primary_parent_site import derive_parent_site, _json
from primary_source_rows import SEATTLE

SOURCES = {'US:ND:CITY:FARGO': FARGO, 'US:WA:CITY:SEATTLE': SEATTLE}


def published_detail(row, permit, address):
    """Return only a literal published URL tied to one exact permit and site."""
    link = row.get('link')
    url = link.get('url') if isinstance(link, dict) else None
    if not (isinstance(permit, str) and re.fullmatch(r'[A-Za-z0-9-]+', permit)
            and isinstance(address, str) and address.strip()
            and permit == row.get('permitnum') and address == row.get('originaladdress1')
            and url == 'https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId=' + permit):
        raise ValueError('SEATTLE_PUBLISHED_LINK_MISMATCH')
    return url


def original_channels(contacts):
    """Compare original channels privately, independent of observation time."""
    fields = ('applicationRecordId', 'role', 'channel', 'contactValue', 'fieldSelector')
    result = set()
    for contact in contacts:
        if (contact.get('verificationMethod') != 'PRIMARY_APPLICATION_RECORD'
                or contact.get('buyerAuthority') != 'UNKNOWN' or contact.get('reachability') != 'UNKNOWN'
                or not all(isinstance(contact.get(k), str) and contact[k].strip() for k in fields)):
            raise ValueError('PRIMARY_ORIGINAL_CHANNEL_INVALID')
        result.add(tuple(contact[k] for k in fields))
    return result


def original_plan(registry, scope, actor):
    """Prepare private inputs and separate Seattle detail links, without granting access."""
    sources = {s['key']: s for s in sorted(registry['sources'], key=lambda s: s['version'])}
    regions = {r['key']: r['id'] for r in registry['regions']}
    targets, links = [], {}
    for item in scope['leads']:
        region = item['regionKey']
        if region not in SOURCES:
            continue
        key = SOURCES[region]
        lead, parent = item['lead'], item['parent']
        if (item['parentSourceKey'] != key or lead['region_id'] != regions[region]
                or lead['renovation_record_id'] != parent['id']
                or lead['permit_number'] != parent['source_record_id']
                or lead['unit'] != parent['unit']):
            raise ValueError('PRIMARY_TARGET_SOURCE_OR_RECORD_MISMATCH')
        source = sources[key]
        binding = dict(sourceId=source['id'], sourceVersion=source['version'], leadId=lead['id'],
                       leadKey=lead['lead_key'], regionKey=region, renovationRecordId=parent['id'],
                       addressNeedle=lead['address'], unitNeedle=lead['unit'],
                       parentRecord=dict(id=parent['id'], recordId=parent['source_record_id'],
                                         sourceId=parent['source_id'], sourceKey=key,
                                         sourceVersion=item['parentSourceVersion'], rawHash=parent['raw_hash'],
                                         address=parent['address'], unit=parent['unit']))
        payload = parent['raw_payload']
        if key == SEATTLE:
            if parent['address'] is None:
                proof = derive_parent_site(registry, parent)
                binding['originalSiteProof'] = dict(parent=parent, proof=proof)
                rows = _json(base64.b64decode(payload['body'], validate=True))
                row, = [r for r in rows if r.get('permitnum') == lead['permit_number']]
                if 'link' in row:
                    links[lead['id']] = published_detail(row, lead['permit_number'], lead['address'])
        else:
            if (payload.get('httpStatus') != 200 or payload.get('method') != 'GET'
                    or parent.get('permission_status') not in ('PUBLIC_READ', 'APPROVED')):
                raise ValueError('FARGO_REPORT_NOT_VERIFIED')
            binding['fargoReport'] = dict(bodyBase64=payload['body'], rawHash=parent['raw_hash'],
                                          url=parent['source_url'], status=payload['httpStatus'],
                                          sourceId=parent['source_id'], sourceVersion=item['parentSourceVersion'],
                                          archiveRecordId=parent['id'], observedAt=parent['observed_at'])
        targets.append(binding)
    plan = plan_primary_batch(registry, targets, project_ref=scope['projectRef'],
                              organization=scope['organization'], actor=actor)
    return plan, links
