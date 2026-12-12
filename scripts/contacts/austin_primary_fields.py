"""Private Austin PR original subjects; no IO, confidence or channel inference.

OWNER/OTHER are original column groups, not explicit job titles. OTHER remains
PERMIT_CONTACT; it never implies applicant, tenant, business owner or buyer.
The legacy projection did not request phone columns. An empty API field
says nothing about the unread portal Contacts or public attachments.
"""
import re
from urllib.parse import parse_qs, urlsplit
from primary_source_rows import _subject

RULE_VERSION='austin-pr-primary-fields-v1'
PHONE_RULE='austin-pr-primary-fields-v2'
SOURCE_KEY='TX-AUSTIN-PLAN-REVIEW'


def parse_austin_primary_row(row):
    if not isinstance(row,dict):raise ValueError('PRIMARY_SOURCE_ROW_INVALID')
    record_id=row.get('folderrsn')
    if not isinstance(record_id,str) or not re.fullmatch(r'[0-9]{1,20}',record_id):
        raise ValueError('PRIMARY_SOURCE_RECORD_ID_REQUIRED')
    subjects=[]
    for group,role in (('owner','PROPERTY_OWNER'),('other','PERMIT_CONTACT')):
        item=_subject(row,role,names=(group+'_full_name',),business=group+'_organization_name')
        if item:
            item.update(sourceRoleGroup=group,roleBasis='ORIGINAL_FIELD_GROUP')
            subjects.append(item)
    link=row.get('web_link');url=link.get('url') if isinstance(link,dict) else None
    links=[];state='NO_PUBLISHED_LINK_FIELD'
    if isinstance(url,str) and url.strip():
        state='UNVERIFIED_RECORD_RELATION'
        try:
            parts=urlsplit(url);query=parse_qs(parts.query,keep_blank_values=True)
            if (parts.scheme=='https' and parts.netloc=='abc.austintexas.gov' and not parts.fragment
                    and parts.path=='/web/permit/public-search-other'
                    and query=={'t_detail':['1'],'t_selected_folderrsn':[record_id]}):
                links=[{'surface':'DETAIL','url':url,'fieldSelector':'$.web_link.url','outcome':'NOT_RUN'}]
                state='PUBLISHED_RECORD_DETAIL'
        except ValueError:pass
    return {'ruleVersion':RULE_VERSION,'sourceKey':SOURCE_KEY,'recordId':record_id,
        'subjects':subjects,'subjectState':'FOUND' if subjects else 'NO_SUBJECT_FIELDS',
        'contacts':[],'contactState':'NO_CONTACT_FIELDS','mappedChannelFields':[],
        'links':links,'linkState':state,'extractionMethod':'FIXED_ORIGINAL_API_FIELDS',
        'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN',
        'missingFields':[],'needsExternalLookup':False,'confidenceCalculated':False}


def parse_austin_phone_row(row):
    """Parse only the reviewed expanded projection. Preserve the V1 receipt contract."""
    result = parse_austin_primary_row(row)
    roles = (('applicant', 'APPLICANT'), ('owner', 'PROPERTY_OWNER'), ('other', 'PERMIT_CONTACT'))
    subjects, contacts, unusable = [], [], []
    for group, role in roles:
        key = group + '_phone'
        value = row.get(key)
        phone = value.strip() if isinstance(value, str) else ''
        digits = re.sub(r'[^0-9]', '', phone)
        if not (re.fullmatch(r'\+?[0-9() .-]{7,30}', phone)
                and 7 <= len(digits) <= 15 and len(set(digits)) > 1):
            if value is not None and (not isinstance(value, str) or phone):
                unusable.append('$.' + key)
            phone = None
        item = _subject(row, role, names=(group + '_full_name',), business=group + '_organization_name')
        if not item and not phone:
            continue
        if not item:
            item = dict(role=role, sourceRoleLabel=None, name=None, businessName=None, email=None,
                        buyerAuthority='UNKNOWN', reachability='UNKNOWN', fieldSelectors={})
        item.update(sourceRoleGroup=group, roleBasis='ORIGINAL_FIELD_GROUP', phone=phone)
        if phone:
            selector = '$.' + key
            item['fieldSelectors']['phone'] = selector
            contacts.append(dict(subjectIndex=len(subjects), role=role, name=item['name'], channel='PHONE',
                                 contactValue=phone, fieldSelector=selector, verificationMethod='PRIMARY_APPLICATION_RECORD',
                                 buyerAuthority='UNKNOWN', reachability='UNKNOWN'))
        subjects.append(item)
    return {**result, 'ruleVersion': PHONE_RULE, 'subjects': subjects, 'contacts': contacts,
            'mappedChannelFields': [group + '_phone' for group, _ in roles],
            'unusableChannelSelectors': unusable, 'subjectState': 'FOUND' if subjects else 'NO_SUBJECT_FIELDS',
            'contactState': 'FOUND' if contacts else 'UNUSABLE_FIELDS' if unusable else 'NO_CONTACT_FIELDS'}
