"""Fixed official API fields, private values, original roles, no confidence.

Metadata fields were verified from the original NYC, Seattle, Chicago and LA
snapshots. This parser never reads arbitrary page/header/contact-like keys,
never infers a person from a company, and never turns a name into a channel.
The caller must verify source permission, record/site/unit relation and capture
the exact raw response/UTC/hash before using these PRIVATE values.
"""
import re

RULE_VERSION = 'official-structured-primary-fields-v1'
NYC = 'us-ny-nyc-dob-now-job-application-filings'
SEATTLE = 'WA-SEATTLE-BUILDING-PERMITS'
CHICAGO = 'us-il-chicago-issued-permits'
LA = 'us-ca-los-angeles-submitted-building'
IDENTIFIERS = {NYC: 'job_filing_number', SEATTLE: 'permitnum', CHICAGO: 'permit_', LA: 'permit_nbr'}
PLACEHOLDERS = {'N/A', 'NA', 'NONE', 'NULL', 'UNKNOWN', 'NOT APPLICABLE', '-'}


def _text(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value if value and value.upper() not in PLACEHOLDERS else None


def _subject(row, role, *, names=(), business=None, source_role=None):
    selected_names = [(key, _text(row.get(key))) for key in names]
    selected_names = [(key, value) for key, value in selected_names if value]
    name = ' '.join(value for _, value in selected_names) or None
    company = _text(row.get(business)) if business else None
    if not name and not company:
        return None
    selectors = {}
    if selected_names:
        paths = ['$.' + key for key, _ in selected_names]
        selectors['name'] = paths[0] if len(names) == 1 else paths
    if company:
        selectors['businessName'] = '$.' + business
    label = _text(row.get(source_role)) if source_role else None
    if label:
        selectors['sourceRoleLabel'] = '$.' + source_role
    return {'role': role, 'sourceRoleLabel': label, 'name': name, 'businessName': company,
            'phone': None, 'email': None, 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
            'fieldSelectors': selectors}


def _chicago_role(label):
    # Only explicit literal original types normalize; the exact source label
    # remains beside it. A missing or unfamiliar type never borrows another slot.
    value = re.sub(r'\s+', ' ', label.strip().upper()) if label else ''
    return {'OWNER': 'PROPERTY_OWNER', 'PROPERTY OWNER': 'PROPERTY_OWNER',
            'CONTRACTOR': 'CONTRACTOR', 'GENERAL CONTRACTOR': 'CONTRACTOR',
            'APPLICANT': 'APPLICANT', 'TENANT': 'TENANT',
            'ARCHITECT': 'ARCHITECT', 'DESIGNER': 'DESIGNER',
            'EXPEDITER': 'FILING_REPRESENTATIVE'}.get(value, 'PERMIT_CONTACT')


def parse_source_row(source_key, row):
    """Extract PRIVATE name/company subjects from exact official API columns.

    These main application datasets have no dedicated phone/email columns. No
    values are inferred from body text, agency support contacts or other tables.
    NO_CONTACT_FIELDS means no channel in these mapped fields, not an inspected
    empty original Contacts/attachment section. There is no date cutoff here.
    """
    if source_key not in IDENTIFIERS:
        raise ValueError('PRIMARY_SOURCE_UNSUPPORTED')
    if not isinstance(row, dict):
        raise ValueError('PRIMARY_SOURCE_ROW_INVALID')
    record_id = _text(row.get(IDENTIFIERS[source_key]))
    if not record_id:
        raise ValueError('PRIMARY_SOURCE_RECORD_ID_REQUIRED')
    subjects = []
    if source_key == NYC:
        groups = [
            ('APPLICANT', ('applicant_first_name', 'applicants_middle_initial', 'applicant_last_name'),
             'applicant_business_name', 'applicant_professional_title'),
            ('FILING_REPRESENTATIVE', ('filing_representative_first_name', 'filing_representative_middle_initial',
                                      'filing_representative_last_name'), 'filing_representative_business_name', None),
            ('PROPERTY_OWNER', ('owner_first_name', 'owner_last_name'), 'owner_s_business_name', 'owner_type'),
        ]
        for role, names, business, label in groups:
            item = _subject(row, role, names=names, business=business, source_role=label)
            if item:
                subjects.append(item)
    elif source_key == SEATTLE:
        item = _subject(row, 'CONTRACTOR', business='contractorcompanyname')
        if item:
            subjects.append(item)
    elif source_key == CHICAGO:
        for index in range(1, 16):
            key = 'contact_' + str(index)
            label_field = key + '_type'
            item = _subject(row, _chicago_role(_text(row.get(label_field))),
                            names=(key + '_name',), source_role=label_field)
            if item:
                subjects.append(item)
    return {'ruleVersion': RULE_VERSION, 'sourceKey': source_key, 'recordId': record_id,
            'subjects': subjects, 'subjectState': 'FOUND' if subjects else 'NO_SUBJECT_FIELDS',
            'contactState': 'FOUND' if any(item['phone'] or item['email'] for item in subjects) else 'NO_CONTACT_FIELDS',
            'extractionMethod': 'FIXED_ORIGINAL_API_FIELDS', 'confidenceCalculated': False,
            'detailsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN'}
