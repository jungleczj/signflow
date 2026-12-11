"""PRIVATE Nashville original Purpose POC fields; pure parser, no IO.

Only literal POC-labelled, same-line name / name-phone blocks are mapped.
The reviewed original formats are NNN.NNN.NNNN and NNN-NNN-NNNN. Values are
preserved verbatim; fieldSpans are half-open Unicode character offsets in the
original $.Purpose string, never byte offsets in the whole JSON response.

POC means PERMIT_CONTACT only. Caller must verify current source permission,
exact raw bytes/hash/UTC and record/address/unit binding. Parsing historical
bytes neither reactivates a paused source nor authorizes original archiving.
"""
import re

from primary_source_rows import _text

RULE_VERSION = 'nashville-application-primary-poc-v1'
SOURCE_KEY = 'TN-NASHVILLE-APPLICATIONS'
_LABEL = re.compile(r'(?<!\w)POC[ \t]*:', re.IGNORECASE)
_NAME_TOKEN = r"(?:[^\W\d_]+(?:['’\-][^\W\d_]+)*|[^\W\d_]\.)"
_NAME = rf'(?P<name>{_NAME_TOKEN}(?:[ \t]+{_NAME_TOKEN}){{0,5}})'
_PHONE = r'(?:[2-9][0-9]{2}\.[2-9][0-9]{2}\.[0-9]{4}|[2-9][0-9]{2}-[2-9][0-9]{2}-[0-9]{4})'
_NAME_PHONE = re.compile(rf'[ \t]*{_NAME}[ \t]+(?P<phone>{_PHONE})(?![\w+\-]|\.[0-9])')
_NAME_ONLY = re.compile(rf'[ \t]*{_NAME}(?=[ \t]*(?:$|\.))')


def parse_nashville_primary_row(row):
    """Return original subjects/contacts, leaving unread surfaces NOT_RUN.

    No generic contact columns, email/URL mining or recency filter is used.
    A malformed or unsupported block is left unmapped. A subject without a
    channel is still original name evidence, not proof that all sources lack
    a phone/email. There is no confidence or inferred procurement authority.
    """
    if not isinstance(row, dict):
        raise ValueError('PRIMARY_SOURCE_ROW_INVALID')
    identity = row.get('Permit__')
    if not isinstance(identity, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}', identity):
        raise ValueError('PRIMARY_SOURCE_RECORD_ID_REQUIRED')

    purpose = row.get('Purpose')
    subjects = []
    if isinstance(purpose, str):
        labels = list(_LABEL.finditer(purpose))
        for index, label in enumerate(labels):
            start = label.end()
            end = labels[index + 1].start() if index + 1 < len(labels) else len(purpose)
            boundary = re.search(r'[\r\n;|]', purpose[start:end])
            if boundary:
                end = start + boundary.start()
            block = purpose[start:end]
            match = _NAME_PHONE.match(block) or _NAME_ONLY.match(block)
            if not match or not _text(match['name']):
                continue
            fields = {'name': '$.Purpose', 'sourceRoleLabel': '$.Purpose'}
            spans = {'name': {'start': start + match.start('name'), 'end': start + match.end('name')},
                     'sourceRoleLabel': {'start': label.start(), 'end': label.end()}}
            phone = match.groupdict().get('phone')
            if phone:
                fields['phone'] = '$.Purpose'
                spans['phone'] = {'start': start + match.start('phone'), 'end': start + match.end('phone')}
            subjects.append({'role': 'PERMIT_CONTACT', 'sourceRoleLabel': label.group(),
                             'sourceRoleGroup': 'POC', 'roleBasis': 'EXPLICIT_ORIGINAL_LABEL',
                             'name': match['name'], 'businessName': None, 'phone': phone, 'email': None,
                             'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
                             'supplierSelection': 'UNKNOWN', 'fieldSelectors': fields, 'fieldSpans': spans})

    contacts = [{'subjectIndex': index, 'role': subject['role'], 'name': subject['name'],
                 'channel': 'PHONE', 'contactValue': subject['phone'], 'fieldSelector': '$.Purpose',
                 'fieldSpan': subject['fieldSpans']['phone'],
                 'verificationMethod': 'PRIMARY_APPLICATION_RECORD',
                 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN'}
                for index, subject in enumerate(subjects) if subject['phone']]
    return {'ruleVersion': RULE_VERSION, 'sourceKey': SOURCE_KEY, 'recordId': identity,
            'subjects': subjects, 'subjectState': 'FOUND' if subjects else 'NO_SUBJECT_FIELDS',
            'contacts': contacts, 'contactState': 'FOUND' if contacts else 'NO_CONTACT_FIELDS',
            'mappedChannelFields': ['$.Purpose'] if contacts else [],
            'links': [], 'linkState': 'NO_PUBLISHED_LINK_FIELD',
            'extractionMethod': 'EXPLICIT_ORIGINAL_POC_BLOCK', 'confidenceCalculated': False,
            'detailsStatus': 'NOT_RUN', 'contactsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
            'missingFields': [], 'needsExternalLookup': False}
